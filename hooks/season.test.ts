import { test, expect } from 'claude-code/testing'

import { DRIFT_MAX, DRIFT_PAD, DRIFT_MIN, SEASONS, activeSeason, drift, driftFill, parseSeasonMode, seasonField, seasonLayers, seasonOf } from './season'

test('seasonOf: the calendar seasons by whole months, December to February is winter', () => {
  const at = (m: number, d = 15) => seasonOf(new Date(2026, m, d))
  expect([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map(m => at(m))).toEqual([
    'winter', 'winter', 'spring', 'spring', 'spring', 'summer', 'summer', 'summer', 'autumn', 'autumn', 'autumn', 'winter',
  ])
  expect(seasonOf(new Date(2026, 11, 1))).toBe('winter')
  expect(seasonOf(new Date(2027, 1, 28))).toBe('winter')
  expect(seasonOf(new Date(2027, 2, 1))).toBe('spring')
  expect(seasonOf(new Date(2026, 4, 31))).toBe('spring')
  expect(seasonOf(new Date(2026, 5, 1))).toBe('summer')
  expect(seasonOf(new Date(2026, 7, 31))).toBe('summer')
  expect(seasonOf(new Date(2026, 8, 1))).toBe('autumn')
  expect(seasonOf(new Date(2026, 10, 30))).toBe('autumn')
})

test('activeSeason: auto follows the date, off draws nothing, a named season is a preview', () => {
  const dec = new Date(2026, 11, 16)
  expect(activeSeason('auto', dec)).toBe('winter')
  expect(activeSeason('off', dec)).toBeNull()
  expect(activeSeason('summer', dec)).toBe('summer')
})

test('parseSeasonMode: only the known words', () => {
  for (const w of ['auto', 'off', ...SEASONS]) expect(parseSeasonMode(w)).toBe(w)
  expect(parseSeasonMode('snow')).toBeNull()
  expect(parseSeasonMode(undefined)).toBeNull()
})

test('seasonLayers: every season makes well-formed images (winter only the snow field) that follow the scheme and stay small', () => {
  for (const s of SEASONS) {
    const l = seasonLayers(s, 100)
    for (const svg of [l.field, l.left, l.right].filter(Boolean)) {
      expect(svg.startsWith('<svg ')).toBe(true)
      expect(svg.endsWith('</svg>')).toBe(true)
      expect(svg).toContain('prefers-color-scheme:dark')
      expect(svg).not.toContain('NaN')
      expect(svg.length < 20_000).toBe(true)
    }
    expect(l.fieldWidth).toBe(Math.round(100 * 8))
  }
})

test('seasonLayers: the drawing is the same at every redraw; winter is snow only (no frost, no corner signs) and it falls', () => {
  expect(seasonLayers('winter', 120).field).toBe(seasonLayers('winter', 120).field)
  const w = seasonLayers('winter', 120).field
  expect(w).toContain('animateTransform')
  expect(w).not.toContain('stroke-width=".8" stroke-linecap="round" opacity')
  expect(seasonLayers('winter', 120).left).toBe('')
  expect(seasonLayers('winter', 120).right).toBe('')
  expect(seasonLayers('spring', 120).left).not.toBe('')
  // summer's glints stay where they are
  expect(seasonLayers('summer', 120).field).not.toContain('animateTransform')
})

test('seasonLayers: a narrow band still gets a few particles, a wide winter band is snowy but capped, the others stay sparse', () => {
  const count = (svg: string) => (svg.match(/<animateTransform/g) ?? []).length
  expect(count(seasonLayers('winter', 20).field)).toBeGreaterThanOrEqual(2)
  expect(count(seasonLayers('winter', 100).field)).toBeGreaterThan(20)
  expect(count(seasonLayers('winter', 2000).field)).toBeLessThanOrEqual(90)
  expect(count(seasonLayers('spring', 400).field)).toBeLessThanOrEqual(25)
})

test('seasonField: the side pane gets snow over its whole area, sparser than the band, spread out and slow', () => {
  const f = seasonField('winter', 560, 900)
  const n = (f.svg.match(/<animateTransform/g) ?? []).length
  expect(f.width).toBe(560)
  expect(f.height).toBe(900)
  expect(n).toBeGreaterThan(50)
  expect(n).toBeLessThanOrEqual(90)
  // no more than twice the even share of flakes in any tenth of the width: nothing clumps
  const xs = [...f.svg.matchAll(/transform="translate\(([\d.]+) 0\)"/g)].map(m => Number(m[1]))
  const slice = new Array<number>(10).fill(0)
  for (const x of xs) slice[Math.min(9, Math.floor((x / 560) * 10))]!++
  expect(Math.max(...slice)).toBeLessThanOrEqual(Math.ceil(n / 10) * 2)
  // slow: a fall over the pane takes minutes, not seconds
  const durs = [...f.svg.matchAll(/dur="(\d+)s"/g)].map(m => Number(m[1]))
  expect(Math.min(...durs)).toBeGreaterThan(200)
})

test('drift: only in winter and only with some context, growing with it (quickly at first), inside its limits', () => {
  expect(drift('winter', 800, null)).toBeNull()
  expect(drift('winter', 800, 0)).toBeNull()
  for (const s of ['spring', 'summer', 'autumn'] as const) expect(drift(s, 800, 0.5)).toBeNull()
  const at = (f: number) => drift('winter', 800, f)?.height ?? 0
  expect(at(0.01)).toBeGreaterThanOrEqual(DRIFT_MIN + DRIFT_PAD)
  expect(at(0.2)).toBeGreaterThan(at(0.01))
  expect(at(0.6)).toBeGreaterThan(at(0.2))
  expect(at(1)).toBeLessThanOrEqual(DRIFT_MAX + DRIFT_PAD)
  expect(at(2.5)).toBe(at(1))
  // 300k tokens of a 1M window (30%) must show most of the heap: the percent alone gave a hand's breadth
  const visible = (f: number) => at(f) - DRIFT_PAD
  expect(visible(driftFill({ percent: 30, tokens: 300_000 }))).toBeGreaterThan(0.8 * DRIFT_MAX)
  expect(Math.round(driftFill({ percent: 30 }) * 100)).toBe(30)
  const d = drift('winter', 800, 0.4)
  expect(d?.svg).not.toContain('NaN')
  expect(d?.svg.startsWith('<svg ')).toBe(true)
})
test('seasonLayers: the band box is three rows tall and carries the drift only in winter, by the context', () => {
  const w = seasonLayers('winter', 100, 0.4)
  expect(w.fieldHeight).toBe(54)
  expect(w.drift).not.toBeNull()
  expect(seasonLayers('winter', 100).drift).toBeNull()
  expect(seasonLayers('spring', 100, 0.4).drift).toBeNull()
})

test('drift: the heap goes to nothing at both ends, on the floor of the panel, so it ends without a cut', () => {
  const d = drift('winter', 800, 0.8)!
  const floor = d.height - DRIFT_PAD
  const ys = (svg: string) => [...svg.matchAll(/L(\d+) ([\d.]+)/g)].map(m => [Number(m[1]), Number(m[2])] as const)
  const pts = ys(d.svg.split('<path')[2]!)
  const first = pts.find(p => p[0] === 0)!
  const last = pts.find(p => p[0] === 800)!
  expect(Math.abs(first[1] - floor)).toBeLessThan(0.11)
  expect(Math.abs(last[1] - floor)).toBeLessThan(0.11)
  // in the middle it stands tall, and nothing rises above the image's top
  const mid = pts.find(p => p[0] >= 396)!
  expect(floor - mid[1]).toBeGreaterThan(0.4 * floor)
  expect(Math.min(...pts.map(p => p[1]))).toBeGreaterThanOrEqual(0)
})
