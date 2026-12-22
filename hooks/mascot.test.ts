import { test, expect } from 'claude-code/testing'

import { BODY, HEAD_HAT, HAT_ROWS, HEART, LAPTOP_H, LAPTOP_W, MASCOT_ROWS, PX_H, PX_W, REACTION_S, CLICKS, SPRITE_H, SPRITE_W, TIE, buildPlan, hatPixels, laptopPixels, moodOf, parseMascotMode, poseAt, reactionPose, scarfPixels, snowmanPixels, stowPose, workPose } from './mascot'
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
        // collected and checked once: thousands of expects made this test slow
        const bad: string[] = []
        for (let t = 0; t < plan.total; t += 0.1) {
          const p = poseAt(plan, t)
          if (!Number.isFinite(p.x) || !Number.isFinite(p.lift)) bad.push(`not finite at ${t}`)
          if (p.x - half < -0.1 || p.x + half > columns + 0.1) bad.push(`outside the region at ${t}: x ${p.x}`)
          if (p.lift < 0) bad.push(`below the ground at ${t}`)
          // never taller than the region: the carton, a hat and its highest hop
          if (p.lift + (SPRITE_H + HAT_ROWS) * PX_H > MASCOT_ROWS) bad.push(`too tall at ${t}`)
        }
        expect(bad).toEqual([])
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

test('mascot: it takes the laptop out of its pocket, opens it, types, and puts it away', () => {
  // out of the pocket, then the lid, then typing
  expect(workPose(0.1).laptopFly).toBeGreaterThan(0)
  expect(workPose(0.1).laptopFly).toBeLessThan(1)
  expect(workPose(0.1).laptopOpen).toBe(0)
  expect(workPose(1.0).laptopOpen).toBeGreaterThan(0)
  expect(workPose(1.0).laptopOpen).toBeLessThan(1)
  expect(workPose(2).laptopOpen).toBe(1)
  const frames = (hurry: boolean) => new Set(Array.from({ length: 60 }, (_, i) => workPose(2 + i * 0.05, hurry).laptop)).size
  expect(frames(false)).toBe(3)
  expect(workPose(0, true).sweat).toBe(true)
  // the hurry changes frame sooner
  expect(workPose(2.2, true).laptop).not.toBe(workPose(2.2, false).laptop)
  // a spell of 9 s ends with the lid closing and the laptop going back in
  expect(workPose(8.2, false, 9).laptopOpen).toBeLessThan(1)
  expect(workPose(8.99, false, 9).laptopFly).toBeLessThan(0.1)
  expect(workPose(9, false, 9).laptop).toBe(-1)
  // after a real turn it is put away in a second
  expect(stowPose(0.1).laptopOpen).toBeLessThan(1)
  expect(stowPose(0.9).laptopFly).toBeLessThan(0.5)
  expect(stowPose(1.2)).toEqual({})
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

test('mascot: the clicks take turns: a fall, a leap, a shiver, the camera, a dance, a wave, a start', () => {
  const base = poseAt(buildPlan(100, 0), 1)
  expect(new Set(CLICKS).size).toBe(7)
  for (const k of CLICKS) expect(REACTION_S[k]).toBeGreaterThan(1)
  expect(reactionPose('jump', 0.85, base).lift).toBeGreaterThan(0.7)
  // even the highest leap, with a hat on, stays inside the region
  expect(reactionPose('jump', 0.85, base).lift + (SPRITE_H + HAT_ROWS) * PX_H).toBeLessThan(MASCOT_ROWS)
  expect(reactionPose('shiver', 1, base).shiver).toBe(true)
  expect(reactionPose('camera', 1.25, base).item).toBe('camera')
  expect(reactionPose('camera', 1.25, base).flash).toBe(true)
  expect(reactionPose('camera', 5, base).item).toBe('photo')
  expect(reactionPose('wave', 1.5, base).arm).not.toBe('down')
})

test('mascot: the drawing is a set of well formed pixels in Claude\'s colours, a hat for every season', () => {
  expect(BODY.length).toBeGreaterThan(20)
  wellFormed([...BODY, ...HEART, ...TIE])
  for (const f of [0, 1, 2]) wellFormed(laptopPixels(f))
  wellFormed(laptopPixels(0, 0))
  // the lid grows with `open`, and its back (an orange mark) faces us only when it is up
  expect(laptopPixels(0, 0.5).some(p => p.color === '#d97757')).toBe(false)
  expect(laptopPixels(0, 1).some(p => p.color === '#d97757')).toBe(true)
  for (const st of [1, 2, 3, 4]) wellFormed(snowmanPixels(st))
  expect(snowmanPixels(4).length).toBeGreaterThan(snowmanPixels(1).length)
  for (const p of BODY) expect(p.c + p.w).toBeLessThanOrEqual(SPRITE_W)
  expect(hatPixels(null)).toEqual([])
  // spring, summer and autumn wear something; winter wears no hat (it hid that this is a carton of milk): a scarf instead
  for (const s of ['spring', 'summer', 'autumn'] as const) {
    wellFormed(hatPixels(s))
    expect(hatPixels(s).length).toBeGreaterThan(3)
    for (const p of hatPixels(s)) expect(p.r).toBeGreaterThanOrEqual(-HAT_ROWS)
  }
  expect(hatPixels('winter')).toEqual([])
  // the scarf is wider than the carton and lies below the mouth (rows 9 to 13); there is no writing on it
  wellFormed(scarfPixels('winter'))
  expect(scarfPixels('spring')).toEqual([])
  expect(Math.max(...scarfPixels('winter').map(p => p.w))).toBeGreaterThan(SPRITE_W)
  expect(scarfPixels('winter').filter(p => p.r < 14).every(p => p.r >= 9)).toBe(true)
  // the beanie, in its own colours (white and blue like the label), snug on the head: no wider than the carton, above it
  wellFormed(HEAD_HAT)
  expect(HEAD_HAT.some(p => p.color === '#5c8ee0')).toBe(true)
  expect(Math.max(...HEAD_HAT.map(p => p.w))).toBeLessThanOrEqual(SPRITE_W)
  expect(Math.min(...HEAD_HAT.map(p => p.r))).toBeGreaterThanOrEqual(-HAT_ROWS)
  // the laptop is smaller than before and thin
  expect(LAPTOP_W).toBeLessThanOrEqual(12)
  expect(LAPTOP_H).toBeLessThanOrEqual(8)
})

test('mascot: in winter it takes a beanie out of its pocket and puts it ON its head, wears it and takes it off', () => {
  for (const columns of [60, 120]) {
    const plan = buildPlan(columns, 0, 'winter')
    const flies: number[] = []
    let worn = false
    for (let t = 0; t < plan.total; t += 0.05) {
      const p = poseAt(plan, t)
      if (p.hat) {
        flies.push(p.hat.fly)
        if (p.hat.fly === 1) worn = true
      }
    }
    expect(flies.length).toBeGreaterThan(20)
    expect(Math.min(...flies)).toBeLessThan(0.1)
    expect(worn).toBe(true)
    // it comes down again: the last flights run from 1 back towards 0
    expect(flies.some((f, i) => i > 0 && f < (flies[i - 1] as number))).toBe(true)
  }
  // no beanie in the other seasons
  for (const season of [null, 'spring', 'summer', 'autumn'] as const) {
    const plan = buildPlan(100, 0, season)
    for (let t = 0; t < plan.total; t += 0.5) expect(poseAt(plan, t).hat).toBeNull()
  }
})

test('mascot: the setting is on, quiet or off', () => {
  expect(parseMascotMode('on')).toBe('on')
  expect(parseMascotMode('quiet')).toBe('quiet')
  expect(parseMascotMode('off')).toBe('off')
  expect(parseMascotMode('x')).toBeNull()
  expect(parseMascotMode(undefined)).toBeNull()
})
