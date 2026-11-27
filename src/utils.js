export const getFreshImage = (url, dateString) => {
  if (!url) return ''
  if (!dateString) return url
  const parsed = new Date(dateString).getTime()
  if (isNaN(parsed)) return url
  const separator = url.indexOf('?') !== -1 ? '&' : '?'
  return `${url}${separator}t=${parsed}`
}

export const formatBannerUrl = (bannerUrl) => {
  if (!bannerUrl) return ''
  const base = bannerUrl.split('=')[0]
  return `${base}=w1060-fcrop64=1,00005a57ffffa5a8-k-c0xffffffff-no-nd-rj`
}

/**
 * Optimiza imágenes para Smart TV:
 * - Reduce resolución al tamaño real de cada componente (ahorro masivo de VRAM)
 * - Usa JPEG comprimido (decodificación mucho más liviana en CPUs de TV que WebP)
 * - Fuerza cabeceras CORS válidas mediante wsrv.nl para no romper texturas WebGL
 */
export const getOptimizedImageUrl = (url, width = 320, dateString = '', quality = 68) => {
  if (!url) return ''

  let src = url.replace(/(maxresdefault|hqdefault|sddefault)\.jpg/i, 'mqdefault.jpg')
  if (dateString) {
    src = getFreshImage(src, dateString)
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
