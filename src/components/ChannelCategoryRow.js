import { Lightning } from '@lightningjs/sdk'
import ChannelCard from './ChannelCard.js'
import { COLORS, TYPOGRAPHY, SPACING, COMPONENT_SIZE } from '../constants/colors.js'

const CARD_STEP = COMPONENT_SIZE.CARD_WIDTH + SPACING.GAP_LARGE // 340 + 24 = 364px

export default class ChannelCategoryRow extends Lightning.Component {
  static _template() {
    return {
      w: 1920,
      h: 304,
      alpha: 1,

      AccentTick: {
        x: SPACING.SAFE_X,
        y: 5,
        w: 5,
        h: 24,
        rect: true,
        color: COLORS.NETFLIX_RED,
        alpha: 0.7,
      },

      Title: {
        x: SPACING.SAFE_X + 14,
        y: 0,
        text: {
          text: '',
          fontSize: 26,
          fontStyle: 'bold',
          fontFace: TYPOGRAPHY.FONT_FAMILY,
          textColor: COLORS.TEXT_LIGHT,
        },
      },

      Slider: {
        x: SPACING.SAFE_X,
        y: 44,
        Items: {},
      },
    }
  }

  _init() {
    this._index = 0
    this._poolSize = 12
    const items = []
    for (let i = 0; i < this._poolSize; i++) {
      items.push({ type: ChannelCard, alpha: 0, x: -9999 })
    }
    this.tag('Slider.Items').children = items
    this._cardsPool = this.tag('Slider.Items').children
  }

  set category(data) {
    const {
      title,
      channels,
      toggleInfo,
      abrirCanal,
      abrirCanalOnStreams,
      abrirCanalOnDemand,
      navigateYouTube,
    } = data

    if (!channels || channels.length === 0) {
      this.alpha = 0
      this._channelData = []
      return
    }

    this.alpha = 1
    this._isLiveGroup = title === 'AHORA' || title === 'EN VIVO AHORA'
    const displayTitle = this._isLiveGroup ? 'En Vivo Ahora' : 'Canales On Demand'
    this.tag('Title').text.text = `${displayTitle}  (${channels.length})`

    this._callbacks = {
      toggleInfo,
      abrirCanal,
      abrirCanalOnStreams,
      abrirCanalOnDemand,
      navigateYouTube,
    }

    let currentFocusedName = null
    if (this._channelData && this._channelData[this._index]) {
      currentFocusedName = this._channelData[this._index].channel.ChannelName
    }

    this._channelData = channels.map((channel, i) => ({
      channel,
      x: i * CARD_STEP,
      index: i,
    }))

    if (currentFocusedName) {
      const nextIdx = this._channelData.findIndex(
        (d) => d.channel.ChannelName === currentFocusedName,
      )
      this._index = nextIdx !== -1 ? nextIdx : 0
    } else if (this._index >= this._channelData.length) {
      this._index = 0
    }

    this._cardsPool.forEach((card) => {
      card._currentDataIdx = -1
      card.alpha = 0
      card.x = -9999
    })

    this._updateScroll(true)
  }

  getFocusedChannel() {
    if (!this._channelData || this._channelData.length === 0) return null
    const entry = this._channelData[this._index]
    return entry ? entry.channel : null
  }

  _focus() {
    this.tag('Title').text.textColor = COLORS.TEXT_WHITE
    this.tag('AccentTick').alpha = 1
  }

  _unfocus() {
    this.tag('Title').text.textColor = COLORS.TEXT_GRAY
    this.tag('AccentTick').alpha = 0.45
  }

  _handleLeft() {
    if (this._index > 0) {
      this._index--
      this._updateScroll(false)
      this._refocus()
      return true
    }
    return false
  }

  _handleRight() {
    if (this._channelData && this._index < this._channelData.length - 1) {
      this._index++
      this._updateScroll(false)
      this._refocus()
      return true
    }
    return false
  }

  _updateScroll(instant = false) {
    if (!this._channelData || this._channelData.length === 0) return

    const totalContentWidth =
      this._channelData.length * CARD_STEP - SPACING.GAP_LARGE + SPACING.SAFE_X * 2
    const visibleTrackWidth = 1920 - SPACING.SAFE_X

    let targetX = SPACING.SAFE_X - this._index * CARD_STEP
    if (totalContentWidth > 1920) {
      const minX = visibleTrackWidth - (this._channelData.length * CARD_STEP - SPACING.GAP_LARGE)
      targetX = Math.max(minX, Math.min(SPACING.SAFE_X, targetX))
    } else {
      targetX = SPACING.SAFE_X
    }

    if (instant) {
      this.tag('Slider').x = targetX
    } else {
      this.tag('Slider').patch({
        smooth: { x: [targetX, { duration: 0.18 }] },
      })
    }

    // Ventana de virtualización basada en la posición real targetX del Slider
    const leftVisibleCoord = Math.max(0, SPACING.SAFE_X - targetX)
    const rightVisibleCoord = leftVisibleCoord + (1920 - SPACING.SAFE_X)
    const startIdx = Math.max(0, Math.floor(leftVisibleCoord / CARD_STEP) - 1)
    const endIdx = Math.min(
      this._channelData.length - 1,
      Math.ceil(rightVisibleCoord / CARD_STEP) + 1,
    )

    this._cardsPool.forEach((card) => {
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
      const data = this._channelData[i]
      const poolIndex = i % this._poolSize
      const card = this._cardsPool[poolIndex]

      if (card._currentDataIdx !== i) {
        card.patch({
          x: data.x,
          alpha: 1,
          item: {
            channel: data.channel,
            isLiveGroup: this._isLiveGroup,
            ...this._callbacks,
          },
        })
        card._currentDataIdx = i
      }
    }
  }

  _getFocused() {
    if (!this._channelData || this._channelData.length === 0) return this
    const poolIndex = this._index % this._poolSize
    return this._cardsPool[poolIndex]
  }
}
