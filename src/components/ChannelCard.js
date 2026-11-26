import { Lightning } from '@lightningjs/sdk'
import VideoCard from './VideoCard.js'
import { COLORS, TYPOGRAPHY, BORDER_RADIUS, COMPONENT_SIZE } from '../constants/colors.js'
import { getOptimizedImageUrl } from '../utils.js'

export default class ChannelCard extends Lightning.Component {
  static _template() {
    return {
      w: COMPONENT_SIZE.CARD_WIDTH,
      h: COMPONENT_SIZE.CARD_HEIGHT,
      Body: {
        w: COMPONENT_SIZE.CARD_WIDTH,
        h: COMPONENT_SIZE.CARD_HEIGHT,
        rect: true,
        color: COLORS.BG_DARK,
        shader: { type: Lightning.shaders.RoundedRectangle, radius: BORDER_RADIUS.MEDIUM },
        clipping: true,

        Thumb: {
          x: 0,
          y: 0,
          w: COMPONENT_SIZE.CARD_WIDTH,
          h: 191,
          type: VideoCard,
        },

        MultiStreamBadge: {
          alpha: 0,
          x: 10,
          y: 10,
          h: 26,
          w: 112,
          rect: true,
          color: 0xd90a0a0c,
          shader: { type: Lightning.shaders.RoundedRectangle, radius: BORDER_RADIUS.SMALL },
          Label: {
            mount: 0.5,
            x: 56,
            y: 14,
            text: {
              text: '',
              fontSize: 14,
              fontStyle: 'bold',
              fontFace: TYPOGRAPHY.FONT_FAMILY,
              textColor: COLORS.TEXT_WHITE,
            },
          },
        },

        MetaStrip: {
          x: 0,
          y: 191,
          w: COMPONENT_SIZE.CARD_WIDTH,
          h: 57,
          rect: true,
          color: COLORS.BG_CARD,

          Logo: {
            x: 12,
            y: 12,
            w: 33,
            h: 33,
            alpha: 0,
            shader: { type: Lightning.shaders.RoundedRectangle, radius: 17 },
          },

          ChannelTitle: {
            x: 54,
            y: 7,
            text: {
              text: '',
              fontSize: 19,
              fontStyle: 'bold',
              fontFace: TYPOGRAPHY.FONT_FAMILY,
              textColor: COLORS.TEXT_WHITE,
              maxLines: 1,
              wordWrapWidth: 274,
              textOverflow: 'ellipsis',
            },
          },

          Subtitle: {
            x: 54,
            y: 31,
            text: {
              text: '',
              fontSize: 16,
              fontFace: TYPOGRAPHY.FONT_FAMILY,
              textColor: COLORS.TEXT_GRAY,
              maxLines: 1,
              wordWrapWidth: 274,
              textOverflow: 'ellipsis',
            },
          },
        },
      },

      // Anillo de foco pre-instanciado (evita recompilar shaders al navegar con el control)
      FocusRing: {
        alpha: 0,
        x: -3,
        y: -3,
        w: COMPONENT_SIZE.CARD_WIDTH + 6,
        h: COMPONENT_SIZE.CARD_HEIGHT + 6,
        rect: true,
        color: COLORS.TRANSPARENT,
        shader: {
          type: Lightning.shaders.RoundedRectangle,
          radius: BORDER_RADIUS.LARGE,
          stroke: 4,
          strokeColor: COLORS.FOCUS_WHITE,
        },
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

    // Miniatura 16:9
    let rawThumb = channel.ChannelImgUrl || ''
    if (isLiveGroup && mainActive) {
      rawThumb = mainActive.ThumbnailUrl || channel.ChannelImgUrl || ''
    } else if (!isLiveGroup && channel.ChannelBannerUrl) {
      rawThumb = `${channel.ChannelBannerUrl}=w640-fcrop64=1,00005a57ffffa5a8-k-c0xffffffff-no-nd-rj`
    }

    this.tag('Body.Thumb').item = {
      imageUrl: rawThumb,
      cacheKey: isLiveGroup && mainActive ? channel.LastActivityAt : '',
      altText: mainActive ? mainActive.Title : channel.ChannelName,
      fallbackText: channel.ChannelName,
      isLive: Boolean(isLiveGroup && mainActive && mainActive.Live !== false),
      isPremiere: Boolean(mainActive && mainActive.IsPremiere),
    }

    // Indicador de múltiples transmisiones simultáneas
    if (isLiveGroup && activeVideos.length > 1) {
      const text = `${activeVideos.length} EN VIVO`
      const w = text.length * 8 + 24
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

    // Logo pequeño + Textos inferiores
    const logoUrl = channel.ChannelImgUrl ? getOptimizedImageUrl(channel.ChannelImgUrl, 80) : ''
    if (logoUrl) {
      if (this._lastLogoUrl !== logoUrl) {
        this._lastLogoUrl = logoUrl
        this.tag('Body.MetaStrip.Logo').alpha = 0.001
        this.tag('Body.MetaStrip.Logo').src = logoUrl
      }
      this.tag('Body.MetaStrip.ChannelTitle').x = 54
      this.tag('Body.MetaStrip.Subtitle').x = 54
      this.tag('Body.MetaStrip.ChannelTitle').text.wordWrapWidth = 274
      this.tag('Body.MetaStrip.Subtitle').text.wordWrapWidth = 274
    } else {
      this._lastLogoUrl = ''
      this.tag('Body.MetaStrip.Logo').alpha = 0
      this.tag('Body.MetaStrip.ChannelTitle').x = 14
      this.tag('Body.MetaStrip.Subtitle').x = 14
      this.tag('Body.MetaStrip.ChannelTitle').text.wordWrapWidth = 312
      this.tag('Body.MetaStrip.Subtitle').text.wordWrapWidth = 312
    }

    this.tag('Body.MetaStrip.ChannelTitle').text.text = channel.ChannelName || ''

    if (isLiveGroup && mainActive) {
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
      smooth: { scale: 1.05 },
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
      smooth: { scale: 1.0 },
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
