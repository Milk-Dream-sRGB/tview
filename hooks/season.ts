// The seasonal layer of the band (0.61.0): pure, no `$`. A faint drawing lies under the row (never over the
// numbers): in winter frost at the edges and a few snowflakes that fall slowly, in the other seasons one small
// sign at each end and a few particles (petals, glints of sun, leaves). Quiet by design: low opacity, no text.
// The markup is an isolated image, so the colour follows the system scheme as the icons do.

export type Season = 'winter' | 'spring' | 'summer' | 'autumn'
export type SeasonMode = 'auto' | 'off' | Season

export const SEASONS: Season[] = ['winter', 'spring', 'summer', 'autumn']
export const SEASON_MODES: SeasonMode[] = ['auto', 'off', ...SEASONS]
export const parseSeasonMode = (w: unknown): SeasonMode | null => (SEASON_MODES as unknown[]).includes(w) ? (w as SeasonMode) : null

// The calendar seasons by whole months (northern hemisphere): December to February is winter
export function seasonOf(d: Date): Season {
  const m = d.getMonth()
  return m === 11 || m <= 1 ? 'winter' : m <= 4 ? 'spring' : m <= 7 ? 'summer' : 'autumn'
}

// What is shown now: `auto` follows the calendar, a named season is a preview, `off` draws nothing
export const activeSeason = (mode: SeasonMode, d: Date): Season | null => (mode === 'off' ? null : mode === 'auto' ? seasonOf(d) : mode)

// One row of the band is about this tall and a cell about this wide (measured on Windows, 0.54.11)
export const ROW_PX = 18
export const CELL_PX = 6.2
// The corner signs take this much; the field (fringe and particles) spans the whole band
export const CORNER_PX = 34

// A small seeded generator: the drawing is the same at every redraw of the band
function rng(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = s
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const f1 = (x: number) => x.toFixed(1)

// Pale tints, one pair per season (light panel, dark panel)
const TINT: Record<Season, [string, string]> = {
  winter: ['#7f9db5', '#cfe3f3'],
  spring: ['#c98fa8', '#f0c4d4'],
  summer: ['#c9a227', '#f2dc8a'],
  autumn: ['#c27a3c', '#e8b07a'],
}
const wrap = (season: Season, w: number, h: number, body: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${f1(w)} ${f1(h)}" width="${f1(w)}" height="${f1(h)}" fill="currentColor" stroke="none"><style>svg{color:${TINT[season][0]}}@media (prefers-color-scheme:dark){svg{color:${TINT[season][1]}}}</style>${body}</svg>`

// ---- particles: drawn at the origin, then moved by a transform and, when they fall, by SMIL ----
const dot = (r: number) => `<circle r="${f1(r)}"/>`
const flake = (r: number) => `<g stroke="currentColor" stroke-width=".7" stroke-linecap="round" fill="none"><path d="M0 -${f1(r)}V${f1(r)}M-${f1(r * 0.87)} -${f1(r / 2)}L${f1(r * 0.87)} ${f1(r / 2)}M-${f1(r * 0.87)} ${f1(r / 2)}L${f1(r * 0.87)} -${f1(r / 2)}"/></g>`
const petal = '<ellipse rx="1.9" ry="1" />'
const leaf = '<path d="M0 -2.6C2.2 -1 2.2 1.6 0 2.6C-2.2 1.6 -2.2 -1 0 -2.6Z"/>'
const glint = '<path d="M0 -2.4L.55 -.55L2.4 0L.55 .55L0 2.4L-.55 .55L-2.4 0L-.55 -.55Z"/>'

type Kind = { shape: (r: () => number) => string; fall: boolean; opacity: [number, number]; per: number }
const KIND: Record<Season, Kind> = {
  winter: { shape: r => (r() < 0.3 ? flake(1.9 + r()) : dot(0.7 + r() * 0.7)), fall: true, opacity: [0.3, 0.55], per: 62 },
  spring: { shape: () => petal, fall: true, opacity: [0.35, 0.55], per: 150 },
  summer: { shape: () => glint, fall: false, opacity: [0.3, 0.6], per: 190 },
  autumn: { shape: () => leaf, fall: true, opacity: [0.35, 0.6], per: 170 },
}

// The field under the whole row: edge fringe plus particles
function field(season: Season, cells: number) {
  const w = Math.round(cells * CELL_PX)
  const h = ROW_PX
  const r = rng(season.length * 7919 + 17)
  const k = KIND[season]
  let body = ''
  // Winter's frost fringe: short needles standing on the bottom edge, longer toward the corners
  if (season === 'winter') {
    for (let x = 2; x < w; x += 4 + Math.floor(r() * 4)) {
      const near = Math.max(0, 1 - Math.min(x, w - x) / 90)
      const len = 1 + r() * 1.6 + near * 4 * r()
      body += `<path d="M${x} ${h}V${f1(h - len)}" stroke="currentColor" stroke-width=".8" stroke-linecap="round" opacity="${f1(0.22 + near * 0.3)}"/>`
    }
  }
  const n = Math.max(2, Math.min(14, Math.floor(w / k.per)))
  for (let i = 0; i < n; i++) {
    const x = 6 + r() * (w - 12)
    const y = r() * h
    const op = k.opacity[0] + r() * (k.opacity[1] - k.opacity[0])
    const shape = k.shape(r)
    const rot = Math.floor(r() * 360)
    if (k.fall) {
      const dur = 9 + Math.floor(r() * 8)
      const drift = (r() - 0.5) * 14
      const off = -Math.floor(r() * dur)
      body += `<g opacity="${f1(op)}" transform="translate(${f1(x)} 0)"><g transform="rotate(${rot})">${shape}</g><animateTransform attributeName="transform" type="translate" additive="sum" dur="${dur}s" begin="${off}s" repeatCount="indefinite" values="0 -4;${f1(drift)} ${h + 4}" /></g>`
    } else {
      // Summer: a glint that comes and goes where it stands
      const dur = 4 + Math.floor(r() * 4)
      body += `<g transform="translate(${f1(x)} ${f1(y)}) scale(${f1(0.7 + r() * 0.5)})"><g opacity="${f1(op)}">${shape}<animate attributeName="opacity" values="${f1(op * 0.3)};${f1(op)};${f1(op * 0.3)}" dur="${dur}s" begin="-${Math.floor(r() * dur)}s" repeatCount="indefinite"/></g></g>`
    }
  }
  return { svg: wrap(season, w, h, body), width: w, height: h }
}

// ---- signs at the corners (drawn for the left end; the right end gets the mirrored copy) ----
const arms = (cx: number, cy: number, len: number, count: number, op: number) => {
  let s = ''
  for (let i = 0; i < count; i++) {
    const a = (i * Math.PI) / count
    const dx = Math.cos(a) * len
    const dy = Math.sin(a) * len
    s += `M${f1(cx - dx)} ${f1(cy - dy)}L${f1(cx + dx)} ${f1(cy + dy)}`
    // a small branch on each end of the arm
    const bx = Math.cos(a) * len * 0.62
    const by = Math.sin(a) * len * 0.62
    for (const sg of [-1, 1]) {
      const ex = cx + sg * bx
      const ey = cy + sg * by
      const ba = a + 0.9
      s += `M${f1(ex)} ${f1(ey)}l${f1(Math.cos(ba) * len * 0.3 * sg)} ${f1(Math.sin(ba) * len * 0.3 * sg)}`
      s += `M${f1(ex)} ${f1(ey)}l${f1(Math.cos(a - 0.9) * len * 0.3 * sg)} ${f1(Math.sin(a - 0.9) * len * 0.3 * sg)}`
    }
  }
  return `<path d="${s}" stroke="currentColor" stroke-width=".8" stroke-linecap="round" fill="none" opacity="${op}"/>`
}

const SIGN: Record<Season, () => string> = {
  // A crystal low in the corner and a small one above it, frost needles climbing the edge
  winter: () => {
    let needles = ''
    for (let i = 0; i < 7; i++) needles += `M${2 + i * 1.6} ${ROW_PX}V${f1(ROW_PX - 8 + i * 1.1)}`
    return `${arms(9, ROW_PX - 8, 7, 3, 0.55)}${arms(21, 5, 3.4, 3, 0.45)}<path d="${needles}" stroke="currentColor" stroke-width=".8" stroke-linecap="round" fill="none" opacity=".35"/>`
  },
  // A sprig with two leaves and a five-petal blossom
  spring: () => {
    let bloom = ''
    for (let i = 0; i < 5; i++) {
      const a = (i * 2 * Math.PI) / 5
      bloom += `<circle cx="${f1(20 + Math.cos(a) * 2)}" cy="${f1(6 + Math.sin(a) * 2)}" r="1.5" opacity=".55"/>`
    }
    return `<path d="M5 ${ROW_PX - 1}C9 ${ROW_PX - 7} 13 ${ROW_PX - 10} 19 7" stroke="currentColor" stroke-width=".9" stroke-linecap="round" fill="none" opacity=".5"/><g opacity=".5" transform="translate(10 ${ROW_PX - 7}) rotate(-35) scale(.9)">${leaf}</g><g opacity=".5" transform="translate(14 ${ROW_PX - 10}) rotate(50) scale(.8)">${leaf}</g>${bloom}<circle cx="20" cy="6" r=".9" opacity=".8"/>`
  },
  // A small sun: a disc with eight short rays
  summer: () => {
    let rays = ''
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4
      rays += `M${f1(12 + Math.cos(a) * 5)} ${f1(8 + Math.sin(a) * 5)}L${f1(12 + Math.cos(a) * 7.2)} ${f1(8 + Math.sin(a) * 7.2)}`
    }
    return `<circle cx="12" cy="8" r="2.8" opacity=".55"/><path d="${rays}" stroke="currentColor" stroke-width=".9" stroke-linecap="round" fill="none" opacity=".5"/>`
  },
  // Two leaves on a short stem
  autumn: () =>
    `<path d="M6 ${ROW_PX - 1}C9 ${ROW_PX - 5} 12 ${ROW_PX - 8} 15 8" stroke="currentColor" stroke-width=".9" stroke-linecap="round" fill="none" opacity=".5"/><g opacity=".6" transform="translate(16 7) rotate(30) scale(1.5)">${leaf}</g><g opacity=".5" transform="translate(9 ${ROW_PX - 7}) rotate(-50) scale(1.1)">${leaf}</g>`,
}

const corner = (season: Season, mirrored: boolean) => {
  const body = SIGN[season]()
  const inner = mirrored ? `<g transform="translate(${CORNER_PX} 0) scale(-1 1)">${body}</g>` : body
  return wrap(season, CORNER_PX, ROW_PX, inner)
}

// The three layers of a season for a band `cells` wide
export function seasonLayers(season: Season, cells: number) {
  const f = field(season, cells)
  return { field: f.svg, fieldWidth: f.width, left: corner(season, false), right: corner(season, true), cornerWidth: CORNER_PX, height: ROW_PX }
}
