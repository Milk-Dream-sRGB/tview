import { test, expect } from 'claude-code/testing'

import { BODY, HEART, MASCOT_ROWS, PX_H, PX_W, SPRITE_H, SPRITE_W, buildPlan, hatPixels, moodOf, parseMascotMode, poseAt } from './mascot'
import type { Mood } from './mascot'

const MOODS: Mood[] = [0, 1, 2]

test('mascot: the mood follows the context, with the band\'s own borders', () => {
  expect(moodOf(undefined)).toBe(0)
  expect(moodOf(null)).toBe(0)
  expect(moodOf(199_999)).toBe(0)
  expect(moodOf(200_000)).toBe(1)
  expect(moodOf(399_999)).toBe(1)
  expect(moodOf(400_000)).toBe(2)
})

test('mascot: every mood has a loop that stays inside the region and ends where it began', () => {
  for (const columns of [40, 100, 160]) {
    for (const mood of MOODS) {
      const plan = buildPlan(columns, mood)
      expect(plan.total).toBeGreaterThan(8)
      const half = (SPRITE_W * PX_W) / 2
      for (let t = 0; t < plan.total; t += 0.1) {
        const p = poseAt(plan, t)
        expect(Number.isFinite(p.x)).toBe(true)
        expect(p.x - half).toBeGreaterThanOrEqual(-0.05)
        expect(p.x + half).toBeLessThanOrEqual(columns + 0.05)
        expect(p.lift).toBeGreaterThanOrEqual(0)
        // never taller than the region: the carton, its hop and a hat
        expect(p.lift + (SPRITE_H + 4) * PX_H).toBeLessThanOrEqual(MASCOT_ROWS)
      }
      // the loop wraps without a jump
      expect(Math.abs(poseAt(plan, 0).x - poseAt(plan, plan.total - 0.001).x)).toBeLessThan(0.3)
    }
  }
})

test('mascot: it walks the whole width and has many behaviours', () => {
  const plan = buildPlan(100, 0)
  const xs: number[] = []
  const seen = new Set<string>()
  for (let t = 0; t < plan.total; t += 0.1) {
    const p = poseAt(plan, t)
    xs.push(p.x)
    if (p.zs > 0) seen.add('sleep')
    if (p.heart >= 0) seen.add('dance')
    if (p.bang) seen.add('bang')
    if (p.drops.length) seen.add('spill')
    if (p.lift > 0.2) seen.add('hop')
    if (p.dir === -1) seen.add('left')
    if (p.eyes === 'blink') seen.add('blink')
  }
  expect(Math.min(...xs)).toBeLessThan(100 * 0.12)
  expect(Math.max(...xs)).toBeGreaterThan(100 * 0.85)
  for (const k of ['sleep', 'dance', 'bang', 'spill', 'hop', 'left', 'blink']) expect(seen.has(k)).toBe(true)
})

test('mascot: tired and overloaded look and move differently from calm', () => {
  const calm = buildPlan(100, 0)
  const tired = buildPlan(100, 1)
  const loaded = buildPlan(100, 2)
  expect(poseAt(calm, 1).sweat).toBe(false)
  expect(poseAt(tired, 1).sweat).toBe(true)
  expect(poseAt(loaded, 1).sweat).toBe(true)
  const sample = (plan: ReturnType<typeof buildPlan>) => {
    let path = 0
    let last = poseAt(plan, 0).x
    for (let t = 0.1; t < plan.total; t += 0.1) { const x = poseAt(plan, t).x; path += Math.abs(x - last); last = x }
    return path / plan.total
  }
  // columns a second: tired is slower, overloaded faster than calm
  expect(sample(tired)).toBeLessThan(sample(calm))
  expect(sample(loaded)).toBeGreaterThan(sample(calm))
})

test('mascot: the drawing is a set of well formed pixels, a hat for every season', () => {
  expect(BODY.length).toBeGreaterThan(20)
  for (const p of [...BODY, ...HEART]) {
    expect(p.w).toBeGreaterThan(0)
    expect(p.h).toBeGreaterThan(0)
    expect(p.color).toMatch(/^#[0-9a-f]{6}$/i)
  }
  for (const p of BODY) expect(p.c + p.w).toBeLessThanOrEqual(SPRITE_W)
  expect(hatPixels(null)).toEqual([])
  for (const s of ['winter', 'spring', 'summer', 'autumn'] as const) expect(hatPixels(s).length).toBeGreaterThan(2)
})

test('mascot: the setting is on or off', () => {
  expect(parseMascotMode('on')).toBe('on')
  expect(parseMascotMode('off')).toBe('off')
  expect(parseMascotMode('x')).toBeNull()
  expect(parseMascotMode(undefined)).toBeNull()
})
