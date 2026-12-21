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
const CORNER_PX = 34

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

// Pale tints, one pair per season (light panel, dark panel): `color` of every drawing, and a second one for what
// has a colour of its own (the grass, the water, the deeper leaves), drawn by the classes `b` (fill) and `bs` (stroke)
const TINT: Record<Season, [string, string]> = {
  winter: ['#7f9db5', '#cfe3f3'],
  spring: ['#c98fa8', '#f0c4d4'],
  summer: ['#c9a227', '#f2dc8a'],
  autumn: ['#c27a3c', '#e8b07a'],
}
const TINT2: Record<Season, [string, string]> = {
  winter: ['#7f9db5', '#cfe3f3'],
  spring: ['#6aa86a', '#a6d8a6'],
  summer: ['#4fa3b0', '#9fdbe4'],
  autumn: ['#9a5a30', '#cf8e5c'],
}
const wrap = (season: Season, w: number, h: number, body: string) => {
  const [c, cd] = TINT[season]
  const [b, bd] = TINT2[season]
  const style = `svg{color:${c}}.b{fill:${b}}.bs{stroke:${b};fill:none}@media (prefers-color-scheme:dark){svg{color:${cd}}.b{fill:${bd}}.bs{stroke:${bd};fill:none}}`
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${f1(w)} ${f1(h)}" width="${f1(w)}" height="${f1(h)}" fill="currentColor" stroke="none"><style>${style}</style>${body}</svg>`
}

// ---- particles: drawn at the origin, then moved by a transform and, when they fall, by SMIL ----
const dot = (r: number) => `<circle r="${f1(r)}"/>`
const flake = (r: number) => `<g stroke="currentColor" stroke-width=".7" stroke-linecap="round" fill="none"><path d="M0 -${f1(r)}V${f1(r)}M-${f1(r * 0.87)} -${f1(r / 2)}L${f1(r * 0.87)} ${f1(r / 2)}M-${f1(r * 0.87)} ${f1(r / 2)}L${f1(r * 0.87)} -${f1(r / 2)}"/></g>`
const petal = '<ellipse rx="2.3" ry="1.2"/>'
const leaf = '<path d="M0 -2.6C2.2 -1 2.2 1.6 0 2.6C-2.2 1.6 -2.2 -1 0 -2.6Z"/>'
const glint = '<path d="M0 -2.4L.55 -.55L2.4 0L.55 .55L0 2.4L-.55 .55L-2.4 0L-.55 -.55Z"/>'

// One particle per `area` px² (at most `max`), moving `speed` px a second. The band's field is three rows tall,
// so its area is divided by `sparse` (3): the count stays that of one row, spread over the whole height, and the
// cap grows with it. `spin`: turns as it falls (petals, leaves). Summer's particles are glints that twinkle where
// they stand and motes that rise (the odd ones).
type Kind = { shape: (r: () => number, i: number) => string; opacity: [number, number]; area: number; max: number; speed: [number, number]; spin: boolean }
const KIND: Record<Season, Kind> = {
  winter: { shape: r => (r() < 0.25 ? flake(2.3 + r()) : dot(0.9 + r() * 0.9)), opacity: [0.3, 0.6], area: 540, max: 30, speed: [2, 3], spin: false },
  spring: { shape: () => petal, opacity: [0.4, 0.7], area: 1000, max: 8, speed: [2, 3.2], spin: true },
  summer: { shape: (r, i) => (i % 2 ? `<circle r="${f1(0.8 + r() * 0.7)}" class="b"/>` : glint), opacity: [0.35, 0.7], area: 1000, max: 8, speed: [1.6, 2.6], spin: false },
  autumn: { shape: (r, i) => `<g transform="scale(${f1(0.9 + r() * 0.7)})" class="${i % 2 ? 'b' : ''}">${leaf}</g>`, opacity: [0.4, 0.7], area: 1100, max: 8, speed: [2, 3.2], spin: true },
}

// The particles over a w by h field. They are spread evenly (one in each slice of the width, their phases a
// golden step apart), so they do not clump: the user found the first draft too dense in places.
function field(season: Season, w: number, h: number, sparse = 1) {
  const r = rng(season.length * 7919 + 17)
  const k = KIND[season]
  let body = ''
  const n = Math.max(2, Math.min(k.max * sparse, Math.round((w * h) / (k.area * sparse))))
  for (let i = 0; i < n; i++) {
    const x = 6 + ((i + 0.15 + r() * 0.7) / n) * (w - 12)
    const y = r() * h
    const op = k.opacity[0] + r() * (k.opacity[1] - k.opacity[0])
    const shape = k.shape(r, i)
    const rot = Math.floor(r() * 360)
    const phase = (i * 0.618 + r() * 0.2) % 1
    const speed = k.speed[0] + r() * (k.speed[1] - k.speed[0])
    const dur = Math.max(6, Math.round((h + 8) / speed))
    const sway = (r() - 0.5) * 16
    const begin = `-${Math.floor(phase * dur)}s`
    if (season === 'summer' && i % 2 === 0) {
      // a glint that comes and goes where it stands
      const tw = 4 + Math.floor(r() * 4)
      body += `<g transform="translate(${f1(x)} ${f1(y)}) scale(${f1(0.7 + r() * 0.5)})"><g opacity="${f1(op)}">${shape}<animate attributeName="opacity" values="${f1(op * 0.3)};${f1(op)};${f1(op * 0.3)}" dur="${tw}s" begin="-${Math.floor(phase * tw)}s" repeatCount="indefinite"/></g></g>`
    } else {
      // falls (rises, for summer's motes) over the whole height, swaying a little; petals and leaves tumble
      const [from, to] = season === 'summer' ? [h + 4, -4] : [-4, h + 4]
      const spin = k.spin
        ? `<animateTransform attributeName="transform" type="rotate" from="${rot}" to="${rot + (i % 2 ? 360 : -360)}" dur="${8 + Math.floor(r() * 6)}s" repeatCount="indefinite"/>`
        : ''
      body += `<g opacity="${f1(op)}" transform="translate(${f1(x)} 0)"><g transform="rotate(${rot})">${shape}${spin}</g><animateTransform attributeName="transform" type="translate" additive="sum" dur="${dur}s" begin="${begin}" repeatCount="indefinite" values="0 ${from};${f1(sway)} ${to}"/></g>`
    }
  }
  return { svg: wrap(season, w, h, body), width: w, height: h }
}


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

// ---- the ground: what lies on the bottom of the panel and grows with the context ----
// Winter: a snow drift. Spring: grass with small blossoms. Summer: water, the waves rising. Autumn: a heap of
// leaves. Its visible height goes from GROUND_MIN (some context) to GROUND_MAX (the window is full). The image
// reaches GROUND_PAD px lower than that: it is anchored to the bottom of a three-row box that runs below the
// panel, and the app clips what leaves the panel (the padding below the row is smaller than a row). Tune
// GROUND_PAD if the ground floats above the panel's bottom edge (raise it) or is cut (lower it).
export const GROUND_MIN = 2
export const GROUND_MAX = 16
export const GROUND_PAD = 7

// How full the ground is, 0 to 1: by the context's tokens, full at 400k (where the context icon turns red), as the
// user sees the chat grow; by the percent of the window only when the tokens are not known. (The percent alone
// gave a hand's breadth of snow at 300k in a 1M window.)
const GROUND_FULL_TOKENS = 400_000
export const groundFill = (ctx: { percent: number; tokens?: number }) => (ctx.tokens !== undefined ? ctx.tokens / GROUND_FULL_TOKENS : ctx.percent / 100)

export function ground(season: Season, w: number, fill: number | null) {
  if (fill === null || !(fill > 0)) return null
  // a square root: the first tens of thousands of tokens already show
  const vis = GROUND_MIN + Math.sqrt(Math.min(1, fill)) * (GROUND_MAX - GROUND_MIN)
  const h = Math.round((vis + GROUND_PAD) * 10) / 10
  const r = rng(4242 + season.length)
  const [a, b, c, d] = [r() * 6.28, r() * 6.28, r() * 6.28, r() * 6.28]
  // Where the panel's floor is in the image: whatever lies there stands on it and goes to nothing toward both
  // ends, so it does not end in a hard cut at the panel's corners (the user's screenshot of 0.63.0)
  const floor = h - GROUND_PAD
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
  let body = ''
  if (season === 'winter') {
    body = `<path d="${layer(back)}" opacity=".28"/><path d="${layer(front)}" opacity=".5"/>`
  } else if (season === 'autumn') {
    // two heaps and leaves lying on them, turned every way, in two colours
    body = `<path class="b" d="${layer(back)}" opacity=".22"/><path d="${layer(front)}" opacity=".3"/>`
    for (let x = 10; x < w - 10; x += 14 + Math.floor(r() * 10)) {
      const top = front(x)
      if (top < 1.5) continue
      const y = floor - top * (0.2 + r() * 0.75)
      body += `<g class="${r() < 0.5 ? 'b' : ''}" opacity="${f1(0.55 + r() * 0.3)}" transform="translate(${x} ${f1(y)}) rotate(${Math.floor(r() * 360)}) scale(${f1(0.8 + r() * 0.8)})">${leaf}</g>`
    }
  } else if (season === 'spring') {
    // grass: blades of every length, bending a little, and a blossom on the tip of some
    body = `<path class="b" d="${layer(x => back(x) * 0.35)}" opacity=".3"/>`
    let blades = ''
    let blooms = ''
    for (let x = 1; x < w; x += 3 + Math.floor(r() * 3)) {
      const len = front(x) * (0.55 + r() * 0.6)
      if (len < 1) continue
      const sway = (r() - 0.5) * 5
      blades += `M${x} ${f1(h)}L${x} ${f1(floor)}Q${f1(x + sway * 0.4)} ${f1(floor - len * 0.6)} ${f1(x + sway)} ${f1(floor - len)}`
      if (len > 7 && r() < 0.16) blooms += `<circle cx="${f1(x + sway)}" cy="${f1(floor - len)}" r="${f1(1.2 + r() * 0.5)}" opacity=".85"/>`
    }
    body += `<path class="bs" d="${blades}" stroke-width="1.1" stroke-linecap="round" opacity=".6"/>${blooms}`
  } else {
    // summer: water, two waves, the near one livelier; the level rises with the context
    const wave = (amp: number, len: number, p: number, k: number) => (x: number) => Math.min(vis, Math.max(0, vis * k * taper(x, edge) + amp * Math.sin(x / len + p) * taper(x, edge * 0.8)))
    body = `<path class="b" d="${layer(wave(1.2, 13, a, 1))}" opacity=".3"/><path class="b" d="${layer(wave(1.8, 9, b, 0.78))}" opacity=".5"/>`
  }
  return { svg: wrap(season, w, h, body), width: w, height: h }
}

// Rows of the band's own height the seasonal box spans (one above the row, the row, one below): it reaches the
// panel's padding, which the row alone does not. The app clips what goes past the panel.
export const PANEL_ROWS = 3
const FIELD_PX = ROW_PX * PANEL_ROWS

// The layers of a season for a band `cells` wide; `fill` (0 to 1) is how full the ground is
export function seasonLayers(season: Season, cells: number, fill: number | null = null) {
  const w = Math.round(cells * CELL_PX)
  const f = field(season, w, FIELD_PX, PANEL_ROWS)
  return {
    field: f.svg, fieldWidth: f.width, fieldHeight: f.height,
    ground: ground(season, w, fill),
    left: corner(season, false), right: corner(season, true), cornerWidth: CORNER_PX, height: ROW_PX,
  }
}
