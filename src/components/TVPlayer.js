import { Lightning } from '@lightningjs/sdk'
import { COLORS, TYPOGRAPHY } from '../constants/colors.js'

export default class TVPlayer extends Lightning.Component {
  static _template() {
    return {
      w: 1920,
      h: 1080,
      rect: true,
      color: COLORS.TRANSPARENT,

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
    }
  }

  _init() {
    this._timer = null
    this._isClosing = false
    this._focusInterval = null
    this._isPlaying = true
    this._ccEnabled = false
    this._loadedWithCcPolicy = false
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

  /**
   * Fuerza el encendido o apagado real de los módulos de subtítulos (captions y cc en vivo)
   * dentro del reproductor HTML5 embebido de YouTube.
   */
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
          // Al iniciar la reproducción (playerState === 1), forzamos el estado de CC elegido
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
    this._clearTimer()

    this._timer = setTimeout(() => {
      this.tag('Controls').alpha = 0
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
      // Apagado instantáneo sin recargar el video
      this._applyCaptionsState()
      return
    }

    // Al encender CC: si el iframe se creó inicialmente con cc_load_policy=0,
    // recargamos con cc_load_policy=1 conservando el segundo actual para cargar pistas automáticas (ASR)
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
