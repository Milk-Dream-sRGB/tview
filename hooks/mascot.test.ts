import { test, expect } from 'claude-code/testing'

import { BODY, GLASSES, HAT_ROWS, HEART, MASCOT_ROWS, PX_H, PX_W, REACTION_S, SPRITE_H, SPRITE_W, TIE, buildPlan, hatPixels, laptopPixels, moodOf, parseMascotMode, poseAt, reactionPose, snowmanPixels, workPose } from './mascot'
import type { Mood, Pixel } from './mascot'
import type { Season } from './season'

const MOODS: Mood[] = [0, 1, 2]
const SEASONS: (Season | null)[] = [null, 'winter', 'spring', 'summer', 'autumn']
const wellFormed = (list: Pixel[]) => {
  for (const p of list) {
    expect(p.w).toBeGreaterThan(0)
    expect(p.h).toBeGreaterThan(0)
    expect(p.color).toMatch(/^#[0-9a-f]{6}$/i)
  }
}

test('mascot: the mood follows the context, with the band\'s own borders', () => {
  expect(moodOf(undefined)).toBe(0)
  expect(moodOf(null)).toBe(0)
  expect(moodOf(199_999)).toBe(0)
  expect(moodOf(200_000)).toBe(1)
  expect(moodOf(399_999)).toBe(1)
  expect(moodOf(400_000)).toBe(2)
})

test('mascot: every mood in every season has a loop that stays inside the region and ends where it began', () => {
  for (const columns of [40, 100, 160]) {
    for (const mood of MOODS) {
      for (const season of SEASONS) {
        const plan = buildPlan(columns, mood, season)
        expect(plan.total).toBeGreaterThan(8)
        const half = (SPRITE_W * PX_W) / 2
        for (let t = 0; t < plan.total; t += 0.1) {
          const p = poseAt(plan, t)
          expect(Number.isFinite(p.x)).toBe(true)
          expect(Number.isFinite(p.lift)).toBe(true)
          expect(p.x - half).toBeGreaterThanOrEqual(-0.1)
          expect(p.x + half).toBeLessThanOrEqual(columns + 0.1)
          expect(p.lift).toBeGreaterThanOrEqual(0)
          // never taller than the region: the carton, a hat and its highest hop
          expect(p.lift + (SPRITE_H + HAT_ROWS) * PX_H).toBeLessThanOrEqual(MASCOT_ROWS)
        }
        expect(Math.abs(poseAt(plan, 0).x - poseAt(plan, plan.total - 0.001).x)).toBeLessThan(0.4)
      }
    }
  }
})

test('mascot: it walks the whole width and has many behaviours', () => {
  const plan = buildPlan(100, 0, null)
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
    if (p.laptop >= 0) seen.add('laptop')
  }
  expect(Math.min(...xs)).toBeLessThan(100 * 0.12)
  expect(Math.max(...xs)).toBeGreaterThan(100 * 0.85)
  for (const k of ['sleep', 'dance', 'bang', 'spill', 'hop', 'left', 'blink', 'laptop']) expect(seen.has(k)).toBe(true)
})

test('mascot: winter has a snowman that grows in stages and a slip on the ice that ends lying with stars', () => {
  const plan = buildPlan(120, 0, 'winter')
  expect(plan.snow).not.toBeNull()
  const stages = new Set<number>()
  let lies = false
  let ice = false
  let stars = false
  for (let t = 0; t < plan.total; t += 0.1) {
    const p = poseAt(plan, t)
    if (p.snow) stages.add(p.snow.stage)
    if (p.lying !== 0) lies = true
    if (p.ice) ice = true
    if (p.stars > 0) stars = true
  }
  expect([...stages].sort()).toEqual([0, 1, 2, 3, 4])
  expect(lies && ice && stars).toBe(true)
  // the other seasons have neither
  const spring = buildPlan(120, 0, 'spring')
  expect(spring.snow).toBeNull()
  for (let t = 0; t < spring.total; t += 0.2) expect(poseAt(spring, t).snow).toBeNull()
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
  expect(sample(tired)).toBeLessThan(sample(calm))
  expect(sample(loaded)).toBeGreaterThan(sample(calm))
})

test('mascot: working types at the laptop, faster when overloaded', () => {
  const frames = (hurry: boolean) => new Set(Array.from({ length: 40 }, (_, i) => workPose(i * 0.05, hurry).laptop)).size
  expect(frames(false)).toBe(3)
  const calm = workPose(0.35, false)
  expect(calm.laptop).toBeGreaterThanOrEqual(0)
  expect(workPose(0, true).sweat).toBe(true)
  // the hurry changes frame sooner
  expect(workPose(0.2, true).laptop).not.toBe(workPose(0.2, false).laptop)
})

test('mascot: a click tips it over, lying dizzy, then it gets up; or startles; or dances', () => {
  const base = poseAt(buildPlan(100, 0), 1)
  const at = (k: 'fall' | 'startle' | 'dance', u: number) => reactionPose(k, u, base)
  expect(at('fall', 0.2).lean).not.toBe(0)
  expect(at('fall', 1).lying).not.toBe(0)
  expect(at('fall', 1).stars).toBeGreaterThan(0)
  expect(at('fall', REACTION_S.fall - 0.01).lying).toBe(0)
  expect(at('startle', 0.3).bang).toBe(true)
  expect(at('startle', 0.3).lift).toBeGreaterThan(0.2)
  expect(at('dance', 1).heart).toBeGreaterThanOrEqual(0)
  expect(REACTION_S.fall).toBeGreaterThan(REACTION_S.startle)
})

test('mascot: the drawing is a set of well formed pixels in Claude\'s colours, a hat for every season', () => {
  expect(BODY.length).toBeGreaterThan(20)
  wellFormed([...BODY, ...HEART, ...GLASSES, ...TIE])
  for (const f of [0, 1, 2]) wellFormed(laptopPixels(f))
  for (const st of [1, 2, 3, 4]) wellFormed(snowmanPixels(st))
  expect(snowmanPixels(4).length).toBeGreaterThan(snowmanPixels(1).length)
  for (const p of BODY) expect(p.c + p.w).toBeLessThanOrEqual(SPRITE_W)
  expect(hatPixels(null)).toEqual([])
  for (const s of ['winter', 'spring', 'summer', 'autumn'] as const) {
    wellFormed(hatPixels(s))
    expect(hatPixels(s).length).toBeGreaterThan(3)
    // a hat is not taller than the room kept for it
    for (const p of hatPixels(s)) expect(p.r).toBeGreaterThanOrEqual(-HAT_ROWS)
  }
  // the winter hat is wider than the carton and in the orange and cream of Claude
  const w = hatPixels('winter')
  expect(Math.max(...w.map(p => p.w))).toBeGreaterThan(SPRITE_W)
  expect(w.some(p => p.color === '#d97757')).toBe(true)
  expect(w.some(p => p.color === '#f5f1e8')).toBe(true)
})

test('mascot: the setting is on, quiet or off', () => {
  expect(parseMascotMode('on')).toBe('on')
  expect(parseMascotMode('quiet')).toBe('quiet')
  expect(parseMascotMode('off')).toBe('off')
  expect(parseMascotMode('x')).toBeNull()
  expect(parseMascotMode(undefined)).toBeNull()
})
