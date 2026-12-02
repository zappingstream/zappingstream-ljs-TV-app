import { bumpImageCacheVersion, isSameLocalDay } from '../utils.js'

const API_URL = 'https://zappingstream-api.vercel.app/channels'

const verifiedVideoIds = new Set()
const deletedVideoIds = new Set()
const validatedDayKeys = new Set()

const DAY_MS = 24 * 60 * 60 * 1000
const SCHEDULE_WINDOW_DAYS = 8

const toDayKey = (date) => {
  if (!date) return ''
  return `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`
}

const getEffectiveDateString = (video) => {
  if (!video) return ''
  return video.ActualStartTime || video.ScheduledStartTime || video.AddedAt || ''
}

const sortActiveStreams = (list) => {
  return list.slice().sort((a, b) => {
    if (a.IsPremiere && !b.IsPremiere) return 1
    if (!a.IsPremiere && b.IsPremiere) return -1
    const timeA = new Date(getEffectiveDateString(a) || 0).getTime()
    const timeB = new Date(getEffectiveDateString(b) || 0).getTime()
    return (isNaN(timeB) ? 0 : timeB) - (isNaN(timeA) ? 0 : timeA)
  })
}

const normalizeVideoMap = (videos, options = {}) => {
  const { checkDateWindow = false, minTime = 0, maxTime = 0, requireScheduled = false } = options
  if (!videos || typeof videos !== 'object') return {}

  const entries = Array.isArray(videos)
    ? videos.map((v, idx) => [v && v.VideoId ? v.VideoId : String(idx), v])
    : Object.entries(videos)

  const clean = {}
  const seenIds = new Set()

  for (let i = 0; i < entries.length; i++) {
    const [, v] = entries[i]
    if (!v || typeof v !== 'object') continue
    if (v.ToBeCut === true || v.IsDeleted === true || v.Deleted === true) continue

    const videoId = typeof v.VideoId === 'string' ? v.VideoId.trim() : ''
    if (!videoId || deletedVideoIds.has(videoId) || seenIds.has(videoId)) continue

    if (requireScheduled && !v.ScheduledStartTime && !v.ActualStartTime) continue

    const effectiveStart = getEffectiveDateString(v)
    if (checkDateWindow) {
      if (!effectiveStart) continue
      const ts = new Date(effectiveStart).getTime()
      if (isNaN(ts) || ts < minTime || ts > maxTime) continue
    }

    seenIds.add(videoId)
    clean[videoId] = {
      ...v,
      VideoId: videoId,
      EffectiveStartTime: effectiveStart,
    }
  }

  return clean
}

const findLatestPreviewThumb = (channel) => {
  const pickFrom = (collection) => {
    if (!collection || typeof collection !== 'object') return ''
    const list = Array.isArray(collection) ? collection : Object.values(collection)
    let bestThumb = ''
    let bestTime = -1

    for (let i = 0; i < list.length; i++) {
      const item = list[i]
      if (!item || item.ToBeCut === true || !item.ThumbnailUrl) continue
      const vid = typeof item.VideoId === 'string' ? item.VideoId.trim() : ''
      if (vid && deletedVideoIds.has(vid)) continue
      const t = new Date(getEffectiveDateString(item) || 0).getTime()
      const safeT = isNaN(t) ? 0 : t
      if (safeT >= bestTime) {
        bestTime = safeT
        bestThumb = item.ThumbnailUrl
      }
    }
    return bestThumb
  }

  return pickFrom(channel.Past) || pickFrom(channel.Upcoming) || ''
}

const buildCleanChannel = (rawChannel, minTime, maxTime) => {
  const actives = normalizeVideoMap(rawChannel.Actives, { checkDateWindow: false })
  const upcoming = normalizeVideoMap(rawChannel.Upcoming, {
    checkDateWindow: true,
    minTime,
    maxTime,
    requireScheduled: true,
  })
  const past = normalizeVideoMap(rawChannel.Past, {
    checkDateWindow: true,
    minTime,
    maxTime,
  })

  const activeList = sortActiveStreams(Object.values(actives))

  return {
    ...rawChannel,
    LatestPreviewThumb: rawChannel.LatestPreviewThumb || findLatestPreviewThumb(rawChannel),
    Actives: actives,
    Upcoming: upcoming,
    Past: past,
    ActiveList: activeList,
  }
}

const probeSingleVideo = (videoId, timeoutMs = 2000) => {
  if (!videoId) return Promise.resolve(false)
  if (deletedVideoIds.has(videoId)) return Promise.resolve(false)
  if (verifiedVideoIds.has(videoId)) return Promise.resolve(true)

  return new Promise((resolve) => {
    if (typeof Image === 'undefined') {
      verifiedVideoIds.add(videoId)
      resolve(true)
      return
    }

    const img = new Image()
    let settled = false

    const finish = (isValid) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      img.onload = null
      img.onerror = null
      img.src = ''

      if (isValid) {
        verifiedVideoIds.add(videoId)
      } else {
        deletedVideoIds.add(videoId)
      }
      resolve(isValid)
    }

    const timer = setTimeout(() => {
      finish(true)
    }, timeoutMs)

    img.onload = () => {
      if (img.naturalWidth > 0 && img.naturalWidth <= 120 && img.naturalHeight <= 90) {
        finish(false)
      } else {
        finish(true)
      }
    }

    img.onerror = () => {
      finish(false)
    }

    img.src = `https://i.ytimg.com/vi/${encodeURIComponent(videoId)}/mqdefault.jpg`
  })
}

const probeVideoBatch = async (videoIds, concurrency = 12, timeoutMs = 2000) => {
  const pending = videoIds.filter(
    (id) => id && !verifiedVideoIds.has(id) && !deletedVideoIds.has(id),
  )
  if (pending.length === 0) return 0

  let cursor = 0
  let newlyDeleted = 0

  const worker = async () => {
    while (cursor < pending.length) {
      const idx = cursor++
      const id = pending[idx]
      const ok = await probeSingleVideo(id, timeoutMs)
      if (!ok) newlyDeleted++
    }
  }

  const workersCount = Math.min(concurrency, pending.length)
  const workers = []
  for (let i = 0; i < workersCount; i++) {
    workers.push(worker())
  }
  await Promise.all(workers)
  return newlyDeleted
}

export const purgeDeletedFromChannels = (channels) => {
  if (!Array.isArray(channels) || deletedVideoIds.size === 0) return channels

  const filterRecord = (record) => {
    if (!record) return {}
    const out = {}
    const keys = Object.keys(record)
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i]
      const v = record[k]
      if (v && v.VideoId && !deletedVideoIds.has(v.VideoId)) {
        out[k] = v
      }
    }
    return out
  }

  return channels.map((ch) => {
    const actives = filterRecord(ch.Actives)
    const upcoming = filterRecord(ch.Upcoming)
    const past = filterRecord(ch.Past)
    return {
      ...ch,
      Actives: actives,
      Upcoming: upcoming,
      Past: past,
      ActiveList: sortActiveStreams(Object.values(actives)),
    }
  })
}

const collectVideoIdsForDate = (channels, targetDate, includeAllActives = false) => {
  const ids = new Set()
  if (!Array.isArray(channels)) return []

  for (let i = 0; i < channels.length; i++) {
    const ch = channels[i]
    const buckets = [ch.Actives, ch.Upcoming, ch.Past]

    if (includeAllActives && ch.Actives) {
      Object.values(ch.Actives).forEach((v) => {
        if (v && v.VideoId) ids.add(v.VideoId)
      })
    }

    if (targetDate) {
      buckets.forEach((bucket) => {
        if (!bucket) return
        Object.values(bucket).forEach((v) => {
          if (!v || !v.VideoId) return
          const dateStr = v.EffectiveStartTime || getEffectiveDateString(v)
          if (!dateStr) return
          const d = new Date(dateStr)
          if (!isNaN(d.getTime()) && isSameLocalDay(d, targetDate)) {
            ids.add(v.VideoId)
          }
        })
      })
    }
  }

  return Array.from(ids)
}

export const ensureDateChannelsValidated = async (channels, targetDate) => {
  if (!Array.isArray(channels) || channels.length === 0 || !targetDate) {
    return { channels, removedCount: 0 }
  }

  const dayKey = toDayKey(targetDate)
  const ids = collectVideoIdsForDate(channels, targetDate, false)
  const unverified = ids.filter((id) => !verifiedVideoIds.has(id) && !deletedVideoIds.has(id))

  if (unverified.length === 0) {
    validatedDayKeys.add(dayKey)
    return { channels: purgeDeletedFromChannels(channels), removedCount: 0 }
  }

  const removedCount = await probeVideoBatch(unverified, 14, 1800)
  validatedDayKeys.add(dayKey)

  return {
    channels: purgeDeletedFromChannels(channels),
    removedCount,
  }
}

export const isDatePrevalidated = (targetDate) => {
  if (!targetDate) return true
  return validatedDayKeys.has(toDayKey(targetDate))
}

/**
 * Espera a que la pantalla inicial termine de descargar sus logos y miniaturas visibles
 * y recién después pre-valida suavemente la programación de Hoy sin competir por red ni CPU.
 * Los demás días se validan bajo demanda justo antes de renderizarse en ScheduleGrid.
 */
export const prevalidateAllScheduleChannels = async (channels, onUpdated) => {
  if (!Array.isArray(channels) || channels.length === 0) return

  // Dejar 4 segundos libres para que las tarjetas visibles carguen a máxima velocidad en la TV
  await new Promise((r) => setTimeout(r, 4000))

  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const todayKey = toDayKey(today)
  if (validatedDayKeys.has(todayKey)) return

  const todayIds = collectVideoIdsForDate(channels, today, false).filter(
    (id) => !verifiedVideoIds.has(id) && !deletedVideoIds.has(id),
  )

  let totalRemoved = 0
  const chunkSize = 8
  for (let i = 0; i < todayIds.length; i += chunkSize) {
    const slice = todayIds.slice(i, i + chunkSize)
    const removed = await probeVideoBatch(slice, 6, 2000)
    totalRemoved += removed
    await new Promise((r) => setTimeout(r, 180))
  }

  validatedDayKeys.add(todayKey)

  if (totalRemoved > 0 && typeof onUpdated === 'function') {
    onUpdated(purgeDeletedFromChannels(channels))
  }
}

export const getChannels = async (options = {}) => {
  const { forceRefresh = false } = options
  if (forceRefresh) {
    verifiedVideoIds.clear()
    validatedDayKeys.clear()
    bumpImageCacheVersion()
  }

  try {
    const freshUrl = `${API_URL}?_t=${Date.now()}`
    const response = await fetch(freshUrl, { cache: 'no-store' })

    if (!response.ok) {
      throw new Error(`Error HTTP: ${response.status} - ${response.statusText}`)
    }

    const data = await response.json()
    if (!Array.isArray(data)) {
      return []
    }

    const today = new Date()
    today.setHours(0, 0, 0, 0)
    const minTime = today.getTime() - SCHEDULE_WINDOW_DAYS * DAY_MS
    const maxTime = today.getTime() + (SCHEDULE_WINDOW_DAYS + 1) * DAY_MS

    // 1. Limpieza sincrónica de ToBeCut, IDs vacíos, duplicados y ventana de fechas
    const sanitized = data
      .filter((ch) => ch && ch.ChannelName)
      .map((ch) => buildCleanChannel(ch, minTime, maxTime))

    // 2. Validar únicamente las señales activas (pocas y rápidas) al inicio para no frenar el arranque en TV
    const activeIds = collectVideoIdsForDate(sanitized, null, true)
    await probeVideoBatch(activeIds, 16, 1800)

    return purgeDeletedFromChannels(sanitized)
  } catch (err) {
    console.error('Error al obtener los canales:', err)
    throw err
  }
}
