import { Lightning } from '@lightningjs/sdk'
import { COLORS, TYPOGRAPHY, BORDER_RADIUS } from '../constants/colors.js'
import { getOptimizedImageUrl } from '../utils.js'

export default class InfoModal extends Lightning.Component {
  static _template() {
    return {
      w: 1920,
      h: 1080,
      rect: true,
      color: 0xd908080a,
      alpha: 0,

      Content: {
        mount: 0.5,
        x: 960,
        y: 540,
        w: 1220,
        h: 780,
        rect: true,
        color: COLORS.BG_DARK,
        shader: {
          type: Lightning.shaders.RoundedRectangle,
          radius: BORDER_RADIUS.LARGE,
          stroke: 2,
          strokeColor: COLORS.BORDER_LIGHT,
        },

        TopAccent: {
          x: 0,
          y: 0,
          w: 1220,
          h: 6,
          rect: true,
          color: COLORS.NETFLIX_RED,
        },

        // Vista 1: Acerca de Zapping Stream
        AboutView: {
          alpha: 1,
          Title: {
            x: 610,
            y: 48,
            mountX: 0.5,
            text: {
              text: '¿Qué es Zapping Stream?',
              fontSize: 42,
              fontStyle: 'bold',
              fontFace: TYPOGRAPHY.FONT_FAMILY,
              textColor: COLORS.TEXT_WHITE,
            },
          },
          Body: {
            x: 76,
            y: 132,
            text: {
              text: 'Zapping Stream reúne todos los canales de streaming de Argentina en un solo lugar. Nuestro objetivo es brindarle a la comunidad un punto de acceso y descubrimiento de canales y contenidos locales por fuera del algoritmo.\n\nPodés navegar las señales en vivo al instante o explorar la guía de transmisiones programadas por día, provincia y ciudad.',
              fontSize: 24,
              fontFace: TYPOGRAPHY.FONT_FAMILY,
              textColor: COLORS.TEXT_LIGHT,
              wordWrapWidth: 1068,
              lineHeight: 36,
            },
          },
          ContactBox: {
            x: 76,
            y: 366,
            w: 1068,
            h: 108,
            rect: true,
            color: COLORS.BG_PANEL,
            shader: { type: Lightning.shaders.RoundedRectangle, radius: BORDER_RADIUS.MEDIUM },
            ContactText: {
              mount: 0.5,
              x: 534,
              y: 54,
              text: {
                text: '¿Querés sumar tu canal o solicitar la baja de contenido?\nEscribinos a: contacto@zappingstream.com',
                fontSize: 23,
                fontStyle: 'bold',
                fontFace: TYPOGRAPHY.FONT_FAMILY,
                textColor: COLORS.TEXT_WHITE,
                wordWrapWidth: 1000,
                lineHeight: 34,
                textAlign: 'center',
              },
            },
          },
          Legal: {
            x: 76,
            y: 504,
            text: {
              text: 'Al utilizar esta aplicación aceptás los Términos de Servicio de YouTube y la Política de Privacidad de Google. Los logotipos, miniaturas, nombres y descripciones se obtienen de YouTube API Services.\n\nDirectorio independiente: no alojamos ni retransmitimos contenido propio. Todos los videos y marcas pertenecen a sus respectivos creadores.',
              fontSize: 19,
              fontFace: TYPOGRAPHY.FONT_FAMILY,
              textColor: COLORS.TEXT_GRAY,
              wordWrapWidth: 1068,
              lineHeight: 28,
            },
          },
        },

        // Vista 2: Ficha de Canal Individual (desde Guía de Transmisiones)
        ChannelView: {
          alpha: 0,
          Avatar: {
            x: 76,
            y: 62,
            w: 96,
            h: 96,
            alpha: 0,
            shader: { type: Lightning.shaders.RoundedRectangle, radius: 48 },
          },
          Name: {
            x: 196,
            y: 64,
            text: {
              text: '',
              fontSize: 42,
              fontStyle: 'bold',
              fontFace: TYPOGRAPHY.FONT_FAMILY,
              textColor: COLORS.TEXT_WHITE,
              maxLines: 1,
              wordWrapWidth: 940,
              textOverflow: 'ellipsis',
            },
          },
          Meta: {
            x: 196,
            y: 122,
            text: {
              text: '',
              fontSize: 22,
              fontStyle: 'bold',
              fontFace: TYPOGRAPHY.FONT_FAMILY,
              textColor: COLORS.NETFLIX_RED,
            },
          },
          Description: {
            x: 76,
            y: 200,
            text: {
              text: '',
              fontSize: 24,
              fontFace: TYPOGRAPHY.FONT_FAMILY,
              textColor: COLORS.TEXT_LIGHT,
              wordWrapWidth: 1068,
              maxLines: 10,
              lineHeight: 36,
              textOverflow: 'ellipsis',
            },
          },
        },

        // Botonera inferior
        Actions: {
          y: 676,
          PrimaryBtn: {
            alpha: 0,
            x: 370,
            w: 230,
            h: 56,
            rect: true,
            color: COLORS.NETFLIX_RED,
            shader: { type: Lightning.shaders.RoundedRectangle, radius: BORDER_RADIUS.MEDIUM },
            Label: {
              mount: 0.5,
              x: 115,
              y: 29,
              text: {
                text: '▶  Ver canal',
                fontSize: 22,
                fontStyle: 'bold',
                fontFace: TYPOGRAPHY.FONT_FAMILY,
                textColor: COLORS.TEXT_WHITE,
              },
            },
          },
          CloseBtn: {
            x: 495,
            w: 230,
            h: 56,
            rect: true,
            color: COLORS.FOCUS_WHITE,
            shader: { type: Lightning.shaders.RoundedRectangle, radius: BORDER_RADIUS.MEDIUM },
            Label: {
              mount: 0.5,
              x: 115,
              y: 29,
              text: {
                text: 'Volver',
                fontSize: 22,
                fontStyle: 'bold',
                fontFace: TYPOGRAPHY.FONT_FAMILY,
                textColor: COLORS.BG_BLACK,
              },
            },
          },
        },
      },
    }
  }

  _construct() {
    this._mode = 'about' // 'about' | 'channel'
    this._btnIndex = 0 // 0 = PrimaryBtn (si channel), 1 = CloseBtn
    this._channel = null
    this._onPlayChannel = null
  }

  _init() {
    this.tag('Content.ChannelView.Avatar').on('txLoaded', () => {
      this.tag('Content.ChannelView.Avatar').alpha = 1
    })
    this.tag('Content.ChannelView.Avatar').on('txError', () => {
      this.tag('Content.ChannelView.Avatar').alpha = 0
    })
  }

  set onClose(callback) {
    this._onCloseCallback = callback
  }

  set modalData(data) {
    if (!data || !data.channel) {
      this._mode = 'about'
      this._channel = null
      this._onPlayChannel = null
      this._btnIndex = 1
      this.tag('Content.AboutView').alpha = 1
      this.tag('Content.ChannelView').alpha = 0
      this.tag('Content.Actions.PrimaryBtn').alpha = 0
      this.tag('Content.Actions.CloseBtn').x = 495
      this._updateButtonsVisual()
      return
    }

    this._mode = 'channel'
    this._channel = data.channel
    this._onPlayChannel = data.onPlayChannel
    this._btnIndex = 0

    const ch = data.channel
    const activesCount = ch.Actives ? Object.keys(ch.Actives).length : 0
    const upcomingCount = ch.Upcoming ? Object.keys(ch.Upcoming).length : 0

    this.tag('Content.AboutView').alpha = 0
    this.tag('Content.ChannelView').alpha = 1

    const avatarSrc = ch.ChannelImgUrl ? getOptimizedImageUrl(ch.ChannelImgUrl, 160) : ''
    if (avatarSrc) {
      this.tag('Content.ChannelView.Avatar').alpha = 0.001
      this.tag('Content.ChannelView.Avatar').src = avatarSrc
      this.tag('Content.ChannelView.Name').x = 196
      this.tag('Content.ChannelView.Meta').x = 196
    } else {
      this.tag('Content.ChannelView.Avatar').alpha = 0
      this.tag('Content.ChannelView.Name').x = 76
      this.tag('Content.ChannelView.Meta').x = 76
    }

    this.tag('Content.ChannelView.Name').text.text = ch.ChannelName || ''

    const metaParts = []
    if (activesCount > 0) metaParts.push('● EN VIVO AHORA')
    else metaParts.push('ON DEMAND')
    if (ch.ChannelCity) {
      metaParts.push(
        data.provinceName && data.provinceName !== ch.ChannelCity
          ? `📍 ${ch.ChannelCity}, ${data.provinceName}`
          : `📍 ${ch.ChannelCity}`,
      )
    }
    if (upcomingCount > 0) metaParts.push(`${upcomingCount} próximas en guía`)

    this.tag('Content.ChannelView.Meta').text.text = metaParts.join('   •   ')
    this.tag('Content.ChannelView.Description').text.text =
      ch.ChannelDescription || 'Sin descripción disponible para este canal.'

    this.tag('Content.Actions.PrimaryBtn').patch({
      alpha: 1,
      x: 350,
      w: 250,
      Label: {
        x: 125,
        text: { text: activesCount > 0 ? '▶  Ver en vivo' : '📅  Transmisiones' },
      },
    })
    this.tag('Content.Actions.CloseBtn').x = 625
    this._updateButtonsVisual()
  }

  _updateButtonsVisual() {
    const primaryFocused = this._mode === 'channel' && this._btnIndex === 0
    const closeFocused = this._mode !== 'channel' || this._btnIndex === 1

    this.tag('Content.Actions.PrimaryBtn').patch({
      color: primaryFocused ? COLORS.FOCUS_WHITE : COLORS.NETFLIX_RED,
      Label: {
        text: { textColor: primaryFocused ? COLORS.BG_BLACK : COLORS.TEXT_WHITE },
      },
    })

    this.tag('Content.Actions.CloseBtn').patch({
      color: closeFocused ? COLORS.FOCUS_WHITE : COLORS.BG_PANEL,
      Label: {
        text: { textColor: closeFocused ? COLORS.BG_BLACK : COLORS.TEXT_WHITE },
      },
    })
  }

  _handleLeft() {
    if (this._mode === 'channel' && this._btnIndex === 1) {
      this._btnIndex = 0
      this._updateButtonsVisual()
    }
    return true
  }

  _handleRight() {
    if (this._mode === 'channel' && this._btnIndex === 0) {
      this._btnIndex = 1
      this._updateButtonsVisual()
    }
    return true
  }

  _handleEnter() {
    if (this._mode === 'channel' && this._btnIndex === 0 && this._channel && this._onPlayChannel) {
      const targetChannel = this._channel
      const playFn = this._onPlayChannel
      if (this._onCloseCallback) this._onCloseCallback()
      playFn(targetChannel)
      return true
    }
    if (this._onCloseCallback) this._onCloseCallback()
    return true
  }

  _handleBack() {
    if (this._onCloseCallback) this._onCloseCallback()
    return true
  }

  _focus() {
    this._updateButtonsVisual()
  }

  _getFocused() {
    return this
  }
}
