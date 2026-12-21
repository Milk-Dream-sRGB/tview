// The milk carton (beta): a small pixel mascot that lives on the band's top edge and walks along its whole width.
// Pure, no `$`. One image with SMIL animation, drawn in a frame that plays it (`isInteractive`, like the snow):
// the engine does nothing per frame, the markup is the same at every redraw and is kept per width, so it costs
// nothing while the band redraws. It lies in its own rows ABOVE the panel, never over a number.

import { CELL_PX, ROW_PX } from './season'

// Rows of the band's own height the mascot's strip takes: constant, so the foot of the chat does not move
export const MASCOT_ROWS = 2
export const MASCOT_MIN_CELLS = 24

const U = 2 // one pixel of the drawing
const H = MASCOT_ROWS * ROW_PX
const HALF = 10 // half of the carton's width

// The carton: o outline, W milk white, s shade, k ink, b blue label, w white drop on the label
const PALETTE: Record<string, string> = { o: '#6f819f', W: '#f7f9fc', s: '#dbe3ef', k: '#2b3548', b: '#5c8ee0', w: '#ffffff' }
const SPRITE = [
  '...oooo...',
  '..oWWWWo..',
  '.oWWWWsso.',
  'oooooooooo',
  'oWWWWWWWWo',
  'oWWkWWkWWo',
  'oWWkWWkWWo',
  'oWWWWWWWWo',
  'oWWWkkWWWo',
  'obbbbbbbbo',
  'obbbwwbbbo',
  'obbbbbbbbo',
  'oWWWWWWWWo',
  'oooooooooo',
  '.oo....oo.',
]
const ROWS = SPRITE.length

const f = (v: number) => String(Math.round(v * 100) / 100)
// A rectangle of the sprite grid: column and row of its corner, size in pixels, the feet at y = 0
const px = (c: number, r: number, w: number, h: number, fill: string) =>
  `<rect x="${f((c - 5) * U)}" y="${f((r - ROWS) * U)}" width="${f(w * U)}" height="${f(h * U)}" fill="${fill}"/>`

function body() {
  const out: string[] = []
  SPRITE.forEach((line, r) => {
    let c = 0
    while (c < line.length) {
      const ch = line[c] as string
      let e = c
      while (e < line.length && line[e] === ch) e++
      if (ch !== '.') out.push(px(c, r, e - c, 1, PALETTE[ch] as string))
      c = e
    }
  })
  return out.join('')
}

type Pt = [number, string]
type Span = [number, number]

// A SMIL animation over the whole loop: `pts` are (second, value) in order, the first at 0 and the last at the loop's end
function smil(attr: string, type: string | null, pts: Pt[], total: number, discrete = false) {
  const kt = pts.map(p => f(Math.min(1, p[0] / total))).join(';')
  const vs = pts.map(p => p[1]).join(';')
  return `<animate${type ? 'Transform' : ''} attributeName="${attr}"${type ? ` type="${type}"` : ''} values="${vs}" keyTimes="${kt}" dur="${f(total)}s" repeatCount="indefinite"${discrete ? ' calcMode="discrete"' : ''}/>`
}
const put = (arr: Pt[], t: number, v: string) => {
  const last = arr[arr.length - 1]
  if (last && last[0] === t) last[1] = v
  else arr.push([t, v])
}
// Visible in these spans only (the group starts hidden)
function shownIn(spans: Span[], total: number) {
  const pts: Pt[] = [[0, '0']]
  for (const [a, b] of spans) {
    put(pts, a, '1')
    put(pts, Math.min(b, total), '0')
  }
  put(pts, total, '0')
  return smil('opacity', null, pts, total, true)
}

// The behaviours, in order; `x` is a fraction of the walk's length. The loop ends where it began, facing the same way.
type Act =
  | { k: 'walk'; to: number; speed: number }
  | { k: 'look' | 'sleep' | 'dance' | 'spill' | 'wake' | 'hop' | 'peek'; d: number }
const SCRIPT: Act[] = [
  { k: 'walk', to: 0.3, speed: 26 },
  { k: 'look', d: 3.6 },
  { k: 'hop', d: 2.4 },
  { k: 'walk', to: 0.62, speed: 26 },
  { k: 'spill', d: 4.2 },
  { k: 'walk', to: 0.92, speed: 70 },
  { k: 'dance', d: 4.4 },
  { k: 'walk', to: 0.74, speed: 26 },
  { k: 'sleep', d: 9 },
  { k: 'wake', d: 1.6 },
  { k: 'walk', to: 0.04, speed: 80 },
  { k: 'peek', d: 3 },
  { k: 'walk', to: 0.3, speed: 26 },
  { k: 'hop', d: 2.4 },
  { k: 'walk', to: 0.5, speed: 26 },
  { k: 'look', d: 3.6 },
]

const TURN = 0.25
const HEART = [[1, 0], [3, 0], [0, 1], [1, 1], [2, 1], [3, 1], [4, 1], [0, 2], [1, 2], [2, 2], [3, 2], [4, 2], [1, 3], [2, 3], [3, 3], [2, 4]] as const

export type MascotMode = 'on' | 'off'
export const parseMascotMode = (w: unknown): MascotMode | null => (w === 'on' || w === 'off' ? w : null)

const cache = new Map<number, string>()

// The strip's image for a band `cells` wide
export function mascotSvg(cells: number): string {
  const w = Math.max(60, Math.round(cells * CELL_PX))
  const hit = cache.get(w)
  if (hit) return hit
  const lo = HALF + 2
  const hi = w - HALF - 2
  const xAt = (fr: number) => lo + (hi - lo) * fr

  const pos: Pt[] = []
  const rot: Pt[] = []
  const scl: Pt[] = []
  const blinkOff: Span[] = []
  const sleepS: Span[] = []
  const happyS: Span[] = []
  const heartS: Span[] = []
  const bangS: Span[] = []
  const drops: { t: number; x: number }[] = []

  let t = 0
  let x = xAt(0.5)
  let dir = 1
  const P = (tt: number, xx: number, y = 0) => put(pos, tt, `${f(xx)} ${f(H + y)}`)
  const R = (tt: number, a: number) => put(rot, tt, `${f(a)} 0 0`)
  const S = (tt: number, d: number, sy = 1) => put(scl, tt, `${d} ${f(sy)}`)
  P(0, x); R(0, 0); S(0, 1)

  const turnTo = (nd: number) => {
    if (nd === dir) return
    S(t, dir); S(t + TURN, nd)
    dir = nd
    t += TURN
    P(t, x)
  }
  // Hops in place: n of them, h pixels high, one every `every` seconds
  const hops = (n: number, h: number, every: number, lean = 0) => {
    for (let i = 0; i < n; i++) {
      P(t, x); P(t + every / 2, x, -h); P(t + every, x)
      if (lean) { R(t, 0); R(t + every / 2, i % 2 ? lean : -lean); R(t + every, 0) }
      t += every
    }
  }

  for (const a of SCRIPT) {
    if (a.k === 'walk') {
      const x1 = xAt(a.to)
      if (Math.abs(x1 - x) < 1) continue
      turnTo(x1 > x ? 1 : -1)
      const run = a.speed > 50
      const step = run ? 0.34 : 0.62
      const n = Math.max(1, Math.round(Math.abs(x1 - x) / a.speed / step))
      const d = n * step
      const x0 = x
      R(t, 0)
      for (let i = 0; i < n; i++) {
        const ta = t + i * step
        P(ta, x0 + ((x1 - x0) * i) / n)
        P(ta + step / 2, x0 + ((x1 - x0) * (i + 0.5)) / n, run ? -4 : -2)
        R(ta + step / 2, (i % 2 ? 1 : -1) * (run ? 7 : 4))
        R(ta + step, 0)
      }
      t += d
      x = x1
      P(t, x); R(t, 0)
    } else if (a.k === 'look') {
      // Stands, looks to one side, then to the other, then back
      const t0 = t
      S(t, dir)
      S(t0 + 0.8, dir); S(t0 + 1.05, -dir)
      S(t0 + 2.0, -dir); S(t0 + 2.25, dir)
      S(t0 + a.d, dir)
      P(t, x); t += a.d; P(t, x)
    } else if (a.k === 'hop') {
      happyS.push([t, t + a.d])
      hops(Math.round(a.d / 0.8), 6, 0.8)
    } else if (a.k === 'dance') {
      happyS.push([t, t + a.d]); heartS.push([t, t + a.d]); blinkOff.push([t, t + a.d])
      hops(Math.round(a.d / 0.55), 4, 0.55, 9)
    } else if (a.k === 'sleep') {
      const t0 = t
      sleepS.push([t0, t0 + a.d]); blinkOff.push([t0, t0 + a.d])
      for (let i = 0; i * 1.5 < a.d; i++) { S(t0 + i * 1.5, dir, 1); S(t0 + i * 1.5 + 0.75, dir, 0.94) }
      S(t0 + a.d, dir, 1)
      R(t0, 0); R(t0 + 0.6, -4); R(t0 + a.d - 0.4, -4); R(t0 + a.d, 0)
      P(t, x); t += a.d; P(t, x)
    } else if (a.k === 'wake') {
      bangS.push([t, t + a.d])
      hops(2, 7, 0.8)
    } else if (a.k === 'spill') {
      // Tips over the way it faces and lets three drops fall
      const t0 = t
      R(t0, 0); R(t0 + 0.5, -14 * dir); R(t0 + a.d - 0.6, -14 * dir); R(t0 + a.d, 0)
      for (const dt of [0.9, 1.8, 2.7]) drops.push({ t: t0 + dt, x: x + dir * -14 })
      P(t, x); t += a.d; P(t, x)
    } else if (a.k === 'peek') {
      // Sits at the edge, half hidden, and looks out
      happyS.push([t + 1, t + a.d])
      R(t, 0); R(t + 0.4, 8); R(t + a.d - 0.4, 8); R(t + a.d, 0)
      P(t, x); t += a.d; P(t, x)
    }
  }
  // Back to the start of the loop
  const total = Math.max(t, 10)
  put(pos, total, pos[0]?.[1] as string)
  put(rot, total, '0 0 0')
  put(scl, total, '1 1')

  // A blink every few seconds, except while asleep or dancing
  const blinks: Span[] = []
  for (let bt = 2.2; bt < total; bt += 3.7) {
    if (!blinkOff.some(([a, b]) => bt >= a && bt <= b)) blinks.push([bt, bt + 0.16])
  }
  // The z's of the sleep: one, two, three, then start over
  const zs: Span[][] = [[], [], []]
  for (const [a, b] of sleepS) {
    for (let zt = a; zt < b; zt += 2.4) {
      zs.forEach((z, i) => z.push([zt + i * 0.6, Math.min(b, zt + 2.4)]))
    }
  }
  // Hearts take turns while it dances
  const hearts: Span[][] = [[], []]
  for (const [a, b] of heartS) {
    for (let ht = a, i = 0; ht < b; ht += 0.55, i++) hearts[i % 2]?.push([ht, Math.min(b, ht + 0.55)])
  }

  const blink = px(3, 5, 1, 1, PALETTE.W as string) + px(6, 5, 1, 1, PALETTE.W as string)
  const closed = blink + px(3, 6, 1, 1, PALETTE.W as string) + px(6, 6, 1, 1, PALETTE.W as string)
    + px(2, 6, 2, 1, PALETTE.k as string) + px(6, 6, 2, 1, PALETTE.k as string)
  const smile = px(4, 8, 2, 1, PALETTE.W as string) + px(3, 7, 1, 1, PALETTE.k as string) + px(6, 7, 1, 1, PALETTE.k as string) + px(3, 8, 4, 1, PALETTE.k as string)

  const heart = (dx: number, dy: number) => HEART.map(([c, r]) => `<rect x="${f(dx + (c ?? 0) * 1.5)}" y="${f(dy + (r ?? 0) * 1.5)}" width="1.5" height="1.5" fill="#f08aa8"/>`).join('')
  const zed = (dx: number, dy: number, s: number) => `<path d="M${f(dx)} ${f(dy)}h${f(3 * s)}l${f(-3 * s)} ${f(3 * s)}h${f(3 * s)}" fill="none" stroke="#8aa0c0" stroke-width="1.2"/>`
  const bang = `<rect x="14" y="-34" width="2.4" height="8" fill="#e8715f"/><rect x="14" y="-24" width="2.4" height="2.4" fill="#e8715f"/>`

  const overlay = (spans: Span[], inner: string) => spans.length ? `<g opacity="0">${shownIn(spans, total)}${inner}</g>` : ''
  const dropEls = drops.map(d => {
    const xs = f(d.x)
    const pts: Pt[] = [[0, `${xs} ${f(H - 26)}`], [d.t, `${xs} ${f(H - 26)}`], [d.t + 0.7, `${xs} ${f(H - 2)}`], [total, `${xs} ${f(H - 2)}`]]
    return `<g opacity="0">${shownIn([[d.t, d.t + 0.7]], total)}<g>${smil('transform', 'translate', pts, total)}<rect x="-1.5" y="-4" width="3" height="4" fill="#f7f9fc" stroke="#6f819f" stroke-width=".8"/></g></g>`
  }).join('')

  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${H}" width="${w}" height="${H}">` +
    `<g>${smil('transform', 'translate', pos, total)}` +
    `<g>${smil('transform', 'rotate', rot, total)}` +
    `<g>${smil('transform', 'scale', scl, total)}${body()}` +
    overlay(blinks, blink) + overlay(sleepS, closed) + overlay(happyS, smile) +
    `</g></g>` +
    overlay(hearts[0] as Span[], heart(-24, -34)) + overlay(hearts[1] as Span[], heart(16, -30)) +
    overlay(zs[0] as Span[], zed(13, -22, 2)) + overlay(zs[1] as Span[], zed(17, -29, 2.6)) + overlay(zs[2] as Span[], zed(22, -36, 3.2)) +
    overlay(bangS, bang) +
    `</g>${dropEls}</svg>`
  cache.set(w, svg)
  if (cache.size > 8) cache.delete(cache.keys().next().value as number)
  return svg
}

export const mascotSize = (cells: number) => ({ width: Math.max(60, Math.round(cells * CELL_PX)), height: H })
