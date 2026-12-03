import { Lightning } from '@lightningjs/sdk'
import VideoCard from './VideoCard.js'
import { COLORS, TYPOGRAPHY } from '../constants/colors.js'
import { formatTimeOnly, getOptimizedImageUrl } from '../utils.js'
import { scheduleVideoPreview, stopVideoPreview } from '../services/previewPlayer.js'

const CARD_W = 372
const CARD_H = 292
const THUMB_H = 209
const CARD_STEP = 396 // 372 + 24 gap
const BORDER = 4
const POOL_SIZE = 8

class StreamOptionCard extends Lightning.Component {
  static _template() {
    return {
      w: CARD_W,
      h: CARD_H,
      CardBody: {
        w: CARD_W,
        h: CARD_H,
        rect: true,
        color: COLORS.BG_DARK,
        clipping: true,

        Thumb: {
          x: 0,
          y: 0,
          w: CARD_W,
          h: THUMB_H,
          type: VideoCard,
        },

        TimeBadge: {
          x: 10,
          y: 10,
          h: 26,
          w: 88,
          rect: true,
          color: COLORS.NETFLIX_RED,
          zIndex: 2,
          Label: {
            x: 10,
            mountY: 0.5,
            y: 14,
            text: {
              text: '',
              fontSize: 15,
              fontStyle: 'bold',
              fontFace: TYPOGRAPHY.FONT_FAMILY,
              textColor: COLORS.TEXT_WHITE,
            },
          },
        },

        MetaArea: {
          x: 0,
          y: THUMB_H,
          w: CARD_W,
          h: CARD_H - THUMB_H,
          rect: true,
          color: COLORS.BG_CARD,
          Title: {
            x: 14,
            y: 12,
            w: CARD_W - 28,
            text: {
              text: '',
              fontSize: 19,
              fontStyle: 'bold',
              fontFace: TYPOGRAPHY.FONT_FAMILY,
              textColor: COLORS.TEXT_LIGHT,
              maxLines: 2,
              wordWrapWidth: CARD_W - 28,
              lineHeight: 25,
              textOverflow: 'ellipsis',
            },
          },
        },
      },

      FocusRing: {
        alpha: 0,
        Top: {
          x: -BORDER,
          y: -BORDER,
          w: CARD_W + BORDER * 2,
          h: BORDER,
          rect: true,
          color: COLORS.FOCUS_WHITE,
        },
        Bottom: {
          x: -BORDER,
          y: CARD_H,
          w: CARD_W + BORDER * 2,
          h: BORDER,
          rect: true,
          color: COLORS.FOCUS_WHITE,
        },
        Left: {
          x: -BORDER,
          y: 0,
          w: BORDER,
          h: CARD_H,
          rect: true,
          color: COLORS.FOCUS_WHITE,
        },
        Right: {
          x: CARD_W,
          y: 0,
          w: BORDER,
          h: CARD_H,
          rect: true,
          color: COLORS.FOCUS_WHITE,
        },
      },
    }
  }

  set item(data) {
    this._item = data
    if (!data || !data.video) return

    const { video, channel } = data
    const isPremiere = Boolean(video.IsPremiere)
    const startStr = video.ActualStartTime || video.ScheduledStartTime || video.AddedAt || ''
    const formattedTime = formatTimeOnly(startStr)
    const timeText =
      formattedTime !== '--:--'
        ? `${isPremiere ? '★' : '●'} ${formattedTime}`
        : isPremiere
        ? '★ ESTRENO'
        : '● EN VIVO'

    const badgeW = Math.max(76, Math.round(timeText.length * 9.5) + 22)
    this.tag('CardBody.TimeBadge').patch({
      w: badgeW,
      color: isPremiere ? COLORS.PREMIERE_BADGE : COLORS.NETFLIX_RED,
      Label: { text: { text: timeText } },
    })

    const hasStreamThumb = Boolean(video.ThumbnailUrl)
    const rawThumb = video.ThumbnailUrl || (channel && channel.ChannelImgUrl) || ''

    this.tag('CardBody.Thumb').item = {
      imageUrl: rawThumb,
      isLogoMode: !hasStreamThumb,
      cacheKey: (channel && channel.LastActivityAt) || 'live',
      altText: video.Title || (channel && channel.ChannelName) || '',
      fallbackText: (channel && channel.ChannelName) || 'TV',
      isLive: true,
      isPremiere,
    }

    this.tag('CardBody.MetaArea.Title').text.text =
      video.Title || (channel && channel.ChannelName) || 'Transmisión en vivo'
  }

  _focus() {
    this.patch({
      zIndex: 10,
      FocusRing: { alpha: 1 },
      CardBody: {
        MetaArea: {
          color: COLORS.BG_ELEVATED,
          Title: { text: { textColor: COLORS.TEXT_WHITE } },
        },
      },
    })
  }

  _unfocus() {
    this.patch({
      zIndex: 1,
      FocusRing: { alpha: 0 },
      CardBody: {
        MetaArea: {
          color: COLORS.BG_CARD,
          Title: { text: { textColor: COLORS.TEXT_LIGHT } },
        },
      },
    })
  }

  _handleEnter() {
    if (this._item && this._item.video) {
      this.fireAncestors('$onStreamPicked', this._item.video)
    }
    return true
  }
}

export default class StreamPickerModal extends Lightning.Component {
  static _template() {
    return {
      w: 1920,
      h: 1080,
      Backdrop: {
        w: 1920,
        h: 1080,
        rect: true,
        color: 0xe008080c,
      },
      Container: {
        mount: 0.5,
        x: 960,
        y: 540,
        w: 1680,
        h: 520,
        rect: true,
        color: COLORS.BG_DARK,

        TopAccent: {
          x: 0,
          y: 0,
          w: 1680,
          h: 5,
          rect: true,
          color: COLORS.NETFLIX_RED,
        },

        Header: {
          x: 48,
          y: 28,
          Logo: {
            x: 0,
            y: 4,
            w: 52,
            h: 52,
            alpha: 0,
          },
          Eyebrow: {
            x: 68,
            y: 0,
            text: {
              text: 'EMISIONES EN SIMULTÁNEO',
              fontSize: 15,
              fontStyle: 'bold',
              fontFace: TYPOGRAPHY.FONT_FAMILY,
              textColor: COLORS.NETFLIX_RED,
            },
          },
          Title: {
            x: 68,
            y: 22,
            text: {
              text: '',
              fontSize: 32,
              fontStyle: 'bold',
              fontFace: TYPOGRAPHY.FONT_FAMILY,
              textColor: COLORS.TEXT_WHITE,
              maxLines: 1,
              wordWrapWidth: 1320,
              textOverflow: 'ellipsis',
            },
          },
          Counter: {
            mountX: 1,
            x: 1584,
            y: 24,
            text: {
              text: '',
              fontSize: 20,
              fontStyle: 'bold',
              fontFace: TYPOGRAPHY.FONT_FAMILY,
              textColor: COLORS.TEXT_GRAY,
            },
          },
        },

        TrackBounds: {
          x: 40,
          y: 112,
          w: 1600,
          h: 328,
          clipping: true,
          Slider: {
            x: 8,
            y: 10,
            Items: {},
          },
        },

        FooterHint: {
          mountX: 0.5,
          x: 840,
          y: 472,
          text: {
            text: '◀ ▶  Elegir transmisión     •     OK  Reproducir     •     ↩ ATRÁS  Volver',
            fontSize: 18,
            fontFace: TYPOGRAPHY.FONT_FAMILY,
            textColor: COLORS.TEXT_MUTED,
          },
        },
      },
    }
  }

  _construct() {
    this._index = 0
    this._videos = []
    this._channel = null
    this._onSelect = null
    this._pool = null
  }

  _init() {
    const items = []
    for (let i = 0; i < POOL_SIZE; i++) {
      items.push({ type: StreamOptionCard, alpha: 0, x: -9999 })
    }
    this.tag('Container.TrackBounds.Slider.Items').children = items
    this._pool = this.tag('Container.TrackBounds.Slider.Items').children

    this.tag('Container.Header.Logo').on('txLoaded', () => {
      this.tag('Container.Header.Logo').alpha = 1
    })
    this.tag('Container.Header.Logo').on('txError', () => {
      this.tag('Container.Header.Logo').alpha = 0
    })
  }

  set config(data) {
    if (!data) return
    this._channel = data.channel || null
    this._videos = data.activeVideos || []
    this._onSelect = data.onSelect || null
    this._index = 0

    const chName = (this._channel && this._channel.ChannelName) || 'Canal'
    this.tag('Container.Header.Title').text.text = `${chName}  —  Elegí qué transmisión ver`

    const logoSrc =
      this._channel && this._channel.ChannelImgUrl
        ? getOptimizedImageUrl(this._channel.ChannelImgUrl, 80, '', 65)
        : ''
    if (logoSrc) {
      this.tag('Container.Header.Logo').alpha = 0.001
      this.tag('Container.Header.Logo').src = logoSrc
      this.tag('Container.Header.Eyebrow').x = 68
      this.tag('Container.Header.Title').x = 68
    } else {
      this.tag('Container.Header.Logo').alpha = 0
      this.tag('Container.Header.Eyebrow').x = 0
      this.tag('Container.Header.Title').x = 0
    }

    this._pool.forEach((card) => {
      card._currentDataIdx = -1
      card.alpha = 0
      card.x = -9999
    })

    this._updateRow()
  }

  _handleLeft() {
    if (this._index > 0) {
      this._index--
      this._updateRow()
      this._refocus()
    }
    return true
  }

  _handleRight() {
    if (this._index < this._videos.length - 1) {
      this._index++
      this._updateRow()
      this._refocus()
    }
    return true
  }

  _handleUp() {
    return true
  }

  _handleDown() {
    return true
  }

  _inactive() {
    stopVideoPreview()
  }

  _handleBack() {
    stopVideoPreview()
    this.fireAncestors('$closeStreamPickerModal')
    return true
  }

  _scheduleFocusedCardPreview(targetX) {
    const currentVideo = this._videos && this._videos[this._index]
    if (!currentVideo || !currentVideo.VideoId) {
      stopVideoPreview()
      return
    }

    // Coordenadas exactas en pantalla (1920x1080) donde está la miniatura 16:9 de la tarjeta enfocada:
    // Container top-left = (960 - 840, 540 - 260) = (120, 280)
    // TrackBounds = +(40, 112) => (160, 392); Slider = +(targetX, 10) => (160 + targetX, 402)
    const screenX = 160 + targetX + this._index * CARD_STEP
    const screenY = 402

    scheduleVideoPreview({
      videoId: currentVideo.VideoId,
      rect: { x: screenX, y: screenY, w: CARD_W, h: THUMB_H },
      cinematicFade: false,
      delayMs: 1300,
    })
  }

  _updateRow() {
    const total = this._videos.length
    this.tag('Container.Header.Counter').text.text =
      total > 0 ? `${this._index + 1} / ${total}` : ''

    if (total === 0) return

    const viewportW = 1600
    const totalRowW = total * CARD_STEP - 24

    let targetX = 8
    if (totalRowW <= viewportW - 16) {
      // Si entran todas las tarjetas en pantalla (2, 3 o 4 vivos), centramos la fila horizontalmente
      targetX = Math.round((viewportW - totalRowW) / 2)
    } else {
      const rawX = -(this._index * CARD_STEP) + 8
      const minX = viewportW - totalRowW - 8
      targetX = Math.max(minX, Math.min(8, rawX))
    }

    this.tag('Container.TrackBounds.Slider').x = targetX

    const leftVisibleCoord = Math.max(0, -targetX)
    const rightVisibleCoord = leftVisibleCoord + viewportW
    const startIdx = Math.max(0, Math.floor(leftVisibleCoord / CARD_STEP) - 1)
    const endIdx = Math.min(total - 1, Math.ceil(rightVisibleCoord / CARD_STEP) + 1)

    this._pool.forEach((card) => {
      if (
        card._currentDataIdx !== -1 &&
        (card._currentDataIdx < startIdx || card._currentDataIdx > endIdx)
      ) {
        card.alpha = 0
        card._currentDataIdx = -1
        card.x = -9999
      }
    })

    for (let i = startIdx; i <= endIdx; i++) {
      const poolIdx = i % POOL_SIZE
      const card = this._pool[poolIdx]
      if (card._currentDataIdx !== i) {
        card.patch({
          x: i * CARD_STEP,
          alpha: 1,
          item: {
            video: this._videos[i],
            channel: this._channel,
          },
        })
        card._currentDataIdx = i
      }
    }

    this._scheduleFocusedCardPreview(targetX)
  }

  _getFocused() {
    if (!this._videos || this._videos.length === 0) return this
    const poolIdx = this._index % POOL_SIZE
    return this._pool[poolIdx] || this
  }

  $onStreamPicked(video) {
    stopVideoPreview()
    if (this._onSelect && video) {
      this._onSelect(video)
    }
  }
}
