import { Lightning, Utils } from '@lightningjs/sdk'
import {
  getChannels,
  prevalidateAllScheduleChannels,
  purgeDeletedFromChannels,
} from './services/channelService.js'
import { stopVideoPreview } from './services/previewPlayer.js'
import { getProvinces } from './services/provinceService.js'
import { COLORS, TYPOGRAPHY } from './constants/colors.js'
import AppHeader from './components/AppHeader.js'
import AppFooter from './components/AppFooter.js'
import HeroBanner from './components/HeroBanner.js'
import StatusDisplay from './components/StatusDisplay.js'
import InfoModal from './components/InfoModal.js'
import TVPlayer from './components/TVPlayer.js'
import ScheduleGrid from './components/ScheduleGrid.js'
import ChannelCategoryRow from './components/ChannelCategoryRow.js'
import SearchModal from './components/SearchModal.js'
import SelectModal from './components/SelectModal.js'
import StreamPickerModal from './components/StreamPickerModal.js'

export default class App extends Lightning.Component {
  static getFonts() {
    return [{ family: 'Regular', url: Utils.asset('fonts/Roboto-Regular.ttf') }]
  }

  static _template() {
    return {
      w: 1920,
      h: 1080,
      Background: {
        w: 1920,
        h: 1080,
        Base: {
          w: 1920,
          h: 1080,
          rect: true,
          color: COLORS.BG_CANVAS,
        },
        Atmosphere: {
          w: 1920,
          h: 1080,
          alpha: 0.22,
          src: Utils.asset('images/background.png'),
        },
      },

      Main: {
        Header: { type: AppHeader, x: 0, y: 0, zIndex: 20 },

        Content: {
          x: 0,
          y: 96,
          w: 1920,
          h: 936,

          Status: { type: StatusDisplay },

          Grid: {
            type: ScheduleGrid,
            alpha: 0,
            visible: false,
          },

          CardsSection: {
            alpha: 0,
            visible: false,
            Hero: {
              type: HeroBanner,
              x: 0,
              y: 0,
            },
            RailsViewport: {
              x: 0,
              y: 350,
              w: 1920,
              h: 586,
              clipping: true,
              RailsSlider: {
                x: 0,
                y: 0,
                CardsLive: {
                  type: ChannelCategoryRow,
                  alpha: 0,
                  visible: false,
                  y: 8,
                },
                CardsDemand: {
                  type: ChannelCategoryRow,
                  alpha: 0,
                  visible: false,
                  y: 320,
                },
              },
            },
          },
        },

        Footer: {
          type: AppFooter,
          x: 0,
          y: 1032,
          zIndex: 15,
        },

        RefreshToast: {
          mountX: 1,
          x: 1856,
          y: 112,
          w: 360,
          h: 48,
          alpha: 0,
          zIndex: 25,
          rect: true,
          color: 0xf0141418,
          Accent: {
            x: 0,
            y: 0,
            w: 5,
            h: 48,
            rect: true,
            color: COLORS.NETFLIX_RED,
          },
          Label: {
            mountY: 0.5,
            x: 20,
            y: 25,
            text: {
              text: '',
              fontSize: 18,
              fontStyle: 'bold',
              fontFace: TYPOGRAPHY.FONT_FAMILY,
              textColor: COLORS.TEXT_WHITE,
            },
          },
        },
      },

      Overlays: {
        Player: {
          type: TVPlayer,
          alpha: 0,
          visible: false,
          zIndex: 40,
        },
        Info: {
          type: InfoModal,
          alpha: 0,
          visible: false,
          zIndex: 30,
        },
        Search: {
          type: SearchModal,
          alpha: 0,
          visible: false,
          zIndex: 35,
        },
        Select: {
          type: SelectModal,
          alpha: 0,
          visible: false,
          zIndex: 36,
        },
        StreamPicker: {
          type: StreamPickerModal,
          alpha: 0,
          visible: false,
          zIndex: 37,
        },
      },
    }
  }

  _init() {
    this._channels = []
    this._allChannels = []
    this._provincesList = []
    this._citiesList = []
    this._cityProvinceMap = {}

    this._isLoadingChannels = true
    this._isSilentRefreshing = false
    this._lastFetchedAt = 0
    this._pendingAutoRefresh = false
    this._toastTimer = null
    this._searchText = ''
    this._selectedProvince = ''
    this._selectedCity = ''
    this._viewMode = 'cards' // 'cards' | 'grid'
    this._cameFromChannelJump = false
    this._savedSearchBeforeJump = ''
    this._pendingGridAutoDay = false

    this._focusedSection = 'header' // 'header' | 'content' | 'modal' | 'player' | 'search' | 'select'
    this._contentRowIndex = 0 // 0 = En Vivo Ahora, 1 = Canales On Demand
    this._lastBackTs = 0

    // Puente universal para botón Atrás físico de Smart TVs (con protección contra doble disparo)
    window.addEventListener('appGoBack', () => {
      const now = Date.now()
      if (now - this._lastBackTs < 120) return
      this._lastBackTs = now

      let node = this._getFocused()
      while (node) {
        if (typeof node._handleBack === 'function' && node._handleBack()) {
          break
        }
        node = node.parent
      }
    })

    this.tag('Overlays.Info').onClose = () => {
      this._focusedSection = this._previousFocus || 'header'
      this.tag('Overlays.Info').alpha = 0
      this.tag('Overlays.Info').visible = false
      this._refocus()
      this._checkPendingRefreshOnHome()
    }

    this.tag('Overlays.Player').onClose = () => {
      this._focusedSection = 'content'
      this.tag('Overlays.Player').alpha = 0
      this.tag('Overlays.Player').visible = false
      this.tag('Main').alpha = 1
      this.tag('Background').alpha = 1
      this._refocus()
      this._checkPendingRefreshOnHome()
    }

    // Auto-actualización cada 5 minutos estando en Home (y al despertar el TV de standby)
    const AUTO_REFRESH_MS = 5 * 60 * 1000
    this._autoRefreshInterval = setInterval(() => {
      if (this._isOnHomeScreen()) {
        this._silentRefreshChannels()
      } else {
        this._pendingAutoRefresh = true
      }
    }, AUTO_REFRESH_MS)

    this._onVisibilityWake = () => {
      if (document.visibilityState && document.visibilityState !== 'visible') return
      if (this._lastFetchedAt > 0 && Date.now() - this._lastFetchedAt >= AUTO_REFRESH_MS) {
        if (this._isOnHomeScreen()) {
          this._silentRefreshChannels()
        } else {
          this._pendingAutoRefresh = true
        }
      }
    }
    document.addEventListener('visibilitychange', this._onVisibilityWake)
    window.addEventListener('focus', this._onVisibilityWake)

    this._fetchChannels(false)
    this._fetchProvinces()
  }

  _detach() {
    if (this._autoRefreshInterval) {
      clearInterval(this._autoRefreshInterval)
      this._autoRefreshInterval = null
    }
    if (this._toastTimer) {
      clearTimeout(this._toastTimer)
      this._toastTimer = null
    }
    if (this._onVisibilityWake) {
      document.removeEventListener('visibilitychange', this._onVisibilityWake)
      window.removeEventListener('focus', this._onVisibilityWake)
    }
  }

  _isOnHomeScreen() {
    return (
      (this._focusedSection === 'content' || this._focusedSection === 'header') &&
      !this._isLoadingChannels &&
      !this._isSilentRefreshing
    )
  }

  _checkPendingRefreshOnHome() {
    const AUTO_REFRESH_MS = 5 * 60 * 1000
    const isStale = this._lastFetchedAt > 0 && Date.now() - this._lastFetchedAt >= AUTO_REFRESH_MS
    if ((this._pendingAutoRefresh || isStale) && this._isOnHomeScreen()) {
      this._pendingAutoRefresh = false
      this._silentRefreshChannels()
    }
  }

  _showRefreshToast(message, persistent = false, accentColor = COLORS.NETFLIX_RED) {
    if (this._toastTimer) {
      clearTimeout(this._toastTimer)
      this._toastTimer = null
    }

    const boxW = Math.max(260, Math.round(message.length * 10.2) + 44)
    this.tag('Main.RefreshToast').patch({
      w: boxW,
      alpha: 1,
      Accent: { color: accentColor },
      Label: { text: { text: message } },
    })

    if (!persistent) {
      this._toastTimer = setTimeout(() => {
        this.tag('Main.RefreshToast').alpha = 0
        this._toastTimer = null
      }, 3500)
    }
  }

  /**
   * Actualiza los canales en segundo plano sin ocultar la pantalla ni perder el foco del control remoto
   */
  async _silentRefreshChannels() {
    if (this._isLoadingChannels || this._isSilentRefreshing) return
    this._isSilentRefreshing = true
    this._pendingAutoRefresh = false
    this._showRefreshToast('↻ Actualizando programación...', true, COLORS.ACCENT_BLUE)
    this._updateHeaderAndFooterOnly()

    try {
      const freshChannels = await getChannels({ forceRefresh: true })
      this._allChannels = freshChannels
      this._lastFetchedAt = Date.now()
      this._filterChannelsArray()

      if (this._focusedSection !== 'player') {
        this._updateUI()
        this._refocus()
      }
      this._showRefreshToast('✓ Programación actualizada', false, COLORS.NETFLIX_RED)
    } catch (err) {
      console.error('Error en auto-actualización:', err)
      this._showRefreshToast('⚠ Actualice la data desde "Actualizar"', true, COLORS.NETFLIX_RED)
    } finally {
      this._isSilentRefreshing = false
      this._updateHeaderAndFooterOnly()
    }
  }

  async _fetchChannels(forceRefresh = false) {
    try {
      this._isLoadingChannels = true
      this._pendingAutoRefresh = false
      this.tag('Main.RefreshToast').alpha = 0
      this._updateUI()

      const freshChannels = await getChannels({ forceRefresh })
      this._allChannels = freshChannels
      this._lastFetchedAt = Date.now()
      this._filterChannelsArray()

      if (this._channels.length > 0 && this._focusedSection === 'header' && !forceRefresh) {
        this._focusedSection = 'content'
      }

      prevalidateAllScheduleChannels(this._allChannels, (cleanedAll) => {
        this._allChannels = cleanedAll
        this._filterChannelsArray()
        if (
          this._viewMode === 'grid' &&
          !this._isLoadingChannels &&
          this._focusedSection !== 'player'
        ) {
          this._updateUI()
        }
      })
    } catch (err) {
      console.error('Error en App al cargar canales:', err)
    } finally {
      this._isLoadingChannels = false
      this._updateUI()
      this._refocus()
    }
  }

  async _fetchProvinces() {
    try {
      const data = await getProvinces()
      this._provincesList = data.provinces
      this._cityProvinceMap = data.cityProvinceMap
      this._citiesList = Object.keys(this._cityProvinceMap).sort()
      this._updateUI()
    } catch (err) {
      console.error('Error cargando provincias:', err)
    }
  }

  _filterChannelsArray() {
    let filtered = this._allChannels

    if (this._searchText.trim() !== '') {
      const q = this._searchText.toLowerCase()
      if (this._cameFromChannelJump) {
        // Al saltar desde un canal específico, filtramos exactamente ese canal
        const exact = filtered.filter((c) => c.ChannelName.toLowerCase() === q)
        filtered =
          exact.length > 0
            ? exact
            : filtered.filter((c) => c.ChannelName.toLowerCase().indexOf(q) !== -1)
      } else {
        filtered = filtered.filter((c) => c.ChannelName.toLowerCase().indexOf(q) !== -1)
      }
    }

    if (this._selectedProvince !== '') {
      this._citiesList = Object.keys(this._cityProvinceMap)
        .filter((c) => this._cityProvinceMap[c] === this._selectedProvince)
        .sort()

      if (this._citiesList.indexOf(this._selectedCity) === -1) {
        this._selectedCity = ''
      }

      filtered = filtered.filter((c) => {
        if (!c.ChannelCity) return false
        return this._cityProvinceMap[c.ChannelCity] === this._selectedProvince
      })
    } else {
      this._citiesList = Object.keys(this._cityProvinceMap).sort()
    }

    if (this._selectedCity !== '') {
      filtered = filtered.filter((c) => c.ChannelCity === this._selectedCity)
    }

    this._channels = filtered
  }

  _applyFilters() {
    this._filterChannelsArray()
    this._contentRowIndex = 0
    this._updateUI()
  }

  $onChannelsSanitized() {
    this._allChannels = purgeDeletedFromChannels(this._allChannels)
    this._filterChannelsArray()
  }

  $onChannelFocused(channel) {
    if (!channel) return
    const provinceName = channel.ChannelCity ? this._cityProvinceMap[channel.ChannelCity] || '' : ''
    const allowVideoPreview =
      this._viewMode === 'cards' && this._focusedSection === 'content' && !this._isLoadingChannels
    this.tag('Main.Content.CardsSection.Hero').featured = {
      channel,
      provinceName,
      allowVideoPreview,
    }
  }

  _openInfoModal(channelOrNull = null) {
    stopVideoPreview()
    this._previousFocus = this._focusedSection
    this._focusedSection = 'modal'

    let channelObj = null
    if (channelOrNull && typeof channelOrNull === 'object') {
      channelObj = channelOrNull
    } else if (typeof channelOrNull === 'string') {
      channelObj = this._allChannels.find((c) => c.ChannelName === channelOrNull) || null
    }

    const provinceName =
      channelObj && channelObj.ChannelCity
        ? this._cityProvinceMap[channelObj.ChannelCity] || ''
        : ''

    this.tag('Overlays.Info').visible = true
    this.tag('Overlays.Info').alpha = 1
    this.tag('Overlays.Info').modalData = channelObj
      ? {
          channel: channelObj,
          provinceName,
          onPlayChannel: (ch) => this._playChannel(ch),
        }
      : null
    this._refocus()
  }

  _syncRailsScroll() {
    const liveRow = this.tag('Main.Content.CardsSection.RailsViewport.RailsSlider.CardsLive')
    const demandRow = this.tag('Main.Content.CardsSection.RailsViewport.RailsSlider.CardsDemand')
    const slider = this.tag('Main.Content.CardsSection.RailsViewport.RailsSlider')

    const hasLive = liveRow.visible
    const hasDemand = demandRow.visible

    let targetY = 0
    if (hasLive && hasDemand && this._contentRowIndex === 1) {
      targetY = -256
    }

    slider.y = targetY

    const activeRow =
      this._contentRowIndex === 0 && hasLive
        ? liveRow
        : hasDemand
        ? demandRow
        : hasLive
        ? liveRow
        : null

    if (activeRow) {
      const ch = activeRow.getFocusedChannel()
      if (ch) this.$onChannelFocused(ch)
    }
  }

  _updateUI() {
    const hasAnyLoaded = this._allChannels.length > 0
    const hasFiltered = this._channels.length > 0
    const hasActiveFilters = Boolean(
      this._searchText || this._selectedProvince || this._selectedCity,
    )

    const canalesEnVivo = this._channels.filter(
      (c) => c.Actives && Object.keys(c.Actives).length > 0,
    )
    const canalesOnDemand = this._channels.filter(
      (c) => !c.Actives || Object.keys(c.Actives).length === 0,
    )

    this.tag('Main.Content.Status').status = {
      isLoading: this._isLoadingChannels,
      hasChannels: hasFiltered,
      hasFilteredChannels: hasFiltered || !hasAnyLoaded,
      searchText: this._searchText,
      hasActiveFilters,
    }

    const gridComp = this.tag('Main.Content.Grid')
    const cardsSection = this.tag('Main.Content.CardsSection')
    const liveRow = this.tag('Main.Content.CardsSection.RailsViewport.RailsSlider.CardsLive')
    const demandRow = this.tag('Main.Content.CardsSection.RailsViewport.RailsSlider.CardsDemand')

    if (hasFiltered && !this._isLoadingChannels) {
      const sharedCallbacks = {
        navigateYouTube: (url, videoMeta) => this._openPlayer(url, videoMeta),
        toggleInfo: (channelRef) => this._openInfoModal(channelRef),
        abrirCanal: (channel) => this._playChannel(channel),
        abrirCanalOnStreams: (channel) => this._playChannel(channel),
        abrirCanalOnDemand: (channel) => this._playChannel(channel),
      }

      if (this._viewMode === 'grid') {
        cardsSection.alpha = 0
        cardsSection.visible = false

        const autoFocusBestDay = this._pendingGridAutoDay
        this._pendingGridAutoDay = false

        gridComp.visible = true
        gridComp.alpha = 1
        gridComp.config = {
          channels: this._channels,
          autoFocusBestDay,
          ...sharedCallbacks,
        }
      } else {
        gridComp.alpha = 0
        gridComp.visible = false

        cardsSection.visible = true
        cardsSection.alpha = 1

        const showLive = canalesEnVivo.length > 0
        const showDemand = canalesOnDemand.length > 0

        liveRow.visible = showLive
        liveRow.alpha = showLive ? 1 : 0
        demandRow.visible = showDemand
        demandRow.alpha = showDemand ? 1 : 0

        if (showLive) {
          liveRow.y = 8
          liveRow.category = {
            title: 'AHORA',
            channels: canalesEnVivo,
            ...sharedCallbacks,
          }
        }

        if (showDemand) {
          demandRow.y = showLive ? 320 : 8
          demandRow.category = {
            title: 'ON DEMAND',
            channels: canalesOnDemand,
            ...sharedCallbacks,
          }
        }

        if (this._contentRowIndex === 0 && !showLive && showDemand) {
          this._contentRowIndex = 1
        } else if (this._contentRowIndex === 1 && !showDemand && showLive) {
          this._contentRowIndex = 0
        }

        this._syncRailsScroll(true)
      }
    } else {
      gridComp.alpha = 0
      gridComp.visible = false
      cardsSection.alpha = 0
      cardsSection.visible = false
    }

    this._updateHeaderAndFooterOnly(canalesEnVivo.length)
  }

  _updateHeaderAndFooterOnly(liveCountOverride = null) {
    const busy = Boolean(this._isLoadingChannels || this._isSilentRefreshing)
    const liveCount =
      typeof liveCountOverride === 'number'
        ? liveCountOverride
        : this._channels.filter((c) => c.Actives && Object.keys(c.Actives).length > 0).length

    this.tag('Main.Header').config = {
      searchText: this._searchText,
      viewMode: this._viewMode,
      selectedProvince: this._selectedProvince,
      selectedCity: this._selectedCity,
      provinces: this._provincesList,
      cities: this._citiesList,
      isRefreshing: busy,
      callbacks: {
        onViewModeChange: (mode) => {
          stopVideoPreview()
          if (mode === 'cards' && this._cameFromChannelJump) {
            this._cameFromChannelJump = false
            this._searchText = this._savedSearchBeforeJump || ''
            this._filterChannelsArray()
          }
          this._viewMode = mode
          if (this._channels.length > 0 && !this._isLoadingChannels) {
            this._focusedSection = 'content'
          }
          this._updateUI()
          this._refocus()
        },
        onSearchClick: () => {
          stopVideoPreview()
          this._previousFocus = this._focusedSection
          this._focusedSection = 'search'
          this.tag('Overlays.Search').visible = true
          this.tag('Overlays.Search').alpha = 1
          this.tag('Overlays.Search').config = {
            searchText: this._searchText,
            onSearch: (text) => this._performSearch(text),
          }
          this._refocus()
        },
        onProvinceClick: () => {
          stopVideoPreview()
          this._previousFocus = this._focusedSection
          this._focusedSection = 'select'
          this.tag('Overlays.Select').visible = true
          this.tag('Overlays.Select').alpha = 1
          this.tag('Overlays.Select').config = {
            title: 'Filtrar por Provincia',
            selectedValue: this._selectedProvince,
            options: [
              { label: 'Todas las provincias', value: '' },
              ...this._provincesList.map((p) => ({ label: p, value: p })),
            ],
            onSelect: (prov) => {
              this._selectedProvince = prov
              this._applyFilters()
              this.$closeSelectModal()
            },
          }
          this._refocus()
        },
        onCityClick: () => {
          if (!this._citiesList || this._citiesList.length === 0) return
          stopVideoPreview()
          this._previousFocus = this._focusedSection
          this._focusedSection = 'select'
          this.tag('Overlays.Select').visible = true
          this.tag('Overlays.Select').alpha = 1
          this.tag('Overlays.Select').config = {
            title: 'Filtrar por Ciudad',
            selectedValue: this._selectedCity,
            options: [
              { label: 'Todas las ciudades', value: '' },
              ...this._citiesList.map((c) => ({ label: c, value: c })),
            ],
            onSelect: (city) => {
              this._selectedCity = city
              this._applyFilters()
              this.$closeSelectModal()
            },
          }
          this._refocus()
        },
        onRefresh: () => this._fetchChannels(true),
        onShowInfo: () => this._openInfoModal(null),
      },
    }

    this.tag('Main.Footer').config = {
      viewMode: this._viewMode,
      liveCount,
      totalCount: this._channels.length,
      isRefreshing: busy,
    }
  }

  /**
   * Navega internamente a la pestaña de Transmisiones filtrando por el canal elegido
   * y posicionándose automáticamente en el día más reciente con contenido.
   */
  _openChannelTransmissions(channel) {
    if (!channel || !channel.ChannelName) return
    stopVideoPreview()
    if (!this._cameFromChannelJump) {
      this._savedSearchBeforeJump = this._searchText
      this._savedRowBeforeJump = this._contentRowIndex
    }
    this._cameFromChannelJump = true
    this._searchText = channel.ChannelName
    this._viewMode = 'grid'
    this._pendingGridAutoDay = true
    this._focusedSection = 'content'
    this._filterChannelsArray()
    this._updateUI()
    this._refocus()
  }

  /**
   * Reproduce en el reproductor interno si está en vivo; de lo contrario lleva
   * a la pestaña de Transmisiones filtrada por ese canal (nunca sale de la app).
   */
  _playChannel(channel) {
    if (!channel) return

    const activeVideos = channel.ActiveList || Object.values(channel.Actives || {})
    if (activeVideos.length > 0 && activeVideos[0].VideoId) {
      const mainVid = activeVideos[0]
      this._openPlayer(`https://www.youtube.com/watch?v=${mainVid.VideoId}`, {
        ...mainVid,
        Live: mainVid.Live !== false,
      })
      return
    }

    this._openChannelTransmissions(channel)
  }

  _resolvePlaybackMeta(videoId, rawMeta = null) {
    let source = rawMeta
    let bucketType = null

    if (!source && videoId && this._allChannels) {
      for (let i = 0; i < this._allChannels.length; i++) {
        const ch = this._allChannels[i]
        if (ch.Actives && ch.Actives[videoId]) {
          source = ch.Actives[videoId]
          bucketType = 'active'
          break
        }
        if (ch.Past && ch.Past[videoId]) {
          source = ch.Past[videoId]
          bucketType = 'past'
          break
        }
        if (ch.Upcoming && ch.Upcoming[videoId]) {
          source = ch.Upcoming[videoId]
          bucketType = 'upcoming'
          break
        }
      }
    }

    if (!source) {
      return { isLive: true, isPremiere: false, isPast: false, referenceDate: '' }
    }

    const isLive = Boolean(bucketType === 'active' || source.Live)
    const isPremiere = Boolean(source.IsPremiere || source.WasPremiere)
    const isPast = Boolean(
      !isLive && (bucketType === 'past' || source.IsPast || source.ActualEndTime || source.EndedAt),
    )
    const referenceDate = isPast
      ? source.ActualEndTime ||
        source.EndedAt ||
        source.ActualStartTime ||
        source.EffectiveStartTime ||
        source.ScheduledStartTime ||
        ''
      : source.ActualStartTime ||
        source.ScheduledStartTime ||
        source.EffectiveStartTime ||
        source.AddedAt ||
        ''

    return {
      isLive,
      isPremiere,
      isPast,
      referenceDate,
    }
  }

  _openPlayer(url, videoMeta = null) {
    if (!url) return
    stopVideoPreview()
    const match = url.match(/v=([^&]+)/)
    if (match && match[1]) {
      const videoId = match[1]
      this._focusedSection = 'player'
      this.tag('Overlays.Player').playbackMeta = this._resolvePlaybackMeta(videoId, videoMeta)
      this.tag('Overlays.Player').videoId = videoId
      this.tag('Overlays.Player').alpha = 1
      this.tag('Overlays.Player').visible = true

      this.tag('Main').alpha = 0
      this.tag('Background').alpha = 0
      this._refocus()
    }
  }

  _performSearch(text) {
    this._cameFromChannelJump = false
    this._savedSearchBeforeJump = ''
    this._searchText = text.toLowerCase()
    this._applyFilters()
    this._focusedSection = this._channels.length > 0 ? 'content' : 'header'
    this._refocus()
  }

  $onSelectStream(data) {
    stopVideoPreview()
    const { channel, activeVideos } = data
    this._previousFocus = this._focusedSection
    this._focusedSection = 'streamPicker'
    this.tag('Overlays.StreamPicker').visible = true
    this.tag('Overlays.StreamPicker').alpha = 1
    this.tag('Overlays.StreamPicker').config = {
      channel,
      activeVideos,
      onSelect: (chosen) => {
        this.tag('Overlays.StreamPicker').alpha = 0
        this.tag('Overlays.StreamPicker').visible = false
        this._openPlayer(`https://www.youtube.com/watch?v=${chosen.VideoId}`, {
          ...chosen,
          Live: chosen.Live !== false,
        })
      },
    }
    this._refocus()
  }

  $closeStreamPickerModal() {
    this.tag('Overlays.StreamPicker').alpha = 0
    this.tag('Overlays.StreamPicker').visible = false
    this._focusedSection =
      this._previousFocus === 'content' && this._channels.length > 0 ? 'content' : 'header'
    this._updateUI()
    this._refocus()
    this._checkPendingRefreshOnHome()
  }

  $closeSearchModal() {
    this.tag('Overlays.Search').alpha = 0
    this.tag('Overlays.Search').visible = false
    this._focusedSection =
      this._previousFocus === 'content' && this._channels.length > 0 ? 'content' : 'header'
    this._updateUI()
    this._refocus()
    this._checkPendingRefreshOnHome()
  }

  $closeSelectModal() {
    this.tag('Overlays.Select').alpha = 0
    this.tag('Overlays.Select').visible = false
    this._focusedSection =
      this._previousFocus === 'content' && this._channels.length > 0 ? 'content' : 'header'
    this._updateUI()
    this._refocus()
    this._checkPendingRefreshOnHome()
  }

  _handleUp() {
    if (this._focusedSection === 'content') {
      const liveRow = this.tag('Main.Content.CardsSection.RailsViewport.RailsSlider.CardsLive')
      if (this._viewMode === 'cards' && this._contentRowIndex === 1 && liveRow.visible) {
        this._contentRowIndex = 0
        this._syncRailsScroll()
        this._refocus()
        return true
      }
      stopVideoPreview()
      this._focusedSection = 'header'
      this._refocus()
      return true
    }
    return true
  }

  _handleDown() {
    if (this._focusedSection === 'header') {
      if (this._channels.length > 0 && !this._isLoadingChannels) {
        this._focusedSection = 'content'
        this._refocus()
      }
      return true
    }

    if (this._focusedSection === 'content' && this._viewMode === 'cards') {
      const demandRow = this.tag('Main.Content.CardsSection.RailsViewport.RailsSlider.CardsDemand')
      if (this._contentRowIndex === 0 && demandRow.visible) {
        this._contentRowIndex = 1
        this._syncRailsScroll()
        this._refocus()
        return true
      }
      return true
    }

    return true
  }

  _getFocused() {
    if (this._focusedSection === 'search') return this.tag('Overlays.Search')
    if (this._focusedSection === 'select') return this.tag('Overlays.Select')
    if (this._focusedSection === 'streamPicker') return this.tag('Overlays.StreamPicker')
    if (this._focusedSection === 'modal') return this.tag('Overlays.Info')
    if (this._focusedSection === 'player') return this.tag('Overlays.Player')
    if (this._focusedSection === 'header') return this.tag('Main.Header')

    if (this._focusedSection === 'content') {
      const gridComp = this.tag('Main.Content.Grid')
      const liveRow = this.tag('Main.Content.CardsSection.RailsViewport.RailsSlider.CardsLive')
      const demandRow = this.tag('Main.Content.CardsSection.RailsViewport.RailsSlider.CardsDemand')

      if (this._viewMode === 'grid' && gridComp.visible) {
        return gridComp
      }

      if (this._viewMode === 'cards') {
        if (this._contentRowIndex === 0 && liveRow.visible) return liveRow
        if (this._contentRowIndex === 1 && demandRow.visible) return demandRow
        if (liveRow.visible) {
          this._contentRowIndex = 0
          return liveRow
        }
        if (demandRow.visible) {
          this._contentRowIndex = 1
          return demandRow
        }
      }
    }

    return this.tag('Main.Header')
  }

  _handleBack() {
    // Si entramos a Transmisiones desde un canal On Demand, Atrás nos devuelve directo a Inicio en esa fila
    if (this._cameFromChannelJump && this._viewMode === 'grid') {
      this._cameFromChannelJump = false
      this._searchText = this._savedSearchBeforeJump || ''
      this._viewMode = 'cards'
      this._contentRowIndex =
        typeof this._savedRowBeforeJump === 'number' ? this._savedRowBeforeJump : 1
      this._focusedSection = 'content'
      this._filterChannelsArray()
      this._updateUI()
      this._refocus()
      return true
    }

    if (this._focusedSection === 'content') {
      stopVideoPreview()
      this._focusedSection = 'header'
      this._refocus()
      return true
    }
    return true
  }
}
