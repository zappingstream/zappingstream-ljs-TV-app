import { Lightning } from '@lightningjs/sdk'
import { COLORS, TYPOGRAPHY } from '../constants/colors.js'
import { formatBannerUrl, getOptimizedImageUrl } from '../utils.js'
import { scheduleVideoPreview, stopVideoPreview } from '../services/previewPlayer.js'

export default class HeroBanner extends Lightning.Component {
  static _template() {
    return {
      w: 1920,
      h: 350,
      clipping: true,
      BaseBg: {
        w: 1920,
        h: 350,
        rect: true,
        color: COLORS.BG_CANVAS,
      },
      ArtworkWrap: {
        x: 840,
        y: 0,
        w: 1080,
        h: 350,
        clipping: true,
        Backdrop: {
          x: 0,
          y: -45,
          w: 1080,
          h: 440,
          alpha: 0,
        },
        LeftGradient: {
          x: 0,
          y: 0,
          w: 520,
          h: 350,
          rect: true,
          colorLeft: COLORS.BG_CANVAS,
          colorRight: 0x00141414,
        },
        RightGradient: {
          x: 900,
          y: 0,
          w: 180,
          h: 350,
          rect: true,
          colorLeft: 0x00141414,
          colorRight: 0xc0141414,
        },
        TopGradient: {
          x: 0,
          y: 0,
          w: 1080,
          h: 70,
          rect: true,
          colorTop: 0xd9141414,
          colorBottom: 0x00141414,
        },
        BottomGradient: {
          x: 0,
          y: 220,
          w: 1080,
          h: 130,
          rect: true,
          colorTop: 0x00141414,
          colorBottom: COLORS.BG_CANVAS,
        },
      },
      Info: {
        x: 64,
        y: 22,
        StatusBadge: {
          h: 30,
          w: 140,
          rect: true,
          color: COLORS.NETFLIX_RED,
          Label: {
            mount: 0.5,
            x: 70,
            y: 16,
            text: {
              text: 'EN VIVO',
              fontSize: 16,
              fontStyle: 'bold',
              fontFace: TYPOGRAPHY.FONT_FAMILY,
              textColor: COLORS.TEXT_WHITE,
            },
          },
        },
        MetaText: {
          x: 156,
          y: 4,
          text: {
            text: '',
            fontSize: 20,
            fontFace: TYPOGRAPHY.FONT_FAMILY,
            textColor: COLORS.TEXT_GRAY,
            maxLines: 1,
            wordWrapWidth: 610,
            textOverflow: 'ellipsis',
          },
        },
        Avatar: {
          x: 0,
          y: 48,
          w: 46,
          h: 46,
          alpha: 0,
        },
        ChannelName: {
          x: 0,
          y: 42,
          text: {
            text: '',
            fontSize: TYPOGRAPHY.FONT_SIZE_HERO,
            fontStyle: 'bold',
            fontFace: TYPOGRAPHY.FONT_FAMILY,
            textColor: COLORS.TEXT_WHITE,
            maxLines: 1,
            wordWrapWidth: 710,
            textOverflow: 'ellipsis',
          },
        },
        Headline: {
          x: 0,
          y: 108,
          text: {
            text: '',
            fontSize: 26,
            fontStyle: 'bold',
            fontFace: TYPOGRAPHY.FONT_FAMILY,
            textColor: COLORS.TEXT_LIGHT,
            maxLines: 2,
            wordWrapWidth: 760,
            lineHeight: 34,
            textOverflow: 'ellipsis',
          },
        },
        Description: {
          x: 0,
          y: 184,
          text: {
            text: '',
            fontSize: 20,
            fontFace: TYPOGRAPHY.FONT_FAMILY,
            textColor: COLORS.TEXT_GRAY,
            maxLines: 2,
            wordWrapWidth: 760,
            lineHeight: 28,
            textOverflow: 'ellipsis',
          },
        },
        CtaHint: {
          x: 0,
          y: 256,
          h: 44,
          w: 380,
          rect: true,
          color: 0x24ffffff,
          Label: {
            mountY: 0.5,
            x: 18,
            y: 23,
            text: {
              text: '▶  OK para reproducir',
              fontSize: 20,
              fontStyle: 'bold',
              fontFace: TYPOGRAPHY.FONT_FAMILY,
              textColor: COLORS.TEXT_WHITE,
            },
          },
        },
      },
    }
  }

  _init() {
    this._backdropTimer = null
    this._currentBackdropSrc = ''

    this.tag('ArtworkWrap.Backdrop').on('txLoaded', () => {
      this.tag('ArtworkWrap.Backdrop').alpha = 0.88
    })

    this.tag('ArtworkWrap.Backdrop').on('txError', () => {
      this.tag('ArtworkWrap.Backdrop').alpha = 0
    })

    this.tag('Info.Avatar').on('txLoaded', () => {
      this.tag('Info.Avatar').alpha = 1
    })

    this.tag('Info.Avatar').on('txError', () => {
      this.tag('Info.Avatar').alpha = 0
    })
  }

  _detach() {
    if (this._backdropTimer) {
      clearTimeout(this._backdropTimer)
      this._backdropTimer = null
    }
    stopVideoPreview()
  }

  set featured(data) {
    if (!data || !data.channel) {
      this.alpha = 0
      stopVideoPreview()
      return
    }

    this.alpha = 1
    const { channel, provinceName = '', allowVideoPreview = true } = data
    const actives = channel.ActiveList || Object.values(channel.Actives || {})
    const mainActive = actives.length > 0 ? actives[0] : null
    const isLive = Boolean(mainActive)
    const isPremiere = Boolean(mainActive && mainActive.IsPremiere)

    // Programar vista previa de video en vivo por 10 segundos cubriendo exactamente el ArtworkWrap completo (x: 840, w: 1080)
    if (allowVideoPreview && isLive && mainActive.VideoId) {
      scheduleVideoPreview({
        videoId: mainActive.VideoId,
        rect: { x: 840, y: 96, w: 1080, h: 350 },
        cinematicFade: true,
        delayMs: 1500,
      })
    } else {
      stopVideoPreview()
    }

    let badgeText = 'ON DEMAND'
    let badgeColor = COLORS.BG_ELEVATED
    let badgeW = 144

    if (isLive) {
      badgeText = isPremiere ? '★ ESTRENO' : '● EN VIVO'
      badgeColor = isPremiere ? COLORS.PREMIERE_BADGE : COLORS.NETFLIX_RED
      badgeW = isPremiere ? 136 : 128
    }

    this.tag('Info.StatusBadge').patch({
      w: badgeW,
      color: badgeColor,
      Label: {
        x: badgeW / 2,
        text: { text: badgeText },
      },
    })

    const metaParts = []
    if (channel.ChannelCity) {
      metaParts.push(
        provinceName && provinceName !== channel.ChannelCity
          ? `${channel.ChannelCity}, ${provinceName}`
          : channel.ChannelCity,
      )
    }
    if (actives.length > 1) {
      metaParts.push(`${actives.length} transmisiones en simultáneo`)
    } else if (!isLive) {
      const upcomingCount = channel.Upcoming ? Object.keys(channel.Upcoming).length : 0
      if (upcomingCount > 0) {
        metaParts.push(`${upcomingCount} próximas en guía`)
      }
    }

    this.tag('Info.MetaText').patch({
      x: badgeW + 16,
      text: { text: metaParts.join('  •  ') },
    })

    const avatarUrl = channel.ChannelImgUrl
      ? getOptimizedImageUrl(channel.ChannelImgUrl, 80, '', 65)
      : ''
    if (avatarUrl) {
      if (this._lastAvatarUrl !== avatarUrl) {
        this._lastAvatarUrl = avatarUrl
        this.tag('Info.Avatar').alpha = 0.001
        this.tag('Info.Avatar').src = avatarUrl
      }
      this.tag('Info.ChannelName').x = 60
    } else {
      this._lastAvatarUrl = ''
      this.tag('Info.Avatar').alpha = 0
      this.tag('Info.ChannelName').x = 0
    }
    this.tag('Info.ChannelName').text.text = channel.ChannelName || ''

    if (isLive) {
      this.tag('Info.Headline').text.text = mainActive.Title || 'Transmisión en directo'
      this.tag('Info.Description').text.text =
        channel.ChannelDescription || 'Señal de streaming en vivo.'
    } else {
      this.tag('Info.Headline').text.text =
        channel.ChannelDescription || 'Explorá los programas y emisiones recientes de este canal.'
      this.tag('Info.Description').text.text = channel.ChannelCity
        ? `Canal de streaming desde ${channel.ChannelCity}.`
        : 'Seleccioná OK para ver su historial y grilla de transmisiones.'
    }

    let ctaText = '▶  OK para ver en vivo'
    if (actives.length > 1) {
      ctaText = `▶  OK para elegir transmisión (${actives.length})`
    } else if (!isLive) {
      ctaText = '📅  OK para ver transmisiones del canal'
    }
    const ctaW = Math.max(290, ctaText.length * 11 + 36)
    this.tag('Info.CtaHint').patch({
      w: ctaW,
      Label: { text: { text: ctaText } },
    })

    // En la vista previa superior mostramos la foto de portada (Banner o última miniatura de transmisión;
    // en vivo mostramos la miniatura del stream activo)
    const bannerFormatted = channel.ChannelBannerUrl
      ? formatBannerUrl(channel.ChannelBannerUrl)
      : ''
    const isBannerPhoto = Boolean(!isLive && bannerFormatted)

    const rawBackdrop = isLive
      ? mainActive.ThumbnailUrl || bannerFormatted || channel.ChannelImgUrl || ''
      : bannerFormatted || channel.LatestPreviewThumb || channel.ChannelImgUrl || ''

    const nextSrc = rawBackdrop
      ? getOptimizedImageUrl(
          rawBackdrop,
          isBannerPhoto ? 640 : 480,
          isLive ? channel.LastActivityAt || 'live' : '',
          66,
        )
      : ''

    if (this._backdropTimer) {
      clearTimeout(this._backdropTimer)
      this._backdropTimer = null
    }

    if (!nextSrc) {
      this._currentBackdropSrc = ''
      this.tag('ArtworkWrap.Backdrop').alpha = 0
      return
    }

    if (this._currentBackdropSrc === nextSrc) return

    // Debounce de 260ms: si el usuario se desplaza rápido con el control remoto, no decodifica imágenes intermedias
    this._backdropTimer = setTimeout(() => {
      this._currentBackdropSrc = nextSrc
      const backdrop = this.tag('ArtworkWrap.Backdrop')
      if (isBannerPhoto) {
        backdrop.patch({ x: 0, y: 15, w: 1080, h: 320 })
      } else {
        backdrop.patch({ x: 0, y: -45, w: 1080, h: 440 })
      }
      backdrop.alpha = 0.001
      backdrop.src = nextSrc
    }, 260)
  }
}
