import { Lightning } from '@lightningjs/sdk'
import { COLORS, TYPOGRAPHY } from '../constants/colors.js'
import { getOptimizedImageUrl } from '../utils.js'

export default class VideoCard extends Lightning.Component {
  static _template() {
    return {
      w: 340,
      h: 191,
      rect: true,
      color: 0xff1e1e26,
      clipping: true,

      Fallback: {
        w: (w) => w,
        h: (h) => h,
        rect: true,
        color: 0xff22222c,
        Initials: {
          mount: 0.5,
          x: (w) => w / 2,
          y: (h) => h / 2,
          text: {
            text: '',
            fontSize: 40,
            fontStyle: 'bold',
            fontFace: TYPOGRAPHY.FONT_FAMILY,
            textColor: 0x44ffffff,
          },
        },
      },

      Image: {
        x: 0,
        y: 0,
        w: 340,
        h: 191,
        alpha: 0.001,
      },

      BottomScrim: {
        x: 0,
        y: (h) => h - 48,
        w: (w) => w,
        h: 48,
        rect: true,
        colorTop: 0x00000000,
        colorBottom: 0xb0000000,
      },

      // Badge sin shader RoundedRectangle para aliviar al máximo la GPU del televisor
      Badge: {
        mountX: 1,
        mountY: 1,
        x: (w) => w - 10,
        y: (h) => h - 10,
        h: 24,
        w: 90,
        rect: true,
        color: COLORS.LIVE_BADGE,
        alpha: 0,

        Dot: {
          w: 6,
          h: 6,
          x: 8,
          mountY: 0.5,
          y: 12,
          rect: true,
          color: COLORS.TEXT_WHITE,
          alpha: 0,
        },
        Text: {
          x: 8,
          mountY: 0.5,
          y: 13,
          text: {
            text: '',
            fontSize: 13,
            fontStyle: 'bold',
            fontFace: TYPOGRAPHY.FONT_FAMILY,
            textColor: COLORS.TEXT_WHITE,
          },
        },
      },
    }
  }

  _init() {
    this.tag('Image').on('txLoaded', () => {
      this.tag('Image').alpha = 1
      this.tag('Fallback').alpha = 0
    })

    this.tag('Image').on('txError', () => {
      this._showFallbackOnly()
    })
  }

  _showFallbackOnly() {
    this.tag('Image').alpha = 0
    this.tag('Fallback').alpha = 1
    if (typeof this.onImageError === 'function') {
      this.onImageError()
    }
  }

  set item(data) {
    if (!data) return

    const oldSrc = this._finalSrc
    const isLogoMode = Boolean(data.isLogoMode)
    this._fallbackText = data.fallbackText || data.altText || ''
    this.onClick = data.onClick
    this.onImageError = data.onImageError

    const cardW = this.w || 340
    const cardH = this.h || 191

    // Ajustar geometría de la imagen: logo cuadrado centrado para On Demand vs 16:9 completo para Vivo/EPG
    if (isLogoMode) {
      const logoSize = 128
      this.tag('Image').patch({
        mount: 0.5,
        x: Math.round(cardW / 2),
        y: Math.round(cardH / 2),
        w: logoSize,
        h: logoSize,
      })
      this.tag('BottomScrim').alpha = 0
    } else {
      this.tag('Image').patch({
        mount: 0,
        x: 0,
        y: 0,
        w: cardW,
        h: cardH,
      })
      this.tag('BottomScrim').alpha = 1
    }

    const initials = this._fallbackText
      ? this._fallbackText
          .trim()
          .split(/\s+/)
          .slice(0, 2)
          .map((w) => w.charAt(0).toUpperCase())
          .join('')
      : 'TV'
    this.tag('Fallback.Initials').text.text = initials

    const targetImgWidth = isLogoMode ? 150 : 320
    const nextSrc = data.imageUrl
      ? getOptimizedImageUrl(data.imageUrl, targetImgWidth, data.cacheKey, 65)
      : ''

    if (nextSrc) {
      if (oldSrc !== nextSrc || !this.tag('Image').src) {
        this._finalSrc = nextSrc
        this.tag('Fallback').alpha = 1
        this.tag('Image').alpha = 0.001
        this.tag('Image').src = nextSrc
      }
    } else {
      this._finalSrc = ''
      this._showFallbackOnly()
    }

    this._updateBadge(data)
  }

  _updateBadge({ isLive, isPremiere, isPast, isUpcoming }) {
    const badge = this.tag('Badge')
    const label = this.tag('Badge.Text')
    const dot = this.tag('Badge.Dot')

    let text = ''
    let hasDot = false
    let bgColor = COLORS.LIVE_BADGE
    let textColor = COLORS.TEXT_WHITE

    if (isLive) {
      bgColor = isPremiere ? COLORS.PREMIERE_BADGE : COLORS.LIVE_BADGE
      text = isPremiere ? 'ESTRENO' : 'EN VIVO'
      hasDot = true
    } else if (isPast) {
      bgColor = 0xd918181c
      textColor = COLORS.TEXT_LIGHT
      text = isPremiere ? 'ESTRENADO' : 'EMITIDO'
    } else if (isUpcoming) {
      bgColor = 0xd9272730
      textColor = COLORS.TEXT_WHITE
      text = isPremiere ? 'ESTRENO PROG.' : 'PRÓXIMO'
    } else {
      badge.alpha = 0
      return
    }

    badge.alpha = 1
    badge.color = bgColor
    label.text.text = text
    label.text.textColor = textColor

    if (hasDot) {
      dot.alpha = 1
      label.x = 19
      badge.w = text.length * 8 + 28
    } else {
      dot.alpha = 0
      label.x = 9
      badge.w = text.length * 8 + 18
    }
  }

  _handleEnter() {
    if (this.onClick) {
      this.onClick(this)
    }
  }
}
