// The milk carton (beta): a small pixel mascot that stands on the top edge of the message box and walks along its
// whole width, in the free room above it, like the app's own creature. Pure, no `$` and no engine: the timeline of
// what it does and the pixels of what it looks like. `carton.tsx` draws them, a frame at a time.
//
// It lives in a `BesidePrompt` cell as a floating box (`anchor="above"`), so the app paints no card under it.

import type { Season } from './season'

export type MascotMode = 'on' | 'off'
export const parseMascotMode = (w: unknown): MascotMode | null => (w === 'on' || w === 'off' ? w : null)

// The chat's context decides the mood: calm, tired from 200k tokens, overloaded from 400k (the band's own orange and red)
export type Mood = 0 | 1 | 2
export const TIRED_FROM = 200_000
export const OVERLOADED_FROM = 400_000
export const moodOf = (tokens: number | null | undefined): Mood => (tokens == null || tokens < TIRED_FROM ? 0 : tokens < OVERLOADED_FROM ? 1 : 2)

// ---------- Looks ----------

// o outline, W milk white, s shade, k ink, b blue label, w white on the label; the eyes look to the right
const PALETTE: Record<string, string> = { o: '#6f819f', W: '#f7f9fc', s: '#dbe3ef', k: '#2b3548', b: '#5c8ee0', w: '#ffffff' }
export const SPRITE = [
  '...oooo...',
  '..oWWWWo..',
  '.oWWWWsso.',
  'oooooooooo',
  'oWWWWWWWWo',
  'oWWWkWWkWo',
  'oWWWkWWkWo',
  'oWWWWWWWWo',
  'oWWWWkkWWo',
  'obbbbbbbbo',
  'obbbwwbbbo',
  'obbbbbbbbo',
  'oWWWWWWWWo',
  'oooooooooo',
  '.oo....oo.',
]
export const SPRITE_W = 10
export const SPRITE_H = SPRITE.length

// A pixel is a quarter of a cell wide and a ninth of a row tall (a cell is about 8 by 18 px, a pixel of the drawing 2 px)
export const PX_W = 0.25
export const PX_H = 1 / 9
// Rows the carton's region takes: the carton, room to hop, and a hat
export const MASCOT_ROWS = 3
export const MASCOT_MIN_COLUMNS = 16

export type Pixel = { c: number; r: number; w: number; h: number; color: string }
const px = (c: number, r: number, w: number, h: number, color: string): Pixel => ({ c, r, w, h, color })
const W = PALETTE.W as string
const K = PALETTE.k as string

// The sprite as runs of one colour per row
export const BODY: Pixel[] = SPRITE.flatMap((line, r) => {
  const out: Pixel[] = []
  let c = 0
  while (c < line.length) {
    const ch = line[c] as string
    let e = c
    while (e < line.length && line[e] === ch) e++
    if (ch !== '.') out.push(px(c, r, e - c, 1, PALETTE[ch] as string))
    c = e
  }
  return out
})

export type Eyes = 'open' | 'blink' | 'closed'
export type Mouth = 'flat' | 'smile' | 'open'
const EYES: Record<Eyes, Pixel[]> = {
  open: [],
  blink: [px(4, 5, 1, 1, W), px(7, 5, 1, 1, W)],
  closed: [px(4, 5, 1, 2, W), px(7, 5, 1, 2, W), px(3, 6, 2, 1, K), px(6, 6, 2, 1, K)],
}
const MOUTH: Record<Mouth, Pixel[]> = {
  flat: [],
  smile: [px(5, 8, 2, 1, W), px(4, 7, 1, 1, K), px(7, 7, 1, 1, K), px(4, 8, 4, 1, K)],
  open: [px(5, 8, 2, 1, W), px(5, 7, 2, 2, K)],
}
export const eyesPixels = (e: Eyes) => EYES[e]
export const mouthPixels = (m: Mouth) => MOUTH[m]

// What it wears in each season, on its head (rows above the sprite are negative)
const HAT: Record<Season, Pixel[]> = {
  winter: [px(3, -2, 4, 1, '#7fb2e5'), px(2, -1, 6, 1, '#7fb2e5'), px(2, 0, 6, 1, '#5a8fc9'), px(4, -3, 2, 1, '#ffffff')],
  spring: [px(4, -2, 2, 2, '#f0a6bf'), px(3, -1, 4, 1, '#f0a6bf'), px(4, -1, 2, 1, '#f5d76e'), px(4, 0, 2, 1, '#6aa86a')],
  summer: [px(3, 5, 7, 2, '#1b1f2a'), px(2, 5, 1, 1, '#1b1f2a'), px(5, 5, 1, 2, '#6f819f')],
  autumn: [px(4, -2, 3, 1, '#d98a3d'), px(5, -1, 2, 1, '#b8642a'), px(3, -1, 2, 1, '#d98a3d'), px(6, 0, 1, 1, '#8a5a30')],
}
export const hatPixels = (s: Season | null | undefined): Pixel[] => (s ? HAT[s] : [])

export const HEART: Pixel[] = [[1, 0], [3, 0], [0, 1], [1, 1], [2, 1], [3, 1], [4, 1], [0, 2], [1, 2], [2, 2], [3, 2], [4, 2], [1, 3], [2, 3], [3, 3], [2, 4]].map(([c, r]) => px(c as number, r as number, 1, 1, '#f08aa8'))
// The z's of its sleep, three sizes; the "!" of a start; a bead of sweat; a drop of milk
const Z = '#8aa0c0'
export const ZEE: Pixel[][] = [
  [px(0, 0, 2, 1, Z), px(1, 1, 1, 1, Z), px(0, 2, 2, 1, Z)],
  [px(0, 0, 3, 1, Z), px(2, 1, 1, 1, Z), px(1, 2, 1, 1, Z), px(0, 3, 3, 1, Z)],
  [px(0, 0, 4, 1, Z), px(3, 1, 1, 1, Z), px(2, 2, 1, 1, Z), px(1, 3, 1, 1, Z), px(0, 4, 4, 1, Z)],
]
export const BANG: Pixel[] = [px(0, 0, 1, 4, '#e8715f'), px(0, 5, 1, 1, '#e8715f')]
export const SWEAT: Pixel[] = [px(0, 0, 1, 1, '#9fd0ff'), px(0, 1, 1, 2, '#9fd0ff')]
export const DROP: Pixel[] = [px(0, 0, 2, 1, '#6f819f'), px(0, 1, 2, 2, W), px(0, 3, 2, 1, '#6f819f')]

// ---------- What it does ----------

type Kind = 'walk' | 'look' | 'hop' | 'dance' | 'sleep' | 'wake' | 'spill' | 'peek' | 'yawn' | 'shake'
type Act = { kind: Kind; d?: number; to?: number; speed?: number }

// Columns per second: a stroll and a run
const STROLL = 3.2
const RUN = 8

// Calm: a stroll with a look around, hops, a dance, a sleep and a spill of milk
const CALM: Act[] = [
  { kind: 'walk', to: 0.3, speed: STROLL }, { kind: 'look', d: 3.6 }, { kind: 'hop', d: 2.4 },
  { kind: 'walk', to: 0.62, speed: STROLL }, { kind: 'spill', d: 4.2 },
  { kind: 'walk', to: 0.92, speed: RUN }, { kind: 'dance', d: 4.4 },
  { kind: 'walk', to: 0.74, speed: STROLL }, { kind: 'sleep', d: 9 }, { kind: 'wake', d: 1.6 },
  { kind: 'walk', to: 0.04, speed: RUN }, { kind: 'peek', d: 3 },
  { kind: 'walk', to: 0.3, speed: STROLL }, { kind: 'hop', d: 2.4 },
  { kind: 'walk', to: 0.5, speed: STROLL }, { kind: 'look', d: 3.6 },
]
// Tired (200k and more): slow, yawns, sweats, dozes more
const TIRED: Act[] = [
  { kind: 'walk', to: 0.35, speed: STROLL * 0.5 }, { kind: 'yawn', d: 2.4 },
  { kind: 'walk', to: 0.6, speed: STROLL * 0.5 }, { kind: 'sleep', d: 12 }, { kind: 'wake', d: 1.6 },
  { kind: 'walk', to: 0.8, speed: STROLL * 0.5 }, { kind: 'yawn', d: 2.4 }, { kind: 'look', d: 3 },
  { kind: 'walk', to: 0.5, speed: STROLL * 0.5 }, { kind: 'sleep', d: 8 }, { kind: 'wake', d: 1.6 },
]
// Overloaded (400k and more): runs about, trembles, spills milk, bursts into hops
const OVERLOADED: Act[] = [
  { kind: 'walk', to: 0.15, speed: RUN * 1.2 }, { kind: 'shake', d: 2.6 },
  { kind: 'walk', to: 0.85, speed: RUN * 1.2 }, { kind: 'spill', d: 4.2 },
  { kind: 'walk', to: 0.4, speed: RUN * 1.2 }, { kind: 'shake', d: 2.6 }, { kind: 'hop', d: 2.4 },
  { kind: 'walk', to: 0.9, speed: RUN * 1.2 }, { kind: 'shake', d: 2.6 },
  { kind: 'walk', to: 0.5, speed: RUN }, { kind: 'yawn', d: 2 },
]
const SCRIPTS: Record<Mood, Act[]> = { 0: CALM, 1: TIRED, 2: OVERLOADED }

export type Pose = {
  // Centre of the carton in columns from the region's left edge, and its lift in rows
  x: number
  lift: number
  dir: 1 | -1
  eyes: Eyes
  mouth: Mouth
  // 0..3 z's, which heart (-1 none, 0 or 1), a bang, sweat, and the milk drops falling (x offset in columns, height in rows)
  zs: number
  heart: -1 | 0 | 1
  bang: boolean
  sweat: boolean
  drops: { dx: number; lift: number }[]
}

type Slot = { kind: Kind; t0: number; d: number; x0: number; x1: number; dir: 1 | -1; speed: number }
export type Plan = { slots: Slot[]; total: number; columns: number; mood: Mood }

const STEP = 0.62
const HALF = (SPRITE_W * PX_W) / 2 // half of the carton's width in columns

// The timeline for a region `columns` wide: where it is and what it does at every second of one loop
export function buildPlan(columns: number, mood: Mood): Plan {
  const lo = HALF + 0.4
  const hi = Math.max(lo + 1, columns - HALF - 0.4)
  const xAt = (fr: number) => lo + (hi - lo) * fr
  const slots: Slot[] = []
  let t = 0
  let x = xAt(0.5)
  let dir: 1 | -1 = 1
  for (const a of SCRIPTS[mood]) {
    if (a.kind === 'walk') {
      const x1 = xAt(a.to as number)
      if (Math.abs(x1 - x) < 0.2) continue
      dir = x1 > x ? 1 : -1
      const speed = a.speed as number
      const d = Math.max(0.6, Math.abs(x1 - x) / speed)
      slots.push({ kind: 'walk', t0: t, d, x0: x, x1, dir, speed })
      t += d
      x = x1
    } else {
      const d = a.d ?? 2
      slots.push({ kind: a.kind, t0: t, d, x0: x, x1: x, dir, speed: 0 })
      t += d
    }
  }
  return { slots, total: Math.max(t, 8), columns, mood }
}

const clamp01 = (v: number) => Math.max(0, Math.min(1, v))

// The pose at `time` seconds into the loop (any number: it wraps)
export function poseAt(plan: Plan, time: number): Pose {
  const t = ((time % plan.total) + plan.total) % plan.total
  const s = plan.slots.find(k => t >= k.t0 && t < k.t0 + k.d) ?? (plan.slots[plan.slots.length - 1] as Slot)
  const u = t - s.t0
  const p: Pose = { x: s.x0, lift: 0, dir: s.dir, eyes: 'open', mouth: 'flat', zs: 0, heart: -1, bang: false, sweat: plan.mood > 0, drops: [] }
  switch (s.kind) {
    case 'walk': {
      const run = s.speed > 6
      const step = run ? 0.34 : STEP
      p.x = s.x0 + (s.x1 - s.x0) * clamp01(u / s.d)
      p.lift = Math.abs(Math.sin((Math.PI * u) / step)) * (run ? 0.24 : 0.11)
      if (plan.mood === 1) p.eyes = 'blink'
      break
    }
    case 'look':
      p.dir = (u > 0.8 && u < 1.9 ? -s.dir : u > 2.6 && u < 3.0 ? -s.dir : s.dir) as 1 | -1
      break
    case 'hop':
      p.lift = Math.abs(Math.sin((Math.PI * u) / 0.8)) * 0.33
      p.mouth = 'smile'
      break
    case 'dance':
      p.lift = Math.abs(Math.sin((Math.PI * u) / 0.55)) * 0.22
      p.x = s.x0 + Math.sin(u * 11) * 0.12
      p.mouth = 'smile'
      p.heart = Math.floor(u / 0.55) % 2 === 0 ? 0 : 1
      break
    case 'sleep':
      p.eyes = 'closed'
      p.zs = Math.min(3, Math.floor((u % 2.4) / 0.6))
      break
    case 'wake':
      p.bang = true
      p.lift = Math.abs(Math.sin((Math.PI * u) / 0.8)) * 0.38
      break
    case 'spill':
      p.mouth = 'open'
      p.drops = [0.9, 1.8, 2.7].flatMap(d0 => (u >= d0 && u < d0 + 0.7 ? [{ dx: -s.dir * 1.1, lift: 1.5 * (1 - (u - d0) / 0.7) }] : []))
      break
    case 'peek':
      p.mouth = u > 1 ? 'smile' : 'flat'
      p.dir = (u < 1.4 ? s.dir : -s.dir) as 1 | -1
      break
    case 'yawn':
      p.eyes = 'closed'
      p.mouth = 'open'
      break
    case 'shake':
      p.x = s.x0 + Math.sin(u * 40) * 0.1
      p.bang = Math.floor(u / 0.3) % 2 === 0
      p.mouth = 'open'
      break
  }
  // A blink every few seconds, but not while asleep or yawning
  if (p.eyes === 'open' && t % 3.7 > 3.54) p.eyes = 'blink'
  return p
}
