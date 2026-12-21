import { test, expect } from 'claude-code/testing'

import { MASCOT_ROWS, mascotSize, mascotSvg, parseMascotMode } from './mascot'

const times = (svg: string) => [...svg.matchAll(/keyTimes="([^"]+)"/g)].map(m => (m[1] as string).split(';').map(Number))
const values = (svg: string) => [...svg.matchAll(/ values="([^"]+)"/g)].map(m => (m[1] as string).split(';'))

test('mascot: the same width gives the same markup, and the size follows the band', () => {
  expect(mascotSvg(100)).toBe(mascotSvg(100))
  expect(mascotSvg(100)).not.toBe(mascotSvg(60))
  const s = mascotSize(100)
  expect(s.width).toBe(800)
  expect(s.height).toBe(MASCOT_ROWS * 18)
  expect(mascotSvg(100)).toContain(`viewBox="0 0 ${s.width} ${s.height}"`)
})

test('mascot: every animation is well formed: keyTimes rise from 0 to 1, one per value, no NaN', () => {
  for (const cells of [30, 80, 200]) {
    const svg = mascotSvg(cells)
    expect(svg).not.toContain('NaN')
    expect(svg).not.toContain('undefined')
    const kt = times(svg)
    const vs = values(svg)
    expect(kt.length).toBeGreaterThan(8)
    expect(kt.length).toBe(vs.length)
    kt.forEach((k, i) => {
      expect(k[0]).toBe(0)
      expect(k[k.length - 1]).toBe(1)
      expect(k.length).toBe((vs[i] as string[]).length)
      for (let j = 1; j < k.length; j++) expect(k[j] as number).toBeGreaterThanOrEqual(k[j - 1] as number)
    })
  }
})

test('mascot: it walks the whole width and stays inside the strip', () => {
  const svg = mascotSvg(100)
  const xs = (values(svg)[0] as string[]).map(v => Number(v.split(' ')[0]))
  expect(Math.min(...xs)).toBeLessThan(800 * 0.12)
  expect(Math.max(...xs)).toBeGreaterThan(800 * 0.85)
  expect(Math.min(...xs)).toBeGreaterThanOrEqual(10)
  expect(Math.max(...xs)).toBeLessThanOrEqual(790)
  // it ends where it began, so the loop has no jump
  const first = (values(svg)[0] as string[])[0]
  expect((values(svg)[0] as string[]).at(-1)).toBe(first)
})

test('mascot: it has several behaviours and stays light', () => {
  const svg = mascotSvg(100)
  // sleep (z's), dance (hearts), wake (!), spill (drops), blink and the mouth: separate hidden layers
  expect((svg.match(/opacity="0"/g) ?? []).length).toBeGreaterThanOrEqual(9)
  // quiet by design: one image, no script, a few kilobytes
  expect(svg).not.toContain('<script')
  expect(svg.length).toBeLessThan(40_000)
})

test('mascot: the setting is on or off', () => {
  expect(parseMascotMode('on')).toBe('on')
  expect(parseMascotMode('off')).toBe('off')
  expect(parseMascotMode('x')).toBeNull()
  expect(parseMascotMode(undefined)).toBeNull()
})
