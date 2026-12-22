import { test, expect } from 'claude-code/testing'

import { toolKind } from './mascot'
import { DOZE_MS, NIGHT_DOZE_MS, merge, newCtl, scene } from './scene'
import type { Props, Rect } from './scene'

const P: Props = { columns: 60, mood: 0, season: null, working: false, chill: false, hot: false, agents: 0, clicks: true }
const DAY = new Date(2026, 11, 22, 14, 0, 0).getTime()
const NIGHT = new Date(2026, 11, 22, 1, 0, 0).getTime()
const has = (list: Rect[], color: string) => list.some(r => r.color === color)
const HAMMER = '#a5744a'
const AKITA = '#d9823f'
const POM = '#f2b366'
const CAMERA_GLASS = '#5c8ee0'
const BLANKET_C = '#5f6fb5'
const SUN_C = '#f5c14e'
const BANG = '#e8715f'
const ZEE = '#8aa0c0'
const MOON = '#f5d76e'

test('scene: tools choose what it holds, everything else is the laptop', () => {
  expect(toolKind('Read')).toBe('read')
  expect(toolKind('Grep')).toBe('read')
  expect(toolKind('PowerShell')).toBe('run')
  expect(toolKind('WebSearch')).toBe('web')
  expect(toolKind('mcp__Claude_Browser__navigate')).toBe('web')
  expect(toolKind('Edit')).toBeNull()
})

test('scene: a command puts a hammer in its hand, and a quick next tool does not make it flicker', () => {
  const c = newCtl(DAY)
  const run: Props = { ...P, working: true, doing: 'run' }
  scene(c, run, DAY)
  expect(has(scene(c, run, DAY + 1000), HAMMER)).toBe(true)
  // the laptop is wanted a moment later: the hammer stays a few seconds
  expect(has(scene(c, { ...run, doing: null }, DAY + 2000), HAMMER)).toBe(true)
  expect(has(scene(c, { ...run, doing: null }, DAY + 8000), HAMMER)).toBe(false)
})

test('scene: a failed tool makes it flinch, only when the count grows', () => {
  const c = newCtl(DAY)
  expect(has(scene(c, { ...P, oops: 3 }, DAY), BANG)).toBe(false)
  expect(has(scene(c, { ...P, oops: 4 }, DAY + 100), BANG)).toBe(true)
  expect(has(scene(c, { ...P, oops: 4 }, DAY + 5000), BANG)).toBe(false)
})

test('scene: a compaction presses it flat', () => {
  const tall = (list: Rect[]) => 4 - Math.min(...list.map(r => r.top))
  const c = newCtl(DAY)
  const before = tall(scene(c, { ...P, squeezes: 0 }, DAY))
  scene(c, { ...P, squeezes: 1 }, DAY + 100)
  expect(tall(scene(c, { ...P, squeezes: 1 }, DAY + 1100))).toBeLessThan(before * 0.8)
})

test('scene: after a long quiet it dozes, sooner at night and under a moon', () => {
  const day = newCtl(DAY)
  expect(has(scene(day, P, DAY + DOZE_MS + 1500), ZEE)).toBe(true)
  const night = newCtl(NIGHT)
  const list = scene(night, P, NIGHT + NIGHT_DOZE_MS + 1500)
  expect(has(list, ZEE) && has(list, MOON)).toBe(true)
})

test('scene: each part of the day has its own things, and all stay inside the region', () => {
  const run = (from: number) => {
    const c = newCtl(from)
    const seen = new Set<string>()
    const bad: string[] = []
    for (let t = 0; t < 200_000; t += 250) {
      // someone is about, so it does not doze off
      c.busyAt = from + t
      for (const r of scene(c, P, from + t)) {
        seen.add(r.color)
        if (r.top < -0.05 || r.top + r.height > 4.05) bad.push(`${r.color} top ${r.top} at ${t}`)
      }
    }
    expect(bad.slice(0, 5)).toEqual([])
    return seen
  }
  const morning = run(new Date(2026, 11, 22, 8, 0, 0).getTime())
  expect(morning.has(SUN_C) && morning.has(AKITA) && morning.has(POM)).toBe(true)
  const day = run(DAY)
  expect(day.has(SUN_C)).toBe(false)
  expect(day.has('#d9a05b')).toBe(true)
  const evening = run(new Date(2026, 11, 22, 20, 0, 0).getTime())
  expect(evening.has('#8a3f5c')).toBe(true)
  const night = run(NIGHT)
  expect(night.has(BLANKET_C) && night.has(MOON)).toBe(true)
  expect(night.has(AKITA) && night.has(POM)).toBe(true)
})

test('scene: each season brings its own scene, and winter a little snow', () => {
  const c = newCtl(DAY)
  const flakes = scene(c, { ...P, season: 'winter' }, DAY).filter(r => r.color === '#dbe9ff')
  expect(flakes.length).toBeGreaterThan(2)
  for (const [season, color] of [['spring', '#c96f4a'], ['summer', '#f08aa8'], ['autumn', '#e0a93f']] as const) {
    const k = newCtl(DAY)
    let seen = false
    for (let t = 0; t < 200_000 && !seen; t += 500) {
      k.busyAt = DAY + t
      seen = has(scene(k, { ...P, season }, DAY + t), color)
    }
    expect(seen).toBe(true)
  }
  expect(CAMERA_GLASS).toMatch(/^#/)
})

test('scene: merging joins neighbours of one colour and keeps the order of what overlaps', () => {
  const r = (left: number, top: number, color: string, width = 1, height = 1): Rect => ({ left, top, width, height, color })
  expect(merge([r(0, 0, 'a'), r(0, 1, 'a')])).toEqual([r(0, 0, 'a', 1, 2)])
  expect(merge([r(0, 0, 'a'), r(1, 0, 'a')])).toEqual([r(0, 0, 'a', 2, 1)])
  // something painted between lies where the third one goes: it must stay on top
  expect(merge([r(0, 0, 'a'), r(0, 1, 'b'), r(0, 1, 'a')]).length).toBe(3)
})
