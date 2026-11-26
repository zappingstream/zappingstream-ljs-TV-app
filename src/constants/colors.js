// ============================================
// Paleta de Colores Smart TV (Estilo Netflix)
// ============================================
export const COLORS = {
  TRANSPARENT: 0x00000000,

  // Fondos cinematográficos de alto contraste para TV
  BG_BLACK: 0xff0a0a0c,
  BG_CANVAS: 0xff141414, // Fondo principal Netflix (#141414)
  BG_DARK: 0xff18181c, // Superficie de tarjetas
  BG_CARD: 0xff1c1c22, // Tarjeta en reposo
  BG_PANEL: 0xff26262e, // Píldoras y botones secundarios
  BG_ELEVATED: 0xff32323d, // Superficie elevada

  // Textos calibrados para lectura a 3 metros (10-foot UI)
  TEXT_WHITE: 0xffffffff,
  TEXT_LIGHT: 0xffe5e5e5, // Títulos de filas estilo Netflix
  TEXT_GRAY: 0xffa3a3a3, // Subtítulos y metadatos
  TEXT_MUTED: 0xff737373,

  // Acentos Netflix + Identidad Zapping
  NETFLIX_RED: 0xffe50914, // Rojo principal Netflix / En Vivo
  NETFLIX_RED_DARK: 0xffb20710,
  FOCUS_WHITE: 0xffffffff, // Anillo y foco principal de alto contraste en TV
  ACCENT_BLUE: 0xff38b6ff, // Acento secundario de marca

  // Badges de estado
  LIVE_BADGE: 0xffe50914,
  PREMIERE_BADGE: 0xff2563eb,

  // Bordes y divisores
  BORDER_LIGHT: 0xff3f3f46,
  BORDER_DARK: 0xff27272a,
  BORDER_DISABLED: 0xff52525b,
}

// ============================================
// Escala tipográfica 10-foot UI (1920x1080)
// ============================================
export const TYPOGRAPHY = {
  FONT_FAMILY: 'Regular',
  FONT_SIZE_XS: 16,
  FONT_SIZE_SMALL: 19,
  FONT_SIZE_NORMAL: 22,
  FONT_SIZE_LARGE: 26,
  FONT_SIZE_XLARGE: 36,
  FONT_SIZE_HERO: 46,
}

// ============================================
// Radios de bordes
// ============================================
export const BORDER_RADIUS = {
  SMALL: 4,
  MEDIUM: 6,
  LARGE: 10,
  PILL: 26,
  CIRCLE: 50,
}

// ============================================
// Espaciado TV (incluye margen seguro / overscan)
// ============================================
export const SPACING = {
  SAFE_X: 64,
  SAFE_Y: 40,
  GAP_SMALL: 8,
  GAP_MEDIUM: 16,
  GAP_LARGE: 24,
  GAP_XLARGE: 32,
  PADDING_SMALL: 8,
  PADDING_MEDIUM: 14,
  PADDING_LARGE: 24,
}

// ============================================
// Transiciones ágiles para D-Pad
// ============================================
export const TRANSITIONS = {
  DURATION_FAST: 0.15,
  DURATION_NORMAL: 0.22,
  DURATION_SLOW: 0.35,
}

// ============================================
// Tamaños de componentes
// ============================================
export const COMPONENT_SIZE = {
  BUTTON_HEIGHT: 52,
  BUTTON_HEIGHT_SMALL: 38,
  CARD_WIDTH: 340,
  CARD_HEIGHT: 248,
  LOGO_SMALL: 36,
  LOGO_MEDIUM: 68,
  ARROW_SIZE: 44,
}
