/**
 * Gestor singleton de vista previa de video (10 segundos) para Smart TV:
 * - Espera que el usuario deje quieto el control remoto (~1.4s) para no afectar la fluidez al navegar.
 * - Calcula dimensiones exactas en píxeles tipo object-fit: cover (16:9 real) para que YouTube
 *   jamás achique el video ni agregue barras negras laterales sin importar la proporción de la ventana.
 * - Permanece invisible (opacity: 0) hasta que YouTube reproduce cuadros reales, y a los 10s
 *   se desvanece y destruye por completo volviendo a mostrar la foto.
 */

let delayTimer = null
let stopTimer = null
let fallbackShowTimer = null
let fadeOutTimer = null
let wrapperEl = null
let iframeEl = null
let msgListener = null
let resizeListener = null
let activeSeq = 0

const PREVIEW_DURATION_MS = 10000

const sendIframeCmd = (func, args = []) => {
  if (iframeEl && iframeEl.contentWindow) {
    try {
      iframeEl.contentWindow.postMessage(JSON.stringify({ event: 'command', func, args }), '*')
    } catch (err) {
      // Ignorar errores de ventana cerrada
    }
  }
}

const applyCoverSizing = (wrapper, iframe, cinematicFade) => {
  if (!wrapper || !iframe) return
  const bounds = wrapper.getBoundingClientRect()
  const boxW = bounds.width || 640
  const boxH = bounds.height || 360

  // Matemática exacta object-fit: cover para 16:9 (evita barras negras internas de YouTube)
  let targetW = boxW
  let targetH = (boxW * 9) / 16

  if (targetH < boxH) {
    targetH = boxH
    targetW = (boxH * 16) / 9
  }

  // Ligero overscan (8%) para recortar título/bordes internos del embed de YouTube
  const overscan = cinematicFade ? 1.06 : 1.12
  const finalW = Math.ceil(targetW * overscan)
  const finalH = Math.ceil(targetH * overscan)

  const leftPx = Math.round((boxW - finalW) / 2)
  const verticalBias = cinematicFade ? 0.42 : 0.5
  const topPx = Math.round((boxH - finalH) * verticalBias)

  iframe.style.width = `${finalW}px`
  iframe.style.height = `${finalH}px`
  iframe.style.left = `${leftPx}px`
  iframe.style.top = `${topPx}px`
}

const cleanupDomOnly = () => {
  if (msgListener) {
    window.removeEventListener('message', msgListener)
    msgListener = null
  }
  if (resizeListener) {
    window.removeEventListener('resize', resizeListener)
    resizeListener = null
  }
  if (iframeEl) {
    sendIframeCmd('stopVideo', [])
    iframeEl.src = 'about:blank'
    iframeEl = null
  }
  if (wrapperEl) {
    if (wrapperEl.parentNode) {
      wrapperEl.parentNode.removeChild(wrapperEl)
    }
    wrapperEl = null
  }
}

export const stopVideoPreview = () => {
  activeSeq++
  if (delayTimer) {
    clearTimeout(delayTimer)
    delayTimer = null
  }
  if (stopTimer) {
    clearTimeout(stopTimer)
    stopTimer = null
  }
  if (fallbackShowTimer) {
    clearTimeout(fallbackShowTimer)
    fallbackShowTimer = null
  }
  if (fadeOutTimer) {
    clearTimeout(fadeOutTimer)
    fadeOutTimer = null
  }
  cleanupDomOnly()
}

export const scheduleVideoPreview = (opts) => {
  stopVideoPreview()

  if (!opts || !opts.videoId || !opts.rect) return

  const { videoId, rect, cinematicFade = false, delayMs = 1400 } = opts
  const seq = activeSeq

  delayTimer = setTimeout(() => {
    delayTimer = null
    if (seq !== activeSeq) return
    mountPreviewIframe(videoId, rect, cinematicFade, seq)
  }, delayMs)
}

const mountPreviewIframe = (videoId, rect, cinematicFade, seq) => {
  const { x, y, w, h } = rect

  const wrapper = document.createElement('div')
  wrapper.className = 'tv-video-preview-wrap'
  wrapper.style.position = 'absolute'
  wrapper.style.left = `${(x / 1920) * 100}%`
  wrapper.style.top = `${(y / 1080) * 100}%`
  wrapper.style.width = `${(w / 1920) * 100}%`
  wrapper.style.height = `${(h / 1080) * 100}%`
  wrapper.style.zIndex = '2'
  wrapper.style.overflow = 'hidden'
  wrapper.style.pointerEvents = 'none'
  wrapper.style.backgroundColor = '#141414'
  wrapper.style.opacity = '0'
  wrapper.style.transition = 'opacity 0.35s ease'

  const isRemoteHttps =
    window.location &&
    window.location.protocol === 'https:' &&
    window.location.hostname !== 'localhost'
  const originParam = isRemoteHttps ? `&origin=${encodeURIComponent(window.location.origin)}` : ''

  const iframe = document.createElement('iframe')
  iframe.src = `https://www.youtube-nocookie.com/embed/${encodeURIComponent(
    videoId,
  )}?autoplay=1&mute=1&controls=0&modestbranding=1&rel=0&playsinline=1&disablekb=1&fs=0&iv_load_policy=3&cc_load_policy=0&enablejsapi=1${originParam}`
  iframe.frameBorder = '0'
  iframe.referrerPolicy = 'strict-origin-when-cross-origin'
  iframe.allow = 'autoplay; encrypted-media'
  iframe.tabIndex = -1
  iframe.style.position = 'absolute'
  iframe.style.border = 'none'
  iframe.style.pointerEvents = 'none'

  wrapper.appendChild(iframe)

  if (cinematicFade) {
    const scrim = document.createElement('div')
    scrim.style.position = 'absolute'
    scrim.style.top = '0'
    scrim.style.left = '0'
    scrim.style.width = '100%'
    scrim.style.height = '100%'
    scrim.style.pointerEvents = 'none'
    scrim.style.background = [
      'linear-gradient(to right, #141414 0%, #141414 3%, rgba(20,20,20,0.78) 16%, rgba(20,20,20,0) 40%)',
      'linear-gradient(to top, #141414 0%, rgba(20,20,20,0) 28%)',
      'linear-gradient(to bottom, rgba(20,20,20,0.8) 0%, rgba(20,20,20,0) 18%)',
      'linear-gradient(to left, rgba(20,20,20,0.7) 0%, rgba(20,20,20,0) 12%)',
    ].join(', ')
    wrapper.appendChild(scrim)
  }

  let revealed = false
  const revealAndStart10sCountdown = () => {
    if (revealed || seq !== activeSeq || !wrapperEl) return
    revealed = true

    if (fallbackShowTimer) {
      clearTimeout(fallbackShowTimer)
      fallbackShowTimer = null
    }

    applyCoverSizing(wrapperEl, iframeEl, cinematicFade)

    sendIframeCmd('setOption', ['captions', 'track', {}])
    sendIframeCmd('setOption', ['cc', 'track', {}])
    sendIframeCmd('unloadModule', ['captions'])
    sendIframeCmd('unloadModule', ['cc'])

    wrapperEl.style.opacity = '1'

    stopTimer = setTimeout(() => {
      stopTimer = null
      if (seq !== activeSeq || !wrapperEl) return
      wrapperEl.style.opacity = '0'
      fadeOutTimer = setTimeout(() => {
        fadeOutTimer = null
        if (seq === activeSeq) {
          cleanupDomOnly()
        }
      }, 360)
    }, PREVIEW_DURATION_MS)
  }

  msgListener = (event) => {
    if (seq !== activeSeq) return
    try {
      const data = JSON.parse(event.data)
      if (data.event === 'infoDelivery' && data.info && data.info.playerState === 1) {
        revealAndStart10sCountdown()
      }
    } catch (err) {
      // Ignorar mensajes ajenos
    }
  }
  window.addEventListener('message', msgListener)

  resizeListener = () => {
    applyCoverSizing(wrapperEl, iframeEl, cinematicFade)
  }
  window.addEventListener('resize', resizeListener)

  iframe.onload = () => {
    if (seq !== activeSeq || !iframeEl || !iframeEl.contentWindow) return
    try {
      iframeEl.contentWindow.postMessage(JSON.stringify({ event: 'listening' }), '*')
    } catch (err) {
      // Ignorar
    }
    fallbackShowTimer = setTimeout(() => {
      revealAndStart10sCountdown()
    }, 1500)
  }

  wrapperEl = wrapper
  iframeEl = iframe
  document.body.appendChild(wrapper)
  applyCoverSizing(wrapper, iframe, cinematicFade)
}
