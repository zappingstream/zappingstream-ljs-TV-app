import { Lightning, Utils } from '@lightningjs/sdk'
import { COLORS, TYPOGRAPHY, BORDER_RADIUS } from '../constants/colors.js'

class NavPill extends Lightning.Component {
  static _template() {
    return {
      h: 50,
      rect: true,
      color: COLORS.TRANSPARENT,
      shader: { type: Lightning.shaders.RoundedRectangle, radius: BORDER_RADIUS.MEDIUM },
      Label: {
        mount: 0.5,
        text: {
          text: '',
          fontSize: TYPOGRAPHY.FONT_SIZE_NORMAL,
          fontFace: TYPOGRAPHY.FONT_FAMILY,
          textColor: COLORS.TEXT_LIGHT,
          maxLines: 1,
          textOverflow: 'ellipsis',
        },
      },
      ActiveBar: {
        alpha: 0,
        rect: true,
        h: 4,
        y: 46,
        color: COLORS.NETFLIX_RED,
      },
    }
  }

  _init() {
    this._syncGeometry()
    this._updateAppearance()
  }

  _syncGeometry() {
    const width = this.w || 160
    this.tag('Label').patch({
      x: width / 2,
      y: 26,
      text: {
        wordWrapWidth: width > 24 ? width - 24 : width,
      },
    })
    this.tag('ActiveBar').patch({
      x: Math.round(width * 0.18),
      w: Math.round(width * 0.64),
    })
  }

  set label(v) {
    this.tag('Label').text.text = v
  }

  set variant(v) {
    this._variant = v // 'tab' | 'filter' | 'action'
    this._updateAppearance()
  }

  set isActive(v) {
    this._isActiveFlag = Boolean(v)
    this._updateAppearance()
  }

  _updateAppearance() {
    const focused = this.hasFocus()
    const isTab = this._variant === 'tab'

    if (focused) {
      this.patch({
        color: COLORS.FOCUS_WHITE,
        Label: {
          text: {
            textColor: COLORS.BG_BLACK,
            fontStyle: 'bold',
          },
        },
        ActiveBar: {
          alpha: this._isActiveFlag && isTab ? 1 : 0,
        },
      })
      return
    }

    if (isTab) {
      this.patch({
        color: COLORS.TRANSPARENT,
        Label: {
          text: {
            textColor: this._isActiveFlag ? COLORS.TEXT_WHITE : COLORS.TEXT_GRAY,
            fontStyle: this._isActiveFlag ? 'bold' : 'normal',
          },
        },
        ActiveBar: {
          alpha: this._isActiveFlag ? 1 : 0,
        },
      })
      return
    }

    // Filtros y acciones rápidas
    this.patch({
      color: this._isActiveFlag ? 0xff2c1215 : COLORS.BG_PANEL,
      Label: {
        text: {
          textColor: this._isActiveFlag ? COLORS.TEXT_WHITE : COLORS.TEXT_LIGHT,
          fontStyle: this._isActiveFlag ? 'bold' : 'normal',
        },
      },
      ActiveBar: {
        alpha: this._isActiveFlag ? 1 : 0,
      },
    })
  }

  _focus() {
    this._updateAppearance()
  }

  _unfocus() {
    this._updateAppearance()
  }

  _handleEnter() {
    this.fireAncestors('$onHeaderAction', this.ref)
    return true
  }
}

export default class AppHeader extends Lightning.Component {
  static _template() {
    return {
      w: 1920,
      h: 96,
      Backdrop: {
        w: 1920,
        h: 96,
        rect: true,
        color: 0xf20e0e12,
      },
      BottomHairline: {
        y: 95,
        w: 1920,
        h: 1,
        rect: true,
        color: 0x22ffffff,
      },
      Logo: {
        x: 60,
        y: 9,
        w: 149,
        h: 78,
        src:
          window.location && window.location.protocol.indexOf('http') === 0
            ? `${Utils.asset('images/logo.png')}?v=2`
            : Utils.asset('images/logo.png'),
      },
      Controls: {
        x: 0,
        y: 23,
        ModeCards: {
          type: NavPill,
          ref: 'ModeCards',
          x: 226,
          w: 128,
          variant: 'tab',
        },
        ModeGrid: {
          type: NavPill,
          ref: 'ModeGrid',
          x: 364,
          w: 210,
          variant: 'tab',
        },
        Sep1: {
          x: 590,
          y: 11,
          w: 1,
          h: 28,
          rect: true,
          color: 0x33ffffff,
        },
        Search: {
          type: NavPill,
          ref: 'Search',
          x: 608,
          w: 256,
          variant: 'filter',
        },
        Province: {
          type: NavPill,
          ref: 'Province',
          x: 878,
          w: 266,
          variant: 'filter',
        },
        City: {
          type: NavPill,
          ref: 'City',
          x: 1158,
          w: 252,
          variant: 'filter',
        },
        Refresh: {
          type: NavPill,
          ref: 'Refresh',
          x: 1506,
          w: 190,
          variant: 'action',
        },
        Info: {
          type: NavPill,
          ref: 'Info',
          x: 1710,
          w: 146,
          variant: 'action',
        },
      },
    }
  }

  _construct() {
    this._index = 0
    this._controls = ['ModeCards', 'ModeGrid', 'Search', 'Province', 'City', 'Refresh', 'Info']
    this._hasCities = true
    this._isRefreshing = false
  }

  set config(data) {
    const {
      searchText,
      viewMode,
      selectedProvince,
      selectedCity,
      cities,
      isRefreshing,
      callbacks,
    } = data

    this._callbacks = callbacks || {}
    this._isRefreshing = Boolean(isRefreshing)

    this.tag('Controls.ModeCards').label = 'Inicio'
    this.tag('Controls.ModeCards').isActive = viewMode === 'cards'

    this.tag('Controls.ModeGrid').label = 'Transmisiones'
    this.tag('Controls.ModeGrid').isActive = viewMode === 'grid'

    this.tag('Controls.Search').label = searchText ? `🔍 "${searchText}"` : '🔍 Buscar'
    this.tag('Controls.Search').isActive = Boolean(searchText)

    this.tag('Controls.Province').label = selectedProvince
      ? `📍 ${selectedProvince}`
      : 'Provincia: Todas'
    this.tag('Controls.Province').isActive = Boolean(selectedProvince)

    this.tag('Controls.City').label = selectedCity ? `📍 ${selectedCity}` : 'Ciudad: Todas'
    this.tag('Controls.City').isActive = Boolean(selectedCity)

    this._hasCities = Boolean(cities && cities.length > 0)
    this.tag('Controls.City').alpha = this._hasCities ? 1 : 0.4

    this.tag('Controls.Refresh').label = this._isRefreshing ? '↻ Cargando...' : '↻ Actualizar'
    this.tag('Controls.Refresh').alpha = this._isRefreshing ? 0.55 : 1

    this.tag('Controls.Info').label = 'ℹ Info'
  }

  _handleLeft() {
    if (this._index > 0) {
      this._index--
      if (this._controls[this._index] === 'City' && !this._hasCities && this._index > 0) {
        this._index--
      }
      this._refocus()
      return true
    }
    return false
  }

  _handleRight() {
    if (this._index < this._controls.length - 1) {
      this._index++
      if (
        this._controls[this._index] === 'City' &&
        !this._hasCities &&
        this._index < this._controls.length - 1
      ) {
        this._index++
      }
      this._refocus()
      return true
    }
    return false
  }

  _getFocused() {
    const controlRef = this._controls[this._index]
    return this.tag(`Controls.${controlRef}`)
  }

  $onHeaderAction(ref) {
    if (!this._callbacks) return

    switch (ref) {
      case 'ModeCards':
        if (this._callbacks.onViewModeChange) this._callbacks.onViewModeChange('cards')
        break
      case 'ModeGrid':
        if (this._callbacks.onViewModeChange) this._callbacks.onViewModeChange('grid')
        break
      case 'Search':
        if (this._callbacks.onSearchClick) this._callbacks.onSearchClick()
        break
      case 'Province':
        if (this._callbacks.onProvinceClick) this._callbacks.onProvinceClick()
        break
      case 'City':
        if (this._hasCities && this._callbacks.onCityClick) this._callbacks.onCityClick()
        break
      case 'Refresh':
        if (!this._isRefreshing && this._callbacks.onRefresh) this._callbacks.onRefresh()
        break
      case 'Info':
        if (this._callbacks.onShowInfo) this._callbacks.onShowInfo()
        break
    }
  }
}
