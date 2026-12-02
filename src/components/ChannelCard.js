import { Lightning } from '@lightningjs/sdk'
import VideoCard from './VideoCard.js'
import { COLORS, TYPOGRAPHY, COMPONENT_SIZE } from '../constants/colors.js'
import { getOptimizedImageUrl } from '../utils.js'

const W = COMPONENT_SIZE.CARD_WIDTH
const H = COMPONENT_SIZE.CARD_HEIGHT
const BORDER = 4

export default class ChannelCard extends Lightning.Component {
  static _template() {
    return {
      w: W,
      h: H,
      Body: {
        w: W,
        h: H,
        rect: true,
        color: COLORS.BG_DARK,
        clipping: true,

        Thumb: {
          x: 0,
          y: 0,
          w: W,
          h: 191,
          type: VideoCard,
        },

        MultiStreamBadge: {
          alpha: 0,
          x: 10,
          y: 10,
          h: 24,
          w: 108,
          rect: true,
          color: 0xd90a0a0c,
          Label: {
            mount: 0.5,
            x: 54,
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

        MetaStrip: {
          x: 0,
          y: 191,
          w: W,
          h: 57,
          rect: true,
          color: COLORS.BG_CARD,

          Logo: {
            x: 12,
            y: 13,
            w: 31,
            h: 31,
            alpha: 0,
          },

          ChannelTitle: {
            x: 52,
            y: 7,
            text: {
              text: '',
              fontSize: 19,
              fontStyle: 'bold',
              fontFace: TYPOGRAPHY.FONT_FAMILY,
              textColor: COLORS.TEXT_WHITE,
              maxLines: 1,
              wordWrapWidth: 276,
              textOverflow: 'ellipsis',
            },
          },

          Subtitle: {
            x: 52,
            y: 31,
            text: {
              text: '',
              fontSize: 16,
              fontFace: TYPOGRAPHY.FONT_FAMILY,
              textColor: COLORS.TEXT_GRAY,
              maxLines: 1,
              wordWrapWidth: 276,
              textOverflow: 'ellipsis',
            },
          },
        },
      },

      // Marco de foco con 4 rectángulos nativos (cero costo de fragment shaders en Smart TV)
      FocusRing: {
        alpha: 0,
        Top: {
          x: -BORDER,
          y: -BORDER,
          w: W + BORDER * 2,
          h: BORDER,
          rect: true,
          color: COLORS.FOCUS_WHITE,
        },
        Bottom: {
          x: -BORDER,
          y: H,
          w: W + BORDER * 2,
          h: BORDER,
          rect: true,
          color: COLORS.FOCUS_WHITE,
        },
        Left: { x: -BORDER, y: 0, w: BORDER, h: H, rect: true, color: COLORS.FOCUS_WHITE },
        Right: { x: W, y: 0, w: BORDER, h: H, rect: true, color: COLORS.FOCUS_WHITE },
      },
    }
  }

  _init() {
    this.tag('Body.MetaStrip.Logo').on('txLoaded', () => {
      this.tag('Body.MetaStrip.Logo').alpha = 1
    })
    this.tag('Body.MetaStrip.Logo').on('txError', () => {
      this.tag('Body.MetaStrip.Logo').alpha = 0
    })
  }

  set item(data) {
    this._item = data
    this._updateLayout()
  }

  get item() {
    return this._item
  }

  _updateLayout() {
    if (!this._item || !this._item.channel) return

    const { channel, isLiveGroup } = this._item
    const activeVideos = isLiveGroup
      ? channel.ActiveList || Object.values(channel.Actives || {})
      : []

    this._activeVideos = activeVideos
    const mainActive = activeVideos.length > 0 ? activeVideos[0] : null
    const isLiveCard = Boolean(isLiveGroup && mainActive)

    // En Vivo: miniatura 16:9 de la transmisión. On Demand: SIEMPRE el logo del canal centrado.
    const rawThumb = isLiveCard
      ? mainActive.ThumbnailUrl || channel.ChannelImgUrl || ''
      : channel.ChannelImgUrl || ''

    this.tag('Body.Thumb').item = {
      imageUrl: rawThumb,
      isLogoMode: !isLiveCard,
      cacheKey: isLiveCard ? channel.LastActivityAt || 'live' : '',
      altText: mainActive ? mainActive.Title : channel.ChannelName,
      fallbackText: channel.ChannelName,
      isLive: Boolean(isLiveCard && mainActive.Live !== false),
      isPremiere: Boolean(mainActive && mainActive.IsPremiere),
    }

    if (isLiveCard && activeVideos.length > 1) {
      const text = `${activeVideos.length} EN VIVO`
      const w = text.length * 8 + 22
      this.tag('Body.MultiStreamBadge').patch({
        alpha: 1,
        w,
        Label: {
          x: w / 2,
          text: { text },
        },
      })
    } else {
      this.tag('Body.MultiStreamBadge').alpha = 0
    }

    // Solo cargamos el mini-avatar inferior en las tarjetas En Vivo (en On Demand ya se ve grande arriba)
    const showMiniLogo = Boolean(isLiveCard && channel.ChannelImgUrl)
    if (showMiniLogo) {
      const logoUrl = getOptimizedImageUrl(channel.ChannelImgUrl, 56, '', 65)
      if (this._lastLogoUrl !== logoUrl) {
        this._lastLogoUrl = logoUrl
        this.tag('Body.MetaStrip.Logo').alpha = 0.001
        this.tag('Body.MetaStrip.Logo').src = logoUrl
      }
      this.tag('Body.MetaStrip.ChannelTitle').x = 52
      this.tag('Body.MetaStrip.Subtitle').x = 52
      this.tag('Body.MetaStrip.ChannelTitle').text.wordWrapWidth = 276
      this.tag('Body.MetaStrip.Subtitle').text.wordWrapWidth = 276
    } else {
      this._lastLogoUrl = ''
      this.tag('Body.MetaStrip.Logo').alpha = 0
      this.tag('Body.MetaStrip.ChannelTitle').x = 14
      this.tag('Body.MetaStrip.Subtitle').x = 14
      this.tag('Body.MetaStrip.ChannelTitle').text.wordWrapWidth = 312
      this.tag('Body.MetaStrip.Subtitle').text.wordWrapWidth = 312
    }

    this.tag('Body.MetaStrip.ChannelTitle').text.text = channel.ChannelName || ''

    if (isLiveCard) {
      this.tag('Body.MetaStrip.Subtitle').text.text = mainActive.Title || 'En vivo ahora'
    } else {
      this.tag('Body.MetaStrip.Subtitle').text.text = channel.ChannelCity
        ? `📍 ${channel.ChannelCity}`
        : 'Ver transmisiones'
    }
  }

  _focus() {
    this.patch({
      zIndex: 10,
      FocusRing: { alpha: 1 },
      Body: {
        MetaStrip: {
          color: COLORS.BG_ELEVATED,
          Subtitle: { text: { textColor: COLORS.TEXT_LIGHT } },
        },
      },
    })

    if (this._item && this._item.channel) {
      this.fireAncestors('$onChannelFocused', this._item.channel)
    }
  }

  _unfocus() {
    this.patch({
      zIndex: 1,
      FocusRing: { alpha: 0 },
      Body: {
        MetaStrip: {
          color: COLORS.BG_CARD,
          Subtitle: { text: { textColor: COLORS.TEXT_GRAY } },
        },
      },
    })
  }

  _handleEnter() {
    if (!this._item) return true
    const { channel, isLiveGroup, abrirCanal, abrirCanalOnStreams } = this._item

    if (isLiveGroup) {
      if (this._activeVideos && this._activeVideos.length > 1) {
        this.fireAncestors('$onSelectStream', { channel, activeVideos: this._activeVideos })
      } else if (abrirCanal) {
        abrirCanal(channel)
      }
    } else if (abrirCanalOnStreams) {
      abrirCanalOnStreams(channel)
    }
    return true
  }
}
