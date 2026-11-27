import { Lightning } from '@lightningjs/sdk'
import { COLORS, TYPOGRAPHY } from '../constants/colors.js'
import { isSameLocalDay } from '../utils.js'

export default class TVPlayer extends Lightning.Component {
  static _template() {
    return {
      w: 1920,
      h: 1080,
      rect: true,
      color: COLORS.TRANSPARENT,

      // Popup superior izquierdo: controles de reproducción y CC
      Controls: {
        x: 64,
        y: 48,
        alpha: 1,
        w: 840,
        h: 60,
        rect: true,
        color: 0xe8101014,
        RedAccent: {
          x: 0,
          y: 0,
          w: 6,
          h: 60,
          rect: true,
          color: COLORS.NETFLIX_RED,
        },
        Text: {
          mountY: 0.5,
          x: 26,
          y: 31,
          text: {
            text: '↩ Volver   •   OK: Pausar   •   ◀ 15s ▶',
            fontSize: 21,
            fontStyle: 'bold',
            fontFace: TYPOGRAPHY.FONT_FAMILY,
            textColor: COLORS.TEXT_WHITE,
          },
        },
        CcPill: {
          mountX: 1,
          mountY: 0.5,
          x: 822,
          y: 30,
          w: 210,
          h: 40,
          rect: true,
          color: COLORS.BG_PANEL,
          Label: {
            mount: 0.5,
            x: 105,
            y: 21,
            text: {
              text: '▲▼ CC: OFF',
              fontSize: 19,
              fontStyle: 'bold',
              fontFace: TYPOGRAPHY.FONT_FAMILY,
              textColor: COLORS.TEXT_GRAY,
            },
          },
        },
      },

      // Popup superior derecho: estado de la transmisión (En vivo / Estreno / Emitido...)
      StatusPopup: {
        mountX: 1,
        x: 1856,
        y: 48,
        alpha: 1,
        w: 240,
        h: 60,
        rect: true,
        color: 0xe8101014,
        Label: {
          mount: 0.5,
          x: 117,
          y: 31,
          text: {
            text: '● En vivo',
            fontSize: 21,
            fontStyle: 'bold',
            fontFace: TYPOGRAPHY.FONT_FAMILY,
            textColor: COLORS.TEXT_WHITE,
          },
        },
        RightAccent: {
          x: 234,
          y: 0,
          w: 6,
          h: 60,
          rect: true,
          color: COLORS.NETFLIX_RED,
        },
      },
    }
  }

  _init() {
    this._timer = null
    this._isClosing = false
    this._focusInterval = null
    this._isPlaying = true
    this._ccEnabled = false
    this._loadedWithCcPolicy = false
    this._hasStatusMeta = false
  }

  _active() {
    this._isClosing = false
    this._ccEnabled = false
    this._loadedWithCcPolicy = false
    this._createIframe(0)
    this._wakeUpControls()
  }

  _inactive() {
    this._destroyIframe()
    this._clearTimer()
    this._clearFocusLock()
  }

  set playbackMeta(meta) {
    this._updateStatusPopup(meta)
  }

  set videoId(id) {
    this._videoId = id
    if (this.active) {
      this._destroyIframe()
      this._createIframe(0)
    }
  }

  set onClose(callback) {
    this._onCloseCallback = callback
  }

  _updateStatusPopup(meta) {
    if (!meta) {
      this._hasStatusMeta = false
      this.tag('StatusPopup').alpha = 0
      return
    }

    this._hasStatusMeta = true
    const isLive = Boolean(meta.isLive)
    const isPremiere = Boolean(meta.isPremiere)
    const isPast = Boolean(meta.isPast)
    const refDateStr = meta.referenceDate || ''

    let labelText = ''
    let accentColor = COLORS.NETFLIX_RED

    const today = new Date()
    const parsedDate = refDateStr ? new Date(refDateStr) : null
    const hasValidDate = Boolean(parsedDate && !isNaN(parsedDate.getTime()))

    const formatShortDate = (d) =>
      d.toLocaleDateString('es-AR', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
      })

    if (isLive) {
      if (isPremiere) {
        labelText = '★ Estreno'
        accentColor = COLORS.PREMIERE_BADGE
      } else {
        labelText = '● En vivo'
        accentColor = COLORS.NETFLIX_RED
      }
    } else if (isPast || (hasValidDate && parsedDate.getTime() <= Date.now())) {
      accentColor = isPremiere ? COLORS.PREMIERE_BADGE : COLORS.BORDER_LIGHT
      if (hasValidDate && isSameLocalDay(parsedDate, today)) {
        labelText = isPremiere ? 'Estrenado hoy' : 'Emitido hoy'
      } else if (hasValidDate) {
        const formatted = formatShortDate(parsedDate)
        labelText = isPremiere ? `Estrenado el ${formatted}` : `Emitido el ${formatted}`
      } else {
        labelText = isPremiere ? 'Estrenado' : 'Emitido'
      }
    } else {
      // Transmisión futura programada
      accentColor = isPremiere ? COLORS.PREMIERE_BADGE : COLORS.ACCENT_BLUE
      if (hasValidDate && isSameLocalDay(parsedDate, today)) {
        labelText = isPremiere ? 'Estreno programado hoy' : 'Programado hoy'
      } else if (hasValidDate) {
        const formatted = formatShortDate(parsedDate)
        labelText = isPremiere ? `Estreno el ${formatted}` : `Programado el ${formatted}`
      } else {
        labelText = isPremiere ? 'Estreno programado' : 'Programado'
      }
    }

    const boxW = Math.max(190, Math.round(labelText.length * 12.2) + 56)
    this.tag('StatusPopup').patch({
      w: boxW,
      Label: {
        x: Math.round((boxW - 6) / 2),
        text: { text: labelText },
      },
      RightAccent: {
        x: boxW - 6,
        color: accentColor,
      },
    })
  }

  _sendPlayerCommand(func, args = []) {
    if (this._iframe && this._iframe.contentWindow) {
      this._iframe.contentWindow.postMessage(
        JSON.stringify({
          event: 'command',
          func,
          args,
        }),
        '*',
      )
    }
  }

  _applyCaptionsState() {
    if (!this._iframe || !this._iframe.contentWindow) return

    if (this._ccEnabled) {
      this._sendPlayerCommand('loadModule', ['captions'])
      this._sendPlayerCommand('loadModule', ['cc'])
      this._sendPlayerCommand('setOption', ['captions', 'track', { languageCode: 'es' }])
      this._sendPlayerCommand('setOption', ['cc', 'track', { languageCode: 'es' }])
      this._sendPlayerCommand('setOption', ['captions', 'reload', true])
    } else {
      this._sendPlayerCommand('setOption', ['captions', 'track', {}])
      this._sendPlayerCommand('setOption', ['cc', 'track', {}])
      this._sendPlayerCommand('unloadModule', ['captions'])
      this._sendPlayerCommand('unloadModule', ['cc'])
    }
  }

  _createIframe(resumeSeconds = 0) {
    if (this._iframe || !this._videoId) return

    this._currentTime = resumeSeconds > 0 ? resumeSeconds : 0
    this._duration = 0
    this._appliedInitialCc = false

    this._messageListener = (event) => {
      try {
        const data = JSON.parse(event.data)
        if (data.event === 'onReady') {
          this._applyCaptionsState()
        } else if (data.event === 'infoDelivery' && data.info) {
          if (data.info.currentTime !== undefined) this._currentTime = data.info.currentTime
          if (data.info.duration !== undefined) this._duration = data.info.duration
          if (data.info.playerState === 1 && !this._appliedInitialCc) {
            this._appliedInitialCc = true
            this._applyCaptionsState()
          }
        }
      } catch (err) {
        // Ignorar mensajes externos que no sean JSON
      }
    }
    window.addEventListener('message', this._messageListener)

    const isRemoteHttps =
      window.location &&
      window.location.protocol === 'https:' &&
      window.location.hostname !== 'localhost'
    const originParam = isRemoteHttps ? `&origin=${encodeURIComponent(window.location.origin)}` : ''

    const ccPolicy = this._ccEnabled ? 1 : 0
    const ccLang = this._ccEnabled ? '&cc_lang_pref=es' : ''
    const startParam = resumeSeconds > 2 ? `&start=${Math.floor(resumeSeconds)}` : ''
    this._loadedWithCcPolicy = this._ccEnabled

    this._iframe = document.createElement('iframe')
    this._iframe.className = 'tv-iframe'
    this._iframe.src = `https://www.youtube-nocookie.com/embed/${this._videoId}?autoplay=1&fs=1&modestbranding=1&rel=0&hl=es&cc_load_policy=${ccPolicy}${ccLang}${startParam}&enablejsapi=1${originParam}`
    this._iframe.frameBorder = '0'
    this._iframe.referrerPolicy = 'strict-origin-when-cross-origin'
    this._iframe.allow =
      'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture'
    this._iframe.allowFullscreen = true

    this._iframe.style.position = 'absolute'
    this._iframe.style.top = '0'
    this._iframe.style.left = '0'
    this._iframe.style.width = '100vw'
    this._iframe.style.height = '100vh'
    this._iframe.style.zIndex = '0'
    this._iframe.style.border = 'none'

    this._iframe.onload = () => {
      if (this._iframe && this._iframe.contentWindow) {
        this._iframe.contentWindow.postMessage(JSON.stringify({ event: 'listening' }), '*')
        setTimeout(() => this._applyCaptionsState(), 600)
      }
    }

    document.body.appendChild(this._iframe)
    this._isPlaying = true
    this._updateControlsText()
  }

  _destroyIframe() {
    if (this._messageListener) {
      window.removeEventListener('message', this._messageListener)
      this._messageListener = null
    }

    if (this._iframe) {
      this._sendPlayerCommand('stopVideo', [])
      if (this._iframe.parentNode) {
        this._iframe.parentNode.removeChild(this._iframe)
      }
      this._iframe = null
    }
    this._clearFocusLock()
  }

  _clearFocusLock() {
    if (this._focusInterval) {
      clearInterval(this._focusInterval)
      this._focusInterval = null
    }
  }

  _wakeUpControls() {
    this.tag('Controls').alpha = 1
    if (this._hasStatusMeta) {
      this.tag('StatusPopup').alpha = 1
    }
    this._clearTimer()

    this._timer = setTimeout(() => {
      this.tag('Controls').alpha = 0
      this.tag('StatusPopup').alpha = 0
      this._timer = null
    }, 4000)
  }

  _clearTimer() {
    if (this._timer) {
      clearTimeout(this._timer)
      this._timer = null
    }
  }

  _updateControlsText() {
    const textNode = this.tag('Controls.Text')
    if (this._isPlaying) {
      textNode.text.text = '↩ Volver   •   OK: Pausar   •   ◀ 15s ▶'
    } else {
      textNode.text.text = '⏸ PAUSADO   •   OK: Reproducir   •   ◀ 15s ▶'
    }

    this.tag('Controls.CcPill').patch({
      color: this._ccEnabled ? COLORS.FOCUS_WHITE : COLORS.BG_PANEL,
      Label: {
        text: {
          text: this._ccEnabled ? '▲▼ CC: ACTIVADO' : '▲▼ CC: OFF',
          textColor: this._ccEnabled ? COLORS.BG_BLACK : COLORS.TEXT_LIGHT,
        },
      },
    })
  }

  _toggleCaptions() {
    this._ccEnabled = !this._ccEnabled
    this._updateControlsText()
    this._wakeUpControls()

    if (!this._ccEnabled) {
      this._applyCaptionsState()
      return
    }

    if (!this._loadedWithCcPolicy) {
      const resumeAt = this._duration > 0 && this._currentTime > 2 ? this._currentTime : 0
      this._destroyIframe()
      this._createIframe(resumeAt)
    } else {
      this._applyCaptionsState()
    }
  }

  _handleBack() {
    if (this._isClosing) return true
    this._isClosing = true

    if (this._onCloseCallback) {
      this._onCloseCallback()
    }

    return true
  }

  _handleEnter() {
    this._isPlaying = !this._isPlaying
    this._sendPlayerCommand(this._isPlaying ? 'playVideo' : 'pauseVideo', [])
    this._updateControlsText()
    this._wakeUpControls()
    return true
  }

  _handleUp() {
    this._toggleCaptions()
    return true
  }

  _handleDown() {
    this._toggleCaptions()
    return true
  }

  _handleLeft() {
    this._seek(-15)
    return true
  }

  _handleRight() {
    this._seek(15)
    return true
  }

  _seek(seconds) {
    if (this._iframe && this._iframe.contentWindow) {
      this._currentTime = Math.max(0, this._currentTime + seconds)
      if (this._duration > 0) {
        this._currentTime = Math.min(this._currentTime, this._duration)
      }

      this._sendPlayerCommand('seekTo', [this._currentTime, true])
      this._wakeUpControls()
    }
  }

  _handleKey(e) {
    if (
      e &&
      (e.keyCode === 460 ||
        e.keyCode === 10221 ||
        e.key === 'Caption' ||
        e.key === 'Subtitle' ||
        e.key === 'c' ||
        e.key === 'C')
    ) {
      this._toggleCaptions()
      return true
    }
    this._wakeUpControls()
    return false
  }
}
