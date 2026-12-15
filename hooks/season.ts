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

// One row of the band is about this tall; a cell is about 8 px wide (the first draft used 6.2, and the snow covered only the left two thirds of the band: the user, 2026-12-16)
export const ROW_PX = 18
export const CELL_PX = 8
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

// One particle per `area` px² (at most `max`), falling `speed` px a second. A larger field (the side pane) is
// sparser still: its area is divided by `sparse`, and it may hold three times as many.
type Kind = { shape: (r: () => number) => string; fall: boolean; opacity: [number, number]; area: number; max: number; speed: [number, number] }
const KIND: Record<Season, Kind> = {
  winter: { shape: r => (r() < 0.25 ? flake(2.3 + r()) : dot(0.9 + r() * 0.9)), fall: true, opacity: [0.3, 0.6], area: 540, max: 30, speed: [2, 3] },
  spring: { shape: () => petal, fall: true, opacity: [0.35, 0.55], area: 2700, max: 14, speed: [2, 3] },
  summer: { shape: () => glint, fall: false, opacity: [0.3, 0.6], area: 3400, max: 14, speed: [2, 3] },
  autumn: { shape: () => leaf, fall: true, opacity: [0.35, 0.6], area: 3100, max: 14, speed: [2, 3] },
}
const PANE_SPARSE = 12

// The particles over a w by h field. They are spread evenly (one in each slice of the width, their phases a
// golden step apart), so they do not clump: the user found the first draft too dense in places.
function field(season: Season, w: number, h: number, sparse = 1) {
  const r = rng(season.length * 7919 + 17)
  const k = KIND[season]
  let body = ''
  const n = Math.max(2, Math.min(k.max * (sparse > 1 ? 3 : 1), Math.round((w * h) / (k.area * sparse))))
  for (let i = 0; i < n; i++) {
    const x = 6 + ((i + 0.15 + r() * 0.7) / n) * (w - 12)
    const y = r() * h
    const op = k.opacity[0] + r() * (k.opacity[1] - k.opacity[0])
    const shape = k.shape(r)
    const rot = Math.floor(r() * 360)
    const phase = (i * 0.618 + r() * 0.2) % 1
    if (k.fall) {
      const speed = k.speed[0] + r() * (k.speed[1] - k.speed[0])
      const dur = Math.max(6, Math.round((h + 8) / speed))
      const drift = (r() - 0.5) * 14
      body += `<g opacity="${f1(op)}" transform="translate(${f1(x)} 0)"><g transform="rotate(${rot})">${shape}</g><animateTransform attributeName="transform" type="translate" additive="sum" dur="${dur}s" begin="-${Math.floor(phase * dur)}s" repeatCount="indefinite" values="0 -4;${f1(drift)} ${h + 4}" /></g>`
    } else {
      // Summer: a glint that comes and goes where it stands
      const dur = 4 + Math.floor(r() * 4)
      body += `<g transform="translate(${f1(x)} ${f1(y)}) scale(${f1(0.7 + r() * 0.5)})"><g opacity="${f1(op)}">${shape}<animate attributeName="opacity" values="${f1(op * 0.3)};${f1(op)};${f1(op * 0.3)}" dur="${dur}s" begin="-${Math.floor(phase * dur)}s" repeatCount="indefinite"/></g></g>`
    }
  }
  return { svg: wrap(season, w, h, body), width: w, height: h }
}

// The same drawing over a whole side pane (w by h px), sparser
export const seasonField = (season: Season, w: number, h: number) => field(season, Math.round(w), Math.round(h), PANE_SPARSE)

// ---- signs at the corners (drawn for the left end; the right end gets the mirrored copy); winter has none ----

const SIGN: Record<Season, () => string> = {
  // Winter has no sign: snow only (the user: frost fringe and crystals read as clutter and as a thermometer)
  winter: () => '',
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
  if (season === 'winter') return ''
  const body = SIGN[season]()
  const inner = mirrored ? `<g transform="translate(${CORNER_PX} 0) scale(-1 1)">${body}</g>` : body
  return wrap(season, CORNER_PX, ROW_PX, inner)
}

// ---- the drift: winter's snow that lies on the bottom of the panel and grows with the context ----
// Its visible height goes from DRIFT_MIN (some context) to DRIFT_MAX (the window is full). The image reaches
// DRIFT_PAD px lower than that: it is anchored to the bottom of a three-row box that runs below the panel, and the
// app clips what leaves the panel (the padding below the row is smaller than a row). Tune DRIFT_PAD if the
// drift floats above the panel's bottom edge (raise it) or is cut (lower it).
export const DRIFT_MIN = 2
export const DRIFT_MAX = 16
export const DRIFT_PAD = 7

// How full the snow heap is, 0 to 1: by the context's tokens, full at 400k (where the context icon turns red), as the
// user sees the chat grow; by the percent of the window only when the tokens are not known. (The percent alone
// gave a hand's breadth of snow at 300k in a 1M window.)
export const DRIFT_FULL_TOKENS = 400_000
export const driftFill = (ctx: { percent: number; tokens?: number }) => (ctx.tokens !== undefined ? ctx.tokens / DRIFT_FULL_TOKENS : ctx.percent / 100)

export function drift(season: Season, w: number, fill: number | null) {
  if (season !== 'winter' || fill === null || !(fill > 0)) return null
  // a square root: the first tens of thousands of tokens already show
  const vis = DRIFT_MIN + Math.sqrt(Math.min(1, fill)) * (DRIFT_MAX - DRIFT_MIN)
  const h = Math.round((vis + DRIFT_PAD) * 10) / 10
  const r = rng(4242)
  const [a, b, c, d] = [r() * 6.28, r() * 6.28, r() * 6.28, r() * 6.28]
  // Where the panel's floor is in the image: the heap stands on it and goes to nothing toward both ends, so the
  // drift does not end in a hard cut at the panel's corners (the user's screenshot of 0.63.0)
  const floor = h - DRIFT_PAD
  const edge = Math.min(120, w * 0.22)
  const taper = (x: number, reach: number) => {
    const t = Math.max(0, Math.min(1, Math.min(x, w - x) / reach))
    return t * t * (3 - 2 * t)
  }
  // smooth hummocks: two slow sines, seeded
  const hump = (x: number, p: number, q: number) => 0.72 + 0.28 * (0.5 + 0.3 * Math.sin(x / 41 + p) + 0.2 * Math.sin(x / 97 + q))
  const layer = (height: (x: number) => number) => {
    let top = ''
    for (let x = 0; x <= w; x += 6) top += `L${x} ${f1(floor - height(x))}`
    top += `L${w} ${f1(floor - height(w))}`
    return `M0 ${f1(h)}${top}L${w} ${f1(h)}Z`
  }
  const back = (x: number) => vis * taper(x, edge * 1.15) * hump(x, a, b)
  const front = (x: number) => vis * 0.8 * taper(x, edge) * hump(x, c, d)
  const body = `<path d="${layer(back)}" opacity=".28"/><path d="${layer(front)}" opacity=".5"/>`
  return { svg: wrap(season, w, h, body), width: w, height: h }
}

// Rows of the band's own height the seasonal box spans (one above the row, the row, one below): it reaches the
// panel's padding, which the row alone does not. The app clips what goes past the panel.
export const PANEL_ROWS = 3
export const FIELD_PX = ROW_PX * PANEL_ROWS

// The layers of a season for a band `cells` wide; `fill` (0 to 1) is how full the snow heap is (the drift)
export function seasonLayers(season: Season, cells: number, fill: number | null = null) {
  const w = Math.round(cells * CELL_PX)
  const f = field(season, w, FIELD_PX, PANEL_ROWS)
  return {
    field: f.svg, fieldWidth: f.width, fieldHeight: f.height,
    drift: drift(season, w, fill),
    left: corner(season, false), right: corner(season, true), cornerWidth: CORNER_PX, height: ROW_PX,
  }
}
