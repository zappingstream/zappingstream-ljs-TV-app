import { Lightning } from '@lightningjs/sdk'
import { COLORS, TYPOGRAPHY, BORDER_RADIUS } from '../constants/colors.js'

export default class SearchModal extends Lightning.Component {
  static _template() {
    return {
      w: 1920,
      h: 1080,
      Background: {
        w: 1920,
        h: 1080,
        rect: true,
        color: 0xd908080a,
      },
      Container: {
        x: 960,
        y: 540,
        mount: 0.5,
        w: 1180,
        h: 640,
        rect: true,
        color: COLORS.BG_DARK,
        shader: {
          type: Lightning.shaders.RoundedRectangle,
          radius: BORDER_RADIUS.LARGE,
          stroke: 2,
          strokeColor: COLORS.BORDER_LIGHT,
        },
        AccentBar: {
          x: 48,
          y: 36,
          w: 6,
          h: 34,
          rect: true,
          color: COLORS.NETFLIX_RED,
        },
        Title: {
          x: 68,
          y: 32,
          text: {
            text: 'Buscar canal',
            fontSize: 32,
            fontStyle: 'bold',
            fontFace: TYPOGRAPHY.FONT_FAMILY,
            textColor: COLORS.TEXT_WHITE,
          },
        },
        InputBox: {
          x: 48,
          y: 92,
          w: 1084,
          h: 68,
          rect: true,
          color: COLORS.BG_BLACK,
          shader: {
            type: Lightning.shaders.RoundedRectangle,
            radius: BORDER_RADIUS.MEDIUM,
            stroke: 2,
            strokeColor: COLORS.NETFLIX_RED,
          },
          InputText: {
            x: 24,
            mountY: 0.5,
            y: 35,
            text: {
              text: '',
              fontSize: 28,
              fontFace: TYPOGRAPHY.FONT_FAMILY,
              textColor: COLORS.TEXT_WHITE,
            },
          },
        },
        Keyboard: {
          x: 48,
          y: 190,
        },
        Hint: {
          x: 590,
          y: 594,
          mountX: 0.5,
          text: {
            text: 'OK  Escribir / Ejecutar     •     ↩ ATRÁS  Cerrar',
            fontSize: 17,
            fontFace: TYPOGRAPHY.FONT_FAMILY,
            textColor: COLORS.TEXT_MUTED,
          },
        },
      },
    }
  }

  _construct() {
    this._searchText = ''
    this._onSearch = null
    this._rowIndex = 0
    this._colIndex = 0
    this._prevFlatIndex = -1
    this._keyboardLayout = [
      ['Q', 'W', 'E', 'R', 'T', 'Y', 'U', 'I', 'O', 'P'],
      ['A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L', 'Ñ'],
      ['Z', 'X', 'C', 'V', 'B', 'N', 'M', '1', '2', '3'],
      ['4', '5', '6', '7', '8', '9', '0', '-', '_'],
      ['ESPACIO', 'BORRAR', 'LIMPIAR', 'BUSCAR', 'CANCELAR'],
    ]
    this._keysGrid = []
  }

  _init() {
    this._buildKeyboard()
  }

  set config(data) {
    this._onSearch = data.onSearch
    this._searchText = data.searchText || ''
    this._updateDisplay()
    this._rowIndex = 0
    this._colIndex = 0
    this._updateKeyboardFocus()
  }

  _updateDisplay() {
    const input = this.tag('Container.InputBox.InputText')
    if (this._searchText) {
      input.text.text = `${this._searchText}|`
      input.text.textColor = COLORS.TEXT_WHITE
    } else {
      input.text.text = 'Escribí el nombre del canal...'
      input.text.textColor = COLORS.TEXT_MUTED
    }
  }

  _buildKeyboard() {
    const keyboard = this.tag('Container.Keyboard')
    const gap = 12
    const areaW = 1084

    let yPos = 0
    const keysList = []
    this._keysGrid = []

    this._keyboardLayout.forEach((row) => {
      const rowNodes = []
      const rowWidth = row.reduce((acc, key) => acc + this._getKeyWidth(key) + gap, 0) - gap
      let xPos = Math.round((areaW - rowWidth) / 2)

      row.forEach((key) => {
        const bw = this._getKeyWidth(key)
        const isPrimaryAction = key === 'BUSCAR'

        keysList.push({
          x: xPos,
          y: yPos,
          w: bw,
          h: 62,
          rect: true,
          color: isPrimaryAction ? COLORS.NETFLIX_RED : COLORS.BG_PANEL,
          _baseColor: isPrimaryAction ? COLORS.NETFLIX_RED : COLORS.BG_PANEL,
          shader: { type: Lightning.shaders.RoundedRectangle, radius: BORDER_RADIUS.MEDIUM },
          Label: {
            x: bw / 2,
            y: 32,
            mount: 0.5,
            text: {
              text: key,
              fontSize: key.length > 1 ? 20 : 24,
              fontStyle: 'bold',
              fontFace: TYPOGRAPHY.FONT_FAMILY,
              textColor: COLORS.TEXT_WHITE,
            },
          },
        })
        rowNodes.push({ key, index: keysList.length - 1 })
        xPos += bw + gap
      })

      this._keysGrid.push(rowNodes)
      yPos += 62 + gap
    })

    keyboard.children = keysList
  }

  _getKeyWidth(key) {
    if (key === 'ESPACIO') return 210
    if (key === 'BUSCAR') return 200
    if (key === 'BORRAR' || key === 'LIMPIAR' || key === 'CANCELAR') return 180
    return 76
  }

  /**
   * Actualización O(1) de foco: solo modifica la tecla anterior y la nueva (2 patches en vez de 45)
   */
  _updateKeyboardFocus() {
    const children = this.tag('Container.Keyboard').children
    if (!children || children.length === 0) return

    if (this._prevFlatIndex >= 0 && children[this._prevFlatIndex]) {
      const prevBtn = children[this._prevFlatIndex]
      prevBtn.patch({
        color: prevBtn._baseColor || COLORS.BG_PANEL,
        Label: { text: { textColor: COLORS.TEXT_WHITE } },
      })
    }

    const flatIndex = this._keysGrid[this._rowIndex][this._colIndex].index
    const btn = children[flatIndex]
    if (btn) {
      btn.patch({
        color: COLORS.FOCUS_WHITE,
        Label: { text: { textColor: COLORS.BG_BLACK } },
      })
      this._prevFlatIndex = flatIndex
    }
  }

  _handleUp() {
    if (this._rowIndex > 0) {
      const prevRatio = this._colIndex / Math.max(1, this._keysGrid[this._rowIndex].length - 1)
      this._rowIndex--
      const targetMax = this._keysGrid[this._rowIndex].length - 1
      this._colIndex = Math.min(targetMax, Math.round(prevRatio * targetMax))
      this._updateKeyboardFocus()
    }
    return true
  }

  _handleDown() {
    if (this._rowIndex < this._keysGrid.length - 1) {
      const prevRatio = this._colIndex / Math.max(1, this._keysGrid[this._rowIndex].length - 1)
      this._rowIndex++
      const targetMax = this._keysGrid[this._rowIndex].length - 1
      this._colIndex = Math.min(targetMax, Math.round(prevRatio * targetMax))
      this._updateKeyboardFocus()
    }
    return true
  }

  _handleLeft() {
    if (this._colIndex > 0) {
      this._colIndex--
      this._updateKeyboardFocus()
    }
    return true
  }

  _handleRight() {
    if (this._colIndex < this._keysGrid[this._rowIndex].length - 1) {
      this._colIndex++
      this._updateKeyboardFocus()
    }
    return true
  }

  _handleEnter() {
    const key = this._keysGrid[this._rowIndex][this._colIndex].key

    if (key === 'ESPACIO') {
      this._searchText += ' '
    } else if (key === 'BORRAR') {
      if (this._searchText.length > 0) {
        this._searchText = this._searchText.slice(0, -1)
      }
    } else if (key === 'LIMPIAR') {
      this._searchText = ''
      if (this._onSearch) this._onSearch('')
      this.fireAncestors('$closeSearchModal')
      return true
    } else if (key === 'CANCELAR') {
      this.fireAncestors('$closeSearchModal')
      return true
    } else if (key === 'BUSCAR') {
      if (this._onSearch) this._onSearch(this._searchText.trim())
      this.fireAncestors('$closeSearchModal')
      return true
    } else {
      this._searchText += key.toLowerCase()
    }

    this._updateDisplay()
    return true
  }

  _handleKey(e) {
    if (!e || !e.key) return false
    if (e.key === 'Backspace') {
      this._searchText = this._searchText.slice(0, -1)
      this._updateDisplay()
      return true
    }
    if (e.key.length === 1 && /^[a-zA-Z0-9ñÑ _-]$/.test(e.key)) {
      this._searchText += e.key.toLowerCase()
      this._updateDisplay()
      return true
    }
    return false
  }

  _handleBack() {
    this.fireAncestors('$closeSearchModal')
    return true
  }
}
