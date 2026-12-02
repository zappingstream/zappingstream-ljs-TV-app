let manualRefreshVersion = 0

export const bumpImageCacheVersion = () => {
  manualRefreshVersion++
}

export const getFreshImage = (url, dateString) => {
  if (!url) return ''
  // Ventana estable de 5 minutos para vivos (o más reciente si LastActivityAt cambió hace segundos)
  const fiveMinBucket = Math.floor(Date.now() / (5 * 60 * 1000))
  const parsed = dateString ? new Date(dateString).getTime() : 0
  const datePart = !isNaN(parsed) && parsed > 0 ? parsed : 0
  const token = `${datePart}_${fiveMinBucket}_${manualRefreshVersion}`
  const separator = url.indexOf('?') !== -1 ? '&' : '?'
  return `${url}${separator}t=${token}`
}

export const formatBannerUrl = (bannerUrl) => {
  if (!bannerUrl) return ''
  const base = bannerUrl.split('=')[0]
  return `${base}=w1060-fcrop64=1,00005a57ffffa5a8-k-c0xffffffff-no-nd-rj`
}

/**
 * Optimiza imágenes para Smart TV y evita miniaturas congeladas en radios 24/7:
 * - En zappingstream.com (web) el navegador pide directo a YouTube; en TV pasamos por wsrv.nl (WebGL CORS).
 * - wsrv.nl cachea por defecto hasta 1 año si la URL no cambia, y en radios 24/7 LastActivityAt no cambia.
 * - Agregamos una ventana temporal estable (5 min en vivos, 1 h en logos/portadas + botón Actualizar)
 *   para romper la caché vieja de wsrv.nl sin recargar texturas mientras se hace scroll.
 */
export const getOptimizedImageUrl = (url, width = 320, dateString = '', quality = 68) => {
  if (!url) return ''

  let src = url.replace(/(maxresdefault|hqdefault|sddefault)(_live)?\.jpg/i, 'mqdefault$2.jpg')

  if (dateString) {
    src = getFreshImage(src, dateString)
  } else {
    const hourBucket = Math.floor(Date.now() / (60 * 60 * 1000))
    const separator = src.indexOf('?') !== -1 ? '&' : '?'
    src = `${src}${separator}t=${hourBucket}_${manualRefreshVersion}`
  }

  if (
    src.indexOf('ytimg.com') !== -1 ||
    src.indexOf('youtube.com') !== -1 ||
    src.indexOf('ggpht.com') !== -1 ||
    src.indexOf('googleusercontent.com') !== -1
  ) {
    return `https://wsrv.nl/?url=${encodeURIComponent(src)}&w=${width}&q=${quality}&output=jpg`
  }

  return src
}

export const formatActivityDate = (dateString) => {
  if (!dateString) return ''
  const date = new Date(dateString)
  if (isNaN(date.getTime())) return dateString
  return date.toLocaleString('es-AR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export const formatTimeOnly = (dateString) => {
  if (!dateString) return '--:--'
  const date = new Date(dateString)
  if (isNaN(date.getTime())) return '--:--'
  return date.toLocaleTimeString('es-AR', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  })
}

export const isSameLocalDay = (dateA, dateB) => {
  if (!dateA || !dateB) return false
  return (
    dateA.getFullYear() === dateB.getFullYear() &&
    dateA.getMonth() === dateB.getMonth() &&
    dateA.getDate() === dateB.getDate()
  )
}
