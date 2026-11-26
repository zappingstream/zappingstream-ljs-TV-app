import { Lightning } from '@lightningjs/sdk'
import VideoCard from './VideoCard.js'
import { COLORS, BORDER_RADIUS, SPACING, TYPOGRAPHY } from '../constants/colors.js'
import { formatTimeOnly, getOptimizedImageUrl, isSameLocalDay } from '../utils.js'
import { ensureDateChannelsValidated, isDatePrevalidated } from '../services/channelService.js'

const DAY_BTN_W = 188
const DAY_BTN_STEP = 202 // 188 + 14 gap
const EVENT_W = 336
const EVENT_H = 254
const EVENT_STEP = 356 // 336 + 20 gap
const ROW_STRIDE = 276 // 254 + 22 gap

// ==========================================
// 1. Píldora de Día (DayButton)
// ==========================================
class DayButton extends Lightning.Component {
  static _template() {
    return {
      w: DAY_BTN_W,
      h: 50,
      rect: true,
      color: COLORS.BG_PANEL,
      shader: { type: Lightning.shaders.RoundedRectangle, radius: BORDER_RADIUS.PILL },
      Label: {
        mount: 0.5,
        x: DAY_BTN_W / 2,
        y: 25,
        text: {
          text: '',
          fontSize: 20,
          fontFace: TYPOGRAPHY.FONT_FAMILY,
          textColor: COLORS.TEXT_LIGHT,
        },
      },
      SelectedDot: {
        alpha: 0,
        mountX: 0.5,
        x: DAY_BTN_W / 2,
        y: 42,
        w: 28,
        h: 4,
        rect: true,
        color: COLORS.NETFLIX_RED,
      },
    }
  }

  set item(data) {
    this._item = data
    this.tag('Label').text.text = data.label
    this._updateState()
  }

  set isSelected(val) {
    this._isSelected = Boolean(val)
    this._updateState()
  }

  _updateState() {
    const focused = this.hasFocus()

    if (focused) {
      this.patch({
        color: COLORS.FOCUS_WHITE,
        Label: {
          text: {
            textColor: COLORS.BG_BLACK,
            fontStyle: 'bold',
          },
        },
        SelectedDot: { alpha: this._isSelected ? 1 : 0 },
      })
    } else if (this._isSelected) {
      this.patch({
        color: COLORS.NETFLIX_RED,
        Label: {
          text: {
            textColor: COLORS.TEXT_WHITE,
            fontStyle: 'bold',
          },
        },
        SelectedDot: { alpha: 0 },
      })
    } else {
      this.patch({
        color: COLORS.BG_PANEL,
        Label: {
          text: {
            textColor: COLORS.TEXT_GRAY,
            fontStyle: 'normal',
          },
        },
        SelectedDot: { alpha: 0 },
      })
    }
  }

  _focus() {
    this._updateState()
  }

  _unfocus() {
    this._updateState()
  }

  _handleEnter() {
    if (this._item) {
      this.fireAncestors('$onDaySelected', this._item.date)
    }
    return true
  }
}

// ==========================================
// 2. Tarjeta de Programa Individual (EpgEvent)
// ==========================================
class EpgEvent extends Lightning.Component {
  static _template() {
    return {
      w: EVENT_W,
      h: EVENT_H,
      CardBody: {
        w: EVENT_W,
        h: EVENT_H,
        rect: true,
        color: COLORS.BG_DARK,
        shader: { type: Lightning.shaders.RoundedRectangle, radius: BORDER_RADIUS.MEDIUM },
        clipping: true,

        VideoWrapper: {
          x: 0,
          y: 0,
          w: EVENT_W,
          h: 189,
          type: VideoCard,
        },

        TimeBadge: {
          x: 10,
          y: 10,
          h: 28,
          w: 92,
          rect: true,
          color: 0xd90a0a0c,
          shader: { type: Lightning.shaders.RoundedRectangle, radius: BORDER_RADIUS.SMALL },
          zIndex: 2,
          Label: {
            x: 10,
            mountY: 0.5,
            y: 15,
            text: {
              text: '',
              fontSize: 16,
              fontStyle: 'bold',
              fontFace: TYPOGRAPHY.FONT_FAMILY,
              textColor: COLORS.TEXT_WHITE,
            },
          },
        },

        MetaArea: {
          x: 0,
          y: 189,
          w: EVENT_W,
          h: 65,
          rect: true,
          color: COLORS.BG_CARD,
          Title: {
            x: 12,
            y: 9,
            w: EVENT_W - 24,
            text: {
              text: '',
              fontSize: 18,
              fontFace: TYPOGRAPHY.FONT_FAMILY,
              textColor: COLORS.TEXT_LIGHT,
              maxLines: 2,
              textOverflow: 'ellipsis',
              wordWrapWidth: EVENT_W - 24,
              lineHeight: 23,
            },
          },
        },
      },

      FocusRing: {
        alpha: 0,
        x: -3,
        y: -3,
        w: EVENT_W + 6,
        h: EVENT_H + 6,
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

  set item(data) {
    this._item = data
    const { ev } = data

    const start = formatTimeOnly(ev.EffectiveStartTime || ev.ScheduledStartTime)
    let timeText = start
    if (ev.IsPast && !ev.Live) {
      const endStr = ev.ActualEndTime || ev.EndedAt
      if (endStr) {
        timeText = `${start} - ${formatTimeOnly(endStr)}`
      }
    } else if (ev.Live) {
      timeText = `● ${start}`
    }

    const badgeW = Math.max(timeText.length * 10 + 20, 74)
    this.tag('CardBody.TimeBadge').patch({
      w: badgeW,
      color: ev.Live ? COLORS.NETFLIX_RED : 0xd90a0a0c,
      Label: {
        text: {
          text: timeText,
          textColor: COLORS.TEXT_WHITE,
        },
      },
    })

    const rawImageUrl = ev.ThumbnailUrl || ev.channel.ChannelImgUrl || ''
    this.tag('CardBody.VideoWrapper').item = {
      imageUrl: rawImageUrl,
      cacheKey: ev.Live ? ev.channel.LastActivityAt : '',
      altText: ev.Title,
      fallbackText: ev.channel.ChannelName,
      isLive: Boolean(ev.Live),
      isPremiere: Boolean(ev.IsPremiere || ev.WasPremiere),
      isPast: Boolean(ev.IsPast && !ev.Live),
      isUpcoming: Boolean(!ev.IsPast && !ev.Live),
    }

    this.tag('CardBody.MetaArea.Title').text.text = ev.Title || 'Transmisión programada'
  }

  _focus() {
    this.patch({
      zIndex: 10,
      smooth: { scale: 1.03 },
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
      smooth: { scale: 1.0 },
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
    if (this._item && this._item.navigateYouTube && this._item.ev) {
      this._item.navigateYouTube(`https://www.youtube.com/watch?v=${this._item.ev.VideoId}`)
    }
    return true
  }
}

// ==========================================
// 3. Fila de Canal Completa (EpgRow)
// ==========================================
class EpgRow extends Lightning.Component {
  static _template() {
    return {
      w: 1920,
      h: EVENT_H,
      Sidebar: {
        x: SPACING.SAFE_X,
        y: 0,
        w: 224,
        h: EVENT_H,
        Card: {
          w: 224,
          h: EVENT_H,
          rect: true,
          color: COLORS.BG_DARK,
          shader: { type: Lightning.shaders.RoundedRectangle, radius: BORDER_RADIUS.MEDIUM },

          Logo: {
            x: 80,
            y: 22,
            w: 64,
            h: 64,
            alpha: 0,
            shader: { type: Lightning.shaders.RoundedRectangle, radius: 32 },
          },

          LiveDot: {
            alpha: 0,
            x: 132,
            y: 72,
            w: 14,
            h: 14,
            rect: true,
            color: COLORS.NETFLIX_RED,
            shader: { type: Lightning.shaders.RoundedRectangle, radius: 7 },
          },

          Name: {
            x: 14,
            y: 100,
            w: 196,
            text: {
              text: '',
              fontSize: 20,
              fontStyle: 'bold',
              fontFace: TYPOGRAPHY.FONT_FAMILY,
              textColor: COLORS.TEXT_WHITE,
              wordWrapWidth: 196,
              maxLines: 2,
              textAlign: 'center',
              lineHeight: 26,
              textOverflow: 'ellipsis',
            },
          },

          InfoPill: {
            x: 24,
            y: 192,
            w: 176,
            h: 40,
            rect: true,
            color: COLORS.BG_PANEL,
            shader: { type: Lightning.shaders.RoundedRectangle, radius: BORDER_RADIUS.PILL },
            Label: {
              mount: 0.5,
              x: 88,
              y: 21,
              text: {
                text: 'Info canal',
                fontSize: 16,
                fontStyle: 'bold',
                fontFace: TYPOGRAPHY.FONT_FAMILY,
                textColor: COLORS.TEXT_GRAY,
              },
            },
          },
        },

        SidebarFocusRing: {
          alpha: 0,
          x: -3,
          y: -3,
          w: 230,
          h: EVENT_H + 6,
          rect: true,
          color: COLORS.TRANSPARENT,
          shader: {
            type: Lightning.shaders.RoundedRectangle,
            radius: BORDER_RADIUS.LARGE,
            stroke: 4,
            strokeColor: COLORS.FOCUS_WHITE,
          },
        },
      },

      TrackBounds: {
        x: 308,
        y: -8,
        w: 1920 - 308 - SPACING.SAFE_X,
        h: EVENT_H + 16,
        clipping: true,
        Slider: { x: 8, y: 8, Items: {} },
      },
    }
  }

  _construct() {
    this._index = 1 // 0 = Sidebar del canal, 1..N = Eventos
    this._poolSize = 12
    this._eventsPool = null
  }

  _init() {
    this.tag('Sidebar.Card.Logo').on('txLoaded', () => {
      this.tag('Sidebar.Card.Logo').alpha = 1
    })
    this.tag('Sidebar.Card.Logo').on('txError', () => {
      this.tag('Sidebar.Card.Logo').alpha = 0
    })
  }

  _createPool() {
    if (!this._eventsPool) {
      const items = []
      for (let i = 0; i < this._poolSize; i++) {
        items.push({ type: EpgEvent, alpha: 0, x: -9999 })
      }
      this.tag('TrackBounds.Slider.Items').children = items
      this._eventsPool = this.tag('TrackBounds.Slider.Items').children
    }
  }

  set item(data) {
    const isSameChannel =
      this._item && this._item.row.channel.ChannelName === data.row.channel.ChannelName
    this._item = data
    const { row, toggleInfo } = data

    const logoSrc = row.channel.ChannelImgUrl
      ? getOptimizedImageUrl(row.channel.ChannelImgUrl, 128)
      : ''
    if (logoSrc) {
      if (this._lastLogoSrc !== logoSrc) {
        this._lastLogoSrc = logoSrc
        this.tag('Sidebar.Card.Logo').alpha = 0.001
        this.tag('Sidebar.Card.Logo').src = logoSrc
      }
    } else {
      this._lastLogoSrc = ''
      this.tag('Sidebar.Card.Logo').alpha = 0
    }

    const hasLive = Boolean(row.events && row.events.some((e) => e.Live))
    this.tag('Sidebar.Card.LiveDot').alpha = hasLive ? 1 : 0
    this.tag('Sidebar.Card.Name').text.text = row.channel.ChannelName || ''
    this._toggleInfo = () => {
      if (toggleInfo) toggleInfo(row.channel)
    }

    this._eventsData = row.events || []
    this._createPool()

    const liveIndex = this._eventsData.findIndex((e) => e.Live)
    const defaultIndex = liveIndex !== -1 ? liveIndex + 1 : 1

    if (isSameChannel) {
      if (this._index > this._eventsData.length) {
        this._index = Math.max(1, this._eventsData.length)
      }
    } else {
      this._index = defaultIndex
    }

    this._eventsPool.forEach((ev) => {
      ev._currentDataIdx = -1
      ev.alpha = 0
      ev.x = -9999
    })

    this._updateSidebarFocusVisual()
    this._updateScroll(true)
  }

  _updateSidebarFocusVisual() {
    const sidebarActive = this.hasFocus() && this._index === 0
    this.tag('Sidebar.SidebarFocusRing').alpha = sidebarActive ? 1 : 0
    this.tag('Sidebar.Card.InfoPill').color = sidebarActive ? COLORS.FOCUS_WHITE : COLORS.BG_PANEL
    this.tag('Sidebar.Card.InfoPill.Label').text.textColor = sidebarActive
      ? COLORS.BG_BLACK
      : COLORS.TEXT_GRAY
  }

  _focus() {
    this._updateSidebarFocusVisual()
  }

  _unfocus() {
    this._updateSidebarFocusVisual()
  }

  _handleLeft() {
    if (this._index > 0) {
      this._index--
      this._updateSidebarFocusVisual()
      this._updateScroll(false)
      this._refocus()
      return true
    }
    return false
  }

  _handleRight() {
    if (this._eventsData && this._index < this._eventsData.length) {
      this._index++
      this._updateSidebarFocusVisual()
      this._updateScroll(false)
      this._refocus()
      return true
    }
    return false
  }

  _updateScroll(instant = false) {
    if (!this._eventsData || this._eventsData.length === 0) return

    const evIndex = Math.max(0, this._index - 1)
    const trackW = 1920 - 308 - SPACING.SAFE_X // 1548px
    const totalW = this._eventsData.length * EVENT_STEP - 20

    let targetX = 8
    if (this._index > 0 && totalW > trackW) {
      const rawX = -(evIndex * EVENT_STEP) + 8
      const minX = trackW - totalW - 8
      targetX = Math.max(minX, Math.min(8, rawX))
    }

    if (instant) {
      this.tag('TrackBounds.Slider').x = targetX
    } else {
      this.tag('TrackBounds.Slider').patch({
        smooth: { x: [targetX, { duration: 0.16 }] },
      })
    }

    // IMPORTANTE: Calculamos el rango visible [startIdx, endIdx] en base a targetX real del Slider
    // (y no solo evIndex - 1), para que cuando el foco arranque en un vivo a la derecha o al final
    // de la fila TODAS las tarjetas visibles a su izquierda se rendericen desde el primer cuadro.
    const leftVisibleCoord = Math.max(0, -targetX)
    const rightVisibleCoord = leftVisibleCoord + trackW
    const startIdx = Math.max(0, Math.floor(leftVisibleCoord / EVENT_STEP) - 1)
    const endIdx = Math.min(
      this._eventsData.length - 1,
      Math.ceil(rightVisibleCoord / EVENT_STEP) + 1,
    )

    this._eventsPool.forEach((ev) => {
      if (
        ev._currentDataIdx !== -1 &&
        (ev._currentDataIdx < startIdx || ev._currentDataIdx > endIdx)
      ) {
        ev.alpha = 0
        ev._currentDataIdx = -1
        ev.x = -9999
      }
    })

    for (let i = startIdx; i <= endIdx; i++) {
      const data = this._eventsData[i]
      const poolIndex = i % this._poolSize
      const evComponent = this._eventsPool[poolIndex]

      if (evComponent._currentDataIdx !== i) {
        evComponent.patch({
          x: i * EVENT_STEP,
          alpha: 1,
          item: {
            ev: data,
            navigateYouTube: this._item.navigateYouTube,
          },
        })
        evComponent._currentDataIdx = i
      }
    }
  }

  _getFocused() {
    if (this._index === 0) return this
    if (!this._eventsData || this._eventsData.length === 0) return this
    const evIndex = this._index - 1
    const poolIndex = evIndex % this._poolSize
    return this._eventsPool[poolIndex]
  }

  _handleEnter() {
    if (this._index === 0 && this._toggleInfo) {
      this._toggleInfo()
      return true
    }
    return false
  }
}

// ==========================================
// 4. Guía Principal de Transmisiones (ScheduleGrid)
// ==========================================
export default class ScheduleGrid extends Lightning.Component {
  static _template() {
    return {
      w: 1920,
      h: 936,
      alpha: 1,

      DaysRailBounds: {
        x: SPACING.SAFE_X,
        y: 14,
        w: 1920 - SPACING.SAFE_X * 2,
        h: 62,
        clipping: true,
        Slider: { x: 0, y: 6, Items: {} },
      },

      StateMsg: {
        alpha: 0,
        mount: 0.5,
        x: 960,
        y: 460,
        text: {
          text: 'No hay transmisiones programadas para este día.',
          fontSize: 30,
          fontFace: TYPOGRAPHY.FONT_FAMILY,
          textColor: COLORS.TEXT_GRAY,
        },
      },

      EpgContainerBounds: {
        x: 0,
        y: 88,
        w: 1920,
        h: 840,
        clipping: true,
        Slider: { x: 0, y: 4, Items: {} },
      },
    }
  }

  _construct() {
    this._focusY = 0 // 0 = Selector de días, 1..N = Filas de canales
    this._dayIndex = 7
    this._rowsComponents = null
    this._rowsData = []
    this._validationSeq = 0
    this._isValidatingDay = false

    this._today = new Date()
    this._today.setHours(0, 0, 0, 0)
    this._selectedDate = new Date(this._today)
    this._days = []

    for (let i = -7; i <= 7; i++) {
      const d = new Date(this._today)
      d.setDate(this._today.getDate() + i)
      d.setHours(0, 0, 0, 0)
      this._days.push(d)

      if (d.getTime() === this._today.getTime()) {
        this._dayIndex = i + 7
      }
    }
  }

  _init() {
    const daysItems = this._days.map((d, i) => {
      let label = d.toLocaleDateString('es-AR', {
        weekday: 'short',
        day: 'numeric',
        month: 'numeric',
      })
      if (d.getTime() === this._today.getTime()) {
        label = 'Hoy'
      }
      return {
        type: DayButton,
        x: i * DAY_BTN_STEP,
        item: { date: d, label },
      }
    })

    this.tag('DaysRailBounds.Slider.Items').children = daysItems
    this._dayButtons = this.tag('DaysRailBounds.Slider.Items').children
    this._centerDaySlider(true)
  }

  _centerDaySlider(instant = false) {
    const railW = 1920 - SPACING.SAFE_X * 2
    const totalW = this._days.length * DAY_BTN_STEP - 14
    const centerOffset = Math.round((railW - DAY_BTN_W) / 2)
    const rawX = -(this._dayIndex * DAY_BTN_STEP) + centerOffset
    const minX = railW - totalW
    const targetX = Math.max(minX, Math.min(0, rawX))

    if (instant) {
      this.tag('DaysRailBounds.Slider').x = targetX
    } else {
      this.tag('DaysRailBounds.Slider').patch({
        smooth: { x: [targetX, { duration: 0.16 }] },
      })
    }
  }

  _channelHasEventsOnDate(channel, dateObj) {
    const buckets = [channel.Actives, channel.Upcoming, channel.Past]
    for (let b = 0; b < buckets.length; b++) {
      const bucket = buckets[b]
      if (!bucket) continue
      const vals = Object.values(bucket)
      for (let i = 0; i < vals.length; i++) {
        const v = vals[i]
        if (!v || !v.VideoId) continue
        const ds = v.EffectiveStartTime || v.ActualStartTime || v.ScheduledStartTime || v.AddedAt
        if (!ds) continue
        const parsed = new Date(ds)
        if (!isNaN(parsed.getTime()) && isSameLocalDay(parsed, dateObj)) {
          return true
        }
      }
    }
    return false
  }

  _pickBestDayForChannels(channels) {
    if (!channels || channels.length === 0) return null

    const hasOnDay = (dateObj) => channels.some((ch) => this._channelHasEventsOnDate(ch, dateObj))

    // 1. Priorizar Hoy si tiene eventos
    if (hasOnDay(this._today)) {
      return { date: new Date(this._today), dayIdx: 7 }
    }

    // 2. Buscar el día pasado más reciente con transmisiones (ayer -> hace 7 días)
    for (let idx = 6; idx >= 0; idx--) {
      if (hasOnDay(this._days[idx])) {
        return { date: new Date(this._days[idx]), dayIdx: idx }
      }
    }

    // 3. Si no hay pasadas, buscar la próxima fecha futura más cercana
    for (let idx = 8; idx < this._days.length; idx++) {
      if (hasOnDay(this._days[idx])) {
        return { date: new Date(this._days[idx]), dayIdx: idx }
      }
    }

    return { date: new Date(this._today), dayIdx: 7 }
  }

  set config(data) {
    this._channels = data.channels || []
    this._navigateYouTube = data.navigateYouTube
    this._toggleInfo = data.toggleInfo
    this._abrirCanal = data.abrirCanal
    this._abrirCanalOnStreams = data.abrirCanalOnStreams
    this._abrirCanalOnDemand = data.abrirCanalOnDemand

    if (data.autoFocusBestDay) {
      const best = this._pickBestDayForChannels(this._channels)
      if (best) {
        this._selectedDate = best.date
        this._dayIndex = best.dayIdx
        this._centerDaySlider(true)
      }
      this._pendingAutoFocusRow = true
    }

    this._prepareAndBuildSelectedDay()
  }

  async _prepareAndBuildSelectedDay() {
    const seq = ++this._validationSeq
    const targetDate = this._selectedDate

    if (this._dayButtons) {
      this._dayButtons.forEach((btn, idx) => {
        btn.isSelected = this._days[idx].getTime() === targetDate.getTime()
      })
    }

    if (!isDatePrevalidated(targetDate) && this._channels && this._channels.length > 0) {
      this._isValidatingDay = true
      this.tag('EpgContainerBounds').alpha = 0
      this.tag('StateMsg').patch({
        alpha: 1,
        text: { text: 'Verificando transmisiones disponibles...' },
      })

      const { channels: cleaned, removedCount } = await ensureDateChannelsValidated(
        this._channels,
        targetDate,
      )
      if (seq !== this._validationSeq) return

      this._isValidatingDay = false
      this._channels = cleaned
      if (removedCount > 0) {
        this.fireAncestors('$onChannelsSanitized')
      }
    }

    if (seq !== this._validationSeq) return
    this._isValidatingDay = false
    this._buildGrid()
  }

  _buildGrid() {
    const rowsData = []
    const selectedDate = this._selectedDate

    this._channels.forEach((channel) => {
      const events = []
      const seenIds = new Set()

      const tryPush = (v, isLive, isPast) => {
        if (!v || !v.VideoId || seenIds.has(v.VideoId)) return
        const effectiveStart =
          v.EffectiveStartTime || v.ActualStartTime || v.ScheduledStartTime || v.AddedAt
        if (!effectiveStart) return

        const vDate = new Date(effectiveStart)
        if (isNaN(vDate.getTime()) || !isSameLocalDay(vDate, selectedDate)) return

        seenIds.add(v.VideoId)
        events.push({
          ...v,
          EffectiveStartTime: effectiveStart,
          ScheduledStartTime: effectiveStart,
          Live: isLive,
          IsPast: isPast,
          channel,
        })
      }

      if (channel.Actives) {
        Object.values(channel.Actives).forEach((v) => tryPush(v, true, false))
      }
      if (channel.Upcoming) {
        Object.values(channel.Upcoming).forEach((v) => tryPush(v, Boolean(v.Live), false))
      }
      if (channel.Past) {
        Object.values(channel.Past).forEach((v) => tryPush(v, false, true))
      }

      if (events.length > 0) {
        events.sort((a, b) => {
          const ta = new Date(a.EffectiveStartTime).getTime() || 0
          const tb = new Date(b.EffectiveStartTime).getTime() || 0
          return ta - tb
        })
        rowsData.push({ channel, events })
      }
    })

    rowsData.sort((a, b) => a.channel.ChannelName.localeCompare(b.channel.ChannelName))
    this._rowsData = rowsData

    if (rowsData.length === 0) {
      this.tag('EpgContainerBounds').alpha = 0
      this.tag('StateMsg').patch({
        alpha: 1,
        text: { text: 'No hay transmisiones programadas para este día.' },
      })
    } else {
      this.tag('StateMsg').alpha = 0
      this.tag('EpgContainerBounds').alpha = 1
    }

    if (!this._rowsComponents) {
      this._poolSize = 8
      const rowItems = []
      for (let i = 0; i < this._poolSize; i++) {
        rowItems.push({ type: EpgRow, alpha: 0, y: -9999 })
      }
      this.tag('EpgContainerBounds.Slider.Items').children = rowItems
      this._rowsComponents = this.tag('EpgContainerBounds.Slider.Items').children
    }

    this._rowsComponents.forEach((row) => {
      row._currentDataIdx = -1
      row.alpha = 0
      row.y = -9999
    })

    if (this._pendingAutoFocusRow) {
      this._pendingAutoFocusRow = false
      this._focusY = this._rowsData.length > 0 ? 1 : 0
    } else if (this._focusY > this._rowsData.length) {
      this._focusY = this._rowsData.length
    }

    this._updateScrollVertical(true)
    if (this.hasFocus()) {
      this._refocus()
    }
  }

  $onDaySelected(date) {
    this._selectedDate = date
    this._focusY = 0
    this._prepareAndBuildSelectedDay()
  }

  _handleUp() {
    if (this._focusY > 0) {
      this._focusY--
      this._updateScrollVertical(false)
      this._refocus()
      return true
    }
    return false
  }

  _handleDown() {
    if (this._isValidatingDay) return true
    if (this._rowsData && this._focusY < this._rowsData.length) {
      this._focusY++
      this._updateScrollVertical(false)
      this._refocus()
      return true
    }
    return true
  }

  _handleLeft() {
    if (this._focusY === 0 && this._dayIndex > 0) {
      this._dayIndex--
      this._centerDaySlider(false)
      this._refocus()
      return true
    }
    return false
  }

  _handleRight() {
    if (this._focusY === 0 && this._dayButtons && this._dayIndex < this._dayButtons.length - 1) {
      this._dayIndex++
      this._centerDaySlider(false)
      this._refocus()
      return true
    }
    return false
  }

  _updateScrollVertical(instant = false) {
    const rowIndex = Math.max(0, this._focusY - 1)
    const viewportH = 840
    const totalH = this._rowsData.length * ROW_STRIDE - 22

    let targetY = 4
    if (this._focusY > 0 && totalH > viewportH) {
      const rawY = -(rowIndex * ROW_STRIDE) + 4
      const minY = viewportH - totalH - 12
      targetY = Math.max(minY, Math.min(4, rawY))
    }

    if (instant) {
      this.tag('EpgContainerBounds.Slider').y = targetY
    } else {
      this.tag('EpgContainerBounds.Slider').patch({
        smooth: { y: [targetY, { duration: 0.16 }] },
      })
    }

    if (!this._rowsData || this._rowsData.length === 0) return

    // Rango vertical visible calculado en base a targetY real del Slider
    const topVisibleCoord = Math.max(0, -targetY)
    const bottomVisibleCoord = topVisibleCoord + viewportH
    const startIdx = Math.max(0, Math.floor(topVisibleCoord / ROW_STRIDE) - 1)
    const endIdx = Math.min(
      this._rowsData.length - 1,
      Math.ceil(bottomVisibleCoord / ROW_STRIDE) + 1,
    )

    this._rowsComponents.forEach((row) => {
      if (
        row._currentDataIdx !== -1 &&
        (row._currentDataIdx < startIdx || row._currentDataIdx > endIdx)
      ) {
        row.alpha = 0
        row._currentDataIdx = -1
        row.y = -9999
      }
    })

    for (let i = startIdx; i <= endIdx; i++) {
      const data = this._rowsData[i]
      const poolIndex = i % this._poolSize
      const row = this._rowsComponents[poolIndex]

      if (row._currentDataIdx !== i) {
        row.patch({
          y: i * ROW_STRIDE,
          alpha: 1,
          item: {
            row: data,
            navigateYouTube: this._navigateYouTube,
            toggleInfo: this._toggleInfo,
          },
        })
        row._currentDataIdx = i
      }
    }
  }

  _getFocused() {
    if (this._focusY === 0 || this._isValidatingDay) {
      return (this._dayButtons && this._dayButtons[this._dayIndex]) || this
    }
    if (this._rowsData && this._rowsData.length > 0) {
      const dataIdx = this._focusY - 1
      const poolIndex = dataIdx % this._poolSize
      return this._rowsComponents[poolIndex]
    }
    return this
  }
}
