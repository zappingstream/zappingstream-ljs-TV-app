import { Lightning } from '@lightningjs/sdk'
import { COLORS, BORDER_RADIUS, COMPONENT_SIZE, TYPOGRAPHY } from '../constants/colors.js'

export default class ScrollArrow extends Lightning.Component {
  static _template() {
    return {
      w: COMPONENT_SIZE.ARROW_SIZE,
      h: COMPONENT_SIZE.ARROW_SIZE,
      rect: true,
      color: 0xd918181c,
      shader: { type: Lightning.shaders.RoundedRectangle, radius: BORDER_RADIUS.CIRCLE },

      Icon: {
        mount: 0.5,
        x: COMPONENT_SIZE.ARROW_SIZE / 2,
        y: COMPONENT_SIZE.ARROW_SIZE / 2,
        text: {
          text: '',
          fontSize: 30,
          fontStyle: 'bold',
          fontFace: TYPOGRAPHY.FONT_FAMILY,
          textColor: COLORS.TEXT_WHITE,
          textAlign: 'center',
        },
      },
    }
  }

  _construct() {
    this._direction = 'left'
    this._isDisabled = false
    this._onPress = () => {}
  }

  set direction(val) {
    this._direction = val
    this.tag('Icon').text.text = this._direction === 'left' ? '‹' : '›'
  }

  set isDisabled(val) {
    this._isDisabled = val
    this._updateVisuals()
  }

  set onPress(fn) {
    this._onPress = fn
  }

  _focus() {
    if (this._isDisabled) return

    this.patch({
      color: COLORS.FOCUS_WHITE,
      smooth: { scale: 1.08 },
      Icon: { text: { textColor: COLORS.BG_BLACK } },
    })
  }

  _unfocus() {
    this.patch({
      color: 0xd918181c,
      smooth: { scale: 1.0 },
      Icon: { text: { textColor: COLORS.TEXT_WHITE } },
    })
  }

  _handleEnter() {
    if (!this._isDisabled) {
      this._onPress()
    }
    return true
  }

  _updateVisuals() {
    if (this._isDisabled) {
      this.patch({
        alpha: 0.25,
        Icon: { text: { textColor: COLORS.BORDER_DISABLED } },
      })
    } else {
      this.patch({
        alpha: 1,
        Icon: { text: { textColor: COLORS.TEXT_WHITE } },
      })
    }
  }
}
