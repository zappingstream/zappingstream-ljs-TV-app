import { isSameLocalDay } from '../utils.js'

const API_URL = 'https://zappingstream-api.vercel.app/channels'

// Caché en memoria durante la sesión para no volver a consultar videos ya verificados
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

const findFallbackVideoId = (channel) => {
  const extractFirst = (collection) => {
    if (!collection || typeof collection !== 'object') return null
    const list = Array.isArray(collection) ? collection : Object.values(collection)
    for (let i = 0; i < list.length; i++) {
      const item = list[i]
      if (
        item &&
        item.ToBeCut !== true &&
        typeof item.VideoId === 'string' &&
        item.VideoId.trim() !== '' &&
        !deletedVideoIds.has(item.VideoId.trim())
      ) {
        return item.VideoId.trim()
      }
    }
    return null
  }

  return extractFirst(channel.Past) || extractFirst(channel.Upcoming) || null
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
    FallbackVideoId: rawChannel.FallbackVideoId || findFallbackVideoId(rawChannel),
    Actives: actives,
    Upcoming: upcoming,
    Past: past,
    ActiveList: activeList,
  }
}

/**
 * Verifica antes del renderizado WebGL si un video de YouTube fue borrado o puesto en privado.
 * YouTube devuelve HTTP 404 o un placeholder gris de 120x90 para mqdefault.jpg cuando el stream
 * fue eliminado, mientras que cualquier transmisión válida devuelve 320x180.
 * Usar Image() nativo sin crossOrigin no consume memoria de texturas WebGL ni sufre bloqueos CORS.
 */
const probeSingleVideo = (videoId, timeoutMs = 2200) => {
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
      // Ante red lenta de TV no borramos preventivamente una transmisión válida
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

const probeVideoBatch = async (videoIds, concurrency = 24, timeoutMs = 2200) => {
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

  const removedCount = await probeVideoBatch(unverified, 24, 2000)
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
 * Pre-valida silenciosamente en segundo plano todos los días restantes (-7 a +7)
 * para que al cambiar de día en la grilla los borrados ya estén aplicados sin espera.
 */
export const prevalidateAllScheduleChannels = async (channels, onUpdated) => {
  if (!Array.isArray(channels) || channels.length === 0) return

  const allIds = new Set()
  channels.forEach((ch) => {
    ;[ch.Actives, ch.Upcoming, ch.Past].forEach((bucket) => {
      if (!bucket) return
      Object.values(bucket).forEach((v) => {
        if (v && v.VideoId && !verifiedVideoIds.has(v.VideoId) && !deletedVideoIds.has(v.VideoId)) {
          allIds.add(v.VideoId)
        }
      })
    })
  })

  const queue = Array.from(allIds)
  if (queue.length === 0) return

  const chunkSize = 20
  let totalRemoved = 0

  for (let i = 0; i < queue.length; i += chunkSize) {
    const slice = queue.slice(i, i + chunkSize)
    const removed = await probeVideoBatch(slice, 12, 2200)
    totalRemoved += removed
    // Pequeña pausa entre tandas para mantener 60fps en la navegación con control remoto
    await new Promise((r) => setTimeout(r, 30))
  }

  if (totalRemoved > 0 && typeof onUpdated === 'function') {
    onUpdated(purgeDeletedFromChannels(channels))
  }
}

export const markVideoAsDeleted = (videoId) => {
  if (videoId) {
    deletedVideoIds.add(videoId)
  }
}

export const getChannels = async (options = {}) => {
  const { forceRefresh = false } = options
  if (forceRefresh) {
    verifiedVideoIds.clear()
    validatedDayKeys.clear()
  }

  try {
    const response = await fetch(API_URL)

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

    // 1. Limpieza sincrónica estructural (ToBeCut, IDs vacíos, duplicados y ventana de fechas)
    const sanitized = data
      .filter((ch) => ch && ch.ChannelName)
      .map((ch) => buildCleanChannel(ch, minTime, maxTime))

    // 2. Pre-validación ANTES del renderizado para transmisiones en vivo + grilla de Hoy
    const priorityIds = collectVideoIdsForDate(sanitized, today, true)
    await probeVideoBatch(priorityIds, 24, 2200)
    validatedDayKeys.add(toDayKey(today))

    return purgeDeletedFromChannels(sanitized)
  } catch (err) {
    console.error('Error al obtener los canales:', err)
    throw err
  }
}
