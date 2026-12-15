import { test, expect } from 'claude-code/testing'

import { SEASONS, activeSeason, parseSeasonMode, seasonLayers, seasonOf } from './season'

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
    expect(l.fieldWidth).toBe(Math.round(100 * 6.2))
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
  expect(count(seasonLayers('winter', 620).field)).toBeGreaterThan(25)
  expect(count(seasonLayers('winter', 2000).field)).toBeLessThanOrEqual(48)
  expect(count(seasonLayers('spring', 400).field)).toBeLessThanOrEqual(14)
})
