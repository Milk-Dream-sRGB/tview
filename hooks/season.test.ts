import { test, expect } from 'claude-code/testing'

import { GROUND_MAX, GROUND_PAD, GROUND_MIN, SEASONS, activeSeason, ground, groundFill, parseSeasonMode, seasonLayers, seasonOf } from './season'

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
  // summer's glints twinkle where they stand (animate), its motes rise; autumn's leaves and spring's petals tumble
  expect(seasonLayers('summer', 120).field).toContain('<animate ')
  expect(seasonLayers('summer', 120).field).toContain('animateTransform')
  for (const s of ['spring', 'autumn'] as const) expect(seasonLayers(s, 120).field).toContain('type="rotate"')
  expect(seasonLayers('winter', 120).field).not.toContain('type="rotate"')
})

test('seasonLayers: a narrow band still gets a few particles, a wide winter band is snowy but capped, the others stay sparse', () => {
  const count = (svg: string) => (svg.match(/type="translate"/g) ?? []).length
  expect(count(seasonLayers('winter', 20).field)).toBeGreaterThanOrEqual(2)
  expect(count(seasonLayers('winter', 100).field)).toBeGreaterThan(20)
  expect(count(seasonLayers('winter', 2000).field)).toBeLessThanOrEqual(90)
  expect(count(seasonLayers('spring', 400).field)).toBeLessThanOrEqual(25)
})

test('ground: every season has one, with some context, growing with it (quickly at first), inside its limits', () => {
  expect(ground('winter', 800, null)).toBeNull()
  expect(ground('winter', 800, 0)).toBeNull()
  for (const s of SEASONS) expect(ground(s, 800, 0)).toBeNull()
  const at = (f: number) => ground('winter', 800, f)?.height ?? 0
  expect(at(0.01)).toBeGreaterThanOrEqual(GROUND_MIN + GROUND_PAD)
  expect(at(0.2)).toBeGreaterThan(at(0.01))
  expect(at(0.6)).toBeGreaterThan(at(0.2))
  expect(at(1)).toBeLessThanOrEqual(GROUND_MAX + GROUND_PAD)
  expect(at(2.5)).toBe(at(1))
  // 300k tokens of a 1M window (30%) must show most of the heap: the percent alone gave a hand's breadth
  const visible = (f: number) => at(f) - GROUND_PAD
  expect(visible(groundFill({ percent: 30, tokens: 300_000 }))).toBeGreaterThan(0.8 * GROUND_MAX)
  expect(Math.round(groundFill({ percent: 30 }) * 100)).toBe(30)
  const d = ground('winter', 800, 0.4)
  expect(d?.svg).not.toContain('NaN')
  expect(d?.svg.startsWith('<svg ')).toBe(true)
})
test('seasonLayers: the band box is three rows tall and carries the ground in every season, by the context', () => {
  const w = seasonLayers('winter', 100, 0.4)
  expect(w.fieldHeight).toBe(54)
  expect(w.ground).not.toBeNull()
  expect(seasonLayers('winter', 100).ground).toBeNull()
  for (const s of SEASONS) expect(seasonLayers(s, 100, 0.4).ground).not.toBeNull()
})

test('ground (winter): the heap goes to nothing at both ends, on the floor of the panel, so it ends without a cut', () => {
  const d = ground('winter', 800, 0.8)!
  const floor = d.height - GROUND_PAD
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

test('ground: spring has grass and blossoms, summer water, autumn leaves; each grows with the context and is well-formed', () => {
  for (const s of ['spring', 'summer', 'autumn'] as const) {
    const g = ground(s, 800, 0.7)!
    expect(g.svg).not.toContain('NaN')
    expect(g.svg.length < 40_000).toBe(true)
    expect(g.svg).toContain('class="b')
    expect(ground(s, 800, 1)!.height).toBeGreaterThan(ground(s, 800, 0.05)!.height)
    // nothing above the image's top
    const outline = g.svg.replaceAll('M0 -2.6C2.2 -1 2.2 1.6 0 2.6C-2.2 1.6 -2.2 -1 0 -2.6Z', '')
    const ys = [...outline.matchAll(/[LMQ ](-?\d+(?:\.\d+)?) (-?\d+(?:\.\d+)?)/g)].map(m => Number(m[2]))
    expect(Math.min(...ys)).toBeGreaterThanOrEqual(-0.1)
  }
  expect(ground('spring', 800, 0.7)!.svg).toContain('stroke-linecap="round"')
  expect((ground('autumn', 800, 0.7)!.svg.match(/<g class=/g) ?? []).length).toBeGreaterThan(8)
  expect(ground('spring', 800, 0.7)!.svg).toContain('<circle')
})
