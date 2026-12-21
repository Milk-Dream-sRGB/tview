// The milk carton (beta): a small pixel mascot that stands on the top edge of the message box and walks along its
// whole width, in the free room above it, like the app's own creature. Pure, no `$` and no engine: the timeline of
// what it does and the pixels of what it looks like. `carton.tsx` draws them, a frame at a time.
//
// It lives in a `BesidePrompt` cell as a floating box (`anchor="above"`), so the app paints no card under it.

import type { Season } from './season'

// on: alive and answers a click; quiet: the same, but takes no clicks (if the region ever gets in the way of the chat); off: gone
export type MascotMode = 'on' | 'quiet' | 'off'
export const parseMascotMode = (w: unknown): MascotMode | null => (w === 'on' || w === 'quiet' || w === 'off' ? w : null)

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
  'oWWWWWWWWo',
  'oWWWWWWWWo',
  'obbbbbbbbo',
  'obbbwwbbbo',
  'obbbbbbbbo',
  'oWWWWWWWWo',
  'oooooooooo',
  '.oo....oo.',
]
export const SPRITE_W = 10
export const SPRITE_H = SPRITE.length

// A pixel is 0.3 of a cell wide and 0.133 of a row tall (a cell is about 8 by 18 px, a pixel of the drawing 2.4 px; it was 2 px,
// the user wanted the carton a little bigger)
export const PX_W = 0.3
export const PX_H = 2.4 / 18
// Rows the carton's region takes: the carton, room to hop, and a hat
export const MASCOT_ROWS = 4
export const MASCOT_MIN_COLUMNS = 16
// Rows of the drawing above the sprite at the most (a hat), and the highest a hop lifts it
export const HAT_ROWS = 5
export const MAX_LIFT = 0.45

export type Pixel = { c: number; r: number; w: number; h: number; color: string }
const px = (c: number, r: number, w: number, h: number, color: string): Pixel => ({ c, r, w, h, color })
const W = PALETTE.W as string
const K = PALETTE.k as string
// Claude's own colours: terracotta and cream
const ORANGE = '#d97757'
const DEEP = '#b8583a'
const CREAM = '#f5f1e8'
const CREAM_SHADE = '#e3dccb'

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

// What it wears in each season (rows above the sprite are negative). Winter: no hat on the head (it hid that this is a
// carton of milk); it has a wide red scarf with MILK on it, below the mouth, and a knitted beanie of its own colours that
// it takes out of a pocket and jumps into (the 'hatdive' act)
const BLUE = '#5c8ee0'
const KNIT = '#f4f7fb'
const RIB = '#d6e2f2'
const RED = '#d9534f'
const RED_D = '#b23a37'
const SCARF_INK = '#fff4ec'
const HAT: Record<Season, Pixel[]> = {
  winter: [],
  spring: [px(0, -2, 2, 2, '#f0a6bf'), px(4, -3, 2, 2, '#f5d76e'), px(8, -2, 2, 2, '#f0a6bf'), px(2, -1, 2, 1, '#6aa86a'), px(6, -1, 2, 1, '#6aa86a'), px(1, 0, 8, 1, '#6aa86a')],
  summer: [px(3, 5, 3, 2, '#1b1f2a'), px(6, 5, 3, 2, '#1b1f2a'), px(2, 5, 1, 1, '#1b1f2a'), px(9, 5, 1, 1, '#1b1f2a'), px(4, 5, 1, 1, '#6f819f')],
  autumn: [px(1, -3, 8, 1, '#d98a3d'), px(-1, -2, 12, 2, DEEP), px(0, 0, 10, 1, '#8a5a30'), px(7, -4, 1, 1, '#8a5a30')],
}
export const hatPixels = (s: Season | null | undefined): Pixel[] => (s ? HAT[s] : [])

// The scarf: a band across the body, 14 pixels wide (two more than the carton), rows 9 to 13, and a tail on the left.
// The letters are drawn apart from it and not mirrored, so MILK reads the same whichever way it faces.
export const SCARF: Pixel[] = [px(-2, 9, 14, 1, RED_D), px(-2, 10, 14, 3, RED), px(-2, 13, 14, 1, RED_D), px(-2, 14, 3, 2, RED), px(-2, 16, 3, 1, RED_D)]
const GLYPHS: Record<string, string[]> = { M: ['X.X', 'XXX', 'X.X'], I: ['X', 'X', 'X'], L: ['X.', 'X.', 'XX'], K: ['X.X', 'XX.', 'X.X'] }
export const SCARF_TEXT: Pixel[] = (() => {
  const out: Pixel[] = []
  let c = -1
  for (const ch of 'MILK') {
    const g = GLYPHS[ch] as string[]
    g.forEach((row, r) => [...row].forEach((v, i) => { if (v === 'X') out.push(px(c + i, 10 + r, 1, 1, SCARF_INK)) }))
    c += (g[0] as string).length + 1
  }
  return out
})()
export const scarfPixels = (s: Season | null | undefined): Pixel[] => (s === 'winter' ? SCARF : [])
export const scarfText = (s: Season | null | undefined): Pixel[] => (s === 'winter' ? SCARF_TEXT : [])

// The beanie it keeps in its pocket, in its own colours (white and blue like its label), seen from the front lying cuff up:
// 12 pixels wide and 8 tall, bottom on the ground. It sits in front of the carton, so the carton looks to be inside it.
export const HATCUP_W = 12
export const HATCUP_H = 8
export const HATCUP: Pixel[] = [
  px(0, 0, 12, 1, KNIT), px(0, 1, 12, 1, RIB), px(1, 1, 1, 1, KNIT), px(3, 1, 1, 1, KNIT), px(5, 1, 1, 1, KNIT), px(7, 1, 1, 1, KNIT), px(9, 1, 1, 1, KNIT), px(11, 1, 1, 1, KNIT),
  px(0, 2, 12, 1, BLUE), px(0, 3, 12, 1, KNIT), px(0, 4, 12, 1, BLUE), px(0, 5, 12, 1, KNIT), px(1, 6, 10, 1, BLUE), px(2, 7, 8, 1, '#4a78c8'),
]

// The businesslike things: glasses on the eyes and a tie, in the colour of Claude
export const GLASSES: Pixel[] = [
  px(3, 4, 3, 1, K), px(3, 7, 3, 1, K), px(3, 5, 1, 2, K), px(5, 5, 1, 2, K),
  px(6, 4, 3, 1, K), px(6, 7, 3, 1, K), px(6, 5, 1, 2, K), px(8, 5, 1, 2, K),
]
export const TIE: Pixel[] = [px(4, 9, 2, 1, DEEP), px(4, 10, 2, 4, ORANGE)]

export const HEART: Pixel[] = [[1, 0], [3, 0], [0, 1], [1, 1], [2, 1], [3, 1], [4, 1], [0, 2], [1, 2], [2, 2], [3, 2], [4, 2], [1, 3], [2, 3], [3, 3], [2, 4]].map(([c, r]) => px(c as number, r as number, 1, 1, '#f08aa8'))
// The z's of its sleep, three sizes; the "!" of a start; a bead of sweat; a drop of milk; dizzy stars; cold marks
const Z = '#8aa0c0'
export const ZEE: Pixel[][] = [
  [px(0, 0, 2, 1, Z), px(1, 1, 1, 1, Z), px(0, 2, 2, 1, Z)],
  [px(0, 0, 3, 1, Z), px(2, 1, 1, 1, Z), px(1, 2, 1, 1, Z), px(0, 3, 3, 1, Z)],
  [px(0, 0, 4, 1, Z), px(3, 1, 1, 1, Z), px(2, 2, 1, 1, Z), px(1, 3, 1, 1, Z), px(0, 4, 4, 1, Z)],
]
export const BANG: Pixel[] = [px(0, 0, 1, 4, '#e8715f'), px(0, 5, 1, 1, '#e8715f')]
export const SWEAT: Pixel[] = [px(0, 0, 1, 1, '#9fd0ff'), px(0, 1, 1, 2, '#9fd0ff')]
export const DROP: Pixel[] = [px(0, 0, 2, 1, '#6f819f'), px(0, 1, 2, 2, W), px(0, 3, 2, 1, '#6f819f')]
const STAR = '#f5d76e'
export const STARS: Pixel[][] = [
  [px(0, 2, 3, 1, STAR), px(1, 1, 1, 3, STAR), px(8, 0, 3, 1, STAR), px(9, -1, 1, 3, STAR), px(15, 3, 3, 1, STAR), px(16, 2, 1, 3, STAR)],
  [px(3, 0, 3, 1, STAR), px(4, -1, 1, 3, STAR), px(11, 2, 3, 1, STAR), px(12, 1, 1, 3, STAR), px(18, 0, 3, 1, STAR), px(19, -1, 1, 3, STAR)],
]
export const CHILL: Pixel[] = [px(-3, 5, 1, 3, '#9fd0ff'), px(-5, 6, 1, 2, '#9fd0ff'), px(12, 5, 1, 3, '#9fd0ff'), px(14, 6, 1, 2, '#9fd0ff')]

// The laptop, seen from behind: its screen faces the carton, so we see the back of the lid, and bits of code that fly up as
// it types. Small and thin: 11 by 8 pixels (a lid of 6 rows, a hinge, a base of one row and two feet). On the lid: a light
// edge, the orange mark, a blue sticker. `open` (0 to 1) is how far the lid is up.
const LID = '#4a5263'
const LID_L = '#6b7487'
const HINGE = '#2f3542'
const BASE = '#aab4c4'
export const LAPTOP_W = 11
export const LAPTOP_H = 8
export const laptopPixels = (frame: number, open = 1): Pixel[] => {
  const lid = Math.max(1, Math.round(6 * open))
  const out = [px(0, 6 - lid, 11, lid, LID)]
  if (open >= 1) {
    out.push(px(1, 0, 9, 1, LID_L), px(5, 1, 1, 3, ORANGE), px(4, 2, 3, 1, ORANGE), px(8, 4, 2, 1, BLUE), px(1, 3, 1, 1, LID_L))
    const code = [
      [px(2, -2, 1, 1, ORANGE), px(8, -4, 1, 1, KNIT)],
      [px(4, -3, 1, 1, KNIT), px(9, -2, 1, 1, ORANGE)],
      [px(6, -2, 1, 1, ORANGE), px(2, -4, 1, 1, KNIT)],
    ][((frame % 3) + 3) % 3] as Pixel[]
    out.push(...code)
  }
  out.push(px(0, 6, 11, 1, HINGE), px(-1, 7, 13, 1, BASE))
  return out
}

// The snowman (winter): built in stages, ground to head. Rows are from its top; e eye, a carrot, u button, k hat
const SNOW = [
  '...kkkk...', '...kkkk...', '..kkkkkk..',
  '...oooo...', '..oWeWeo..', '..oWWaao..', '...oooo...',
  '..oooooo..', '.oWWWWWWo.', '.oWWuWWWo.', '.oWWWWWWo.', '..oooooo..',
  '.oooooooo.', 'oWWWWWWWWo', 'oWWuWWWWWo', 'oWWWWWWWWo', '.oooooooo.',
]
export const SNOW_W = 10
export const SNOW_H = SNOW.length
const SNOW_COLOR: Record<string, string> = { o: '#8fa6bd', W: '#ffffff', k: '#2a2f3a', e: '#2a2f3a', a: ORANGE, u: '#2a2f3a' }
// Stage 1 the base, 2 the middle, 3 the head, 4 the hat, the face and the buttons
export function snowmanPixels(stage: number): Pixel[] {
  const out: Pixel[] = []
  SNOW.forEach((line, r) => {
    const need = r >= 12 ? 1 : r >= 7 ? 2 : r >= 3 ? 3 : 4
    if (stage < need) return
    let c = 0
    while (c < line.length) {
      const ch = line[c] as string
      let e = c
      while (e < line.length && line[e] === ch) e++
      // The face and the buttons come with the hat
      const key = stage < 4 && 'eau'.includes(ch) ? 'W' : ch
      if (ch !== '.') out.push(px(c, r, e - c, 1, SNOW_COLOR[key] as string))
      c = e
    }
  })
  return out
}

// ---------- What it does ----------

type Kind = 'walk' | 'look' | 'hop' | 'dance' | 'sleep' | 'wake' | 'spill' | 'peek' | 'yawn' | 'shake' | 'work' | 'build' | 'slip' | 'cheer' | 'hatdive'
type Act = { kind: Kind; d?: number; to?: number; speed?: number }

// Columns per second: a stroll and a run
const STROLL = 3.2
const RUN = 8

// Calm: a stroll with a look around, hops, a dance, a sleep, a spill of milk, and a spell of work at the laptop
const CALM: Act[] = [
  { kind: 'walk', to: 0.3, speed: STROLL }, { kind: 'look', d: 3.6 }, { kind: 'hop', d: 2.4 },
  { kind: 'walk', to: 0.62, speed: STROLL }, { kind: 'spill', d: 4.2 },
  { kind: 'walk', to: 0.92, speed: RUN }, { kind: 'dance', d: 4.4 },
  { kind: 'walk', to: 0.74, speed: STROLL }, { kind: 'sleep', d: 9 }, { kind: 'wake', d: 1.6 },
  { kind: 'walk', to: 0.04, speed: RUN }, { kind: 'peek', d: 3 },
  { kind: 'walk', to: 0.3, speed: STROLL }, { kind: 'work', d: 9 }, { kind: 'cheer', d: 2.2 },
  { kind: 'walk', to: 0.5, speed: STROLL }, { kind: 'look', d: 3.6 },
]
// Tired (200k and more): slow, yawns, sweats, dozes more
const TIRED: Act[] = [
  { kind: 'walk', to: 0.35, speed: STROLL * 0.5 }, { kind: 'yawn', d: 2.4 },
  { kind: 'walk', to: 0.6, speed: STROLL * 0.5 }, { kind: 'sleep', d: 12 }, { kind: 'wake', d: 1.6 },
  { kind: 'walk', to: 0.8, speed: STROLL * 0.5 }, { kind: 'yawn', d: 2.4 }, { kind: 'look', d: 3 },
  { kind: 'walk', to: 0.5, speed: STROLL * 0.5 }, { kind: 'sleep', d: 8 }, { kind: 'wake', d: 1.6 },
]
// Overloaded (400k and more): runs about, trembles, spills milk, types in a hurry
const OVERLOADED: Act[] = [
  { kind: 'walk', to: 0.15, speed: RUN * 1.2 }, { kind: 'shake', d: 2.6 },
  { kind: 'walk', to: 0.85, speed: RUN * 1.2 }, { kind: 'spill', d: 4.2 },
  { kind: 'walk', to: 0.4, speed: RUN * 1.2 }, { kind: 'work', d: 6 }, { kind: 'shake', d: 2.6 },
  { kind: 'walk', to: 0.9, speed: RUN * 1.2 }, { kind: 'shake', d: 2.6 },
  { kind: 'walk', to: 0.5, speed: RUN }, { kind: 'yawn', d: 2 },
]
// Winter adds a snowman to build and a patch of ice to slip on, after the third act of the calm script
const WINTER_EXTRA: Act[] = [{ kind: 'walk', to: 0.2, speed: STROLL }, { kind: 'build', d: 9.5 }, { kind: 'walk', to: 0.45, speed: STROLL }, { kind: 'hatdive', d: 7.6 }, { kind: 'walk', to: 0.7, speed: STROLL }, { kind: 'slip', d: 4.4 }]
const SCRIPTS: Record<Mood, Act[]> = { 0: CALM, 1: TIRED, 2: OVERLOADED }
const scriptFor = (mood: Mood, season: Season | null): Act[] => (mood === 0 && season === 'winter' ? [...CALM.slice(0, 3), ...WINTER_EXTRA, ...CALM.slice(3)] : SCRIPTS[mood])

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
  // Lying on its side, head to the right (1) or to the left (-1); the lean in pixels at the top (towards where it faces)
  lying: 0 | 1 | -1
  lean: number
  // 0 none, else the frame (1 or 2) of dizzy stars
  stars: 0 | 1 | 2
  // The laptop: the typing frame (or -1 while it is in the pocket), how far it has flown out (0 pocket, 1 on the ground)
  // and how far its lid is up; glasses and tie go with the open lid
  laptop: number
  laptopFly: number
  laptopOpen: number
  shiver: boolean
  // The snowman standing near: its centre column and stage (0 none)
  snow: { x: number; stage: number } | null
  // A patch of ice on the ground, from column to column
  ice: { x0: number; x1: number } | null
  // Its beanie on the ground: where, and how far it has flown out of the pocket (0 pocket, 1 on the ground)
  hat: { x: number; fly: number } | null
}

type Slot = { kind: Kind; t0: number; d: number; x0: number; x1: number; dir: 1 | -1; speed: number; aux?: number }
export type Plan = { slots: Slot[]; total: number; columns: number; mood: Mood; snow: { x: number; t0: number; d: number } | null }

const STEP = 0.62
const HALF = (SPRITE_W * PX_W) / 2 // half of the carton's width in columns

// The timeline for a region `columns` wide: where it is and what it does at every second of one loop
export function buildPlan(columns: number, mood: Mood, season: Season | null = null): Plan {
  const lo = HALF + 1
  const hi = Math.max(lo + 1, columns - HALF - 1)
  const xAt = (fr: number) => lo + (hi - lo) * fr
  const slots: Slot[] = []
  let snow: Plan['snow'] = null
  let t = 0
  let x = xAt(0.5)
  let dir: 1 | -1 = 1
  for (const a of scriptFor(mood, season)) {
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
      let x1 = x
      if (a.kind === 'slip') {
        // Slides on in the way it walks; turns back if the ice would take it past the edge
        if (x + dir * 3.8 > hi || x + dir * 3.8 < lo) dir = (dir * -1) as 1 | -1
        x1 = x + dir * 3.8
      }
      slots.push({ kind: a.kind, t0: t, d, x0: x, x1, dir, speed: 0, aux: a.kind === 'hatdive' ? Math.max(2.2, Math.min(columns - 2.2, x + (x < columns / 2 ? 2.8 : -2.8))) : undefined })
      if (a.kind === 'build') snow = { x: Math.max(1.5, Math.min(columns - 1.5, x + (x < columns / 2 ? 2.6 : -2.6))), t0: t, d }
      t += d
      x = x1
    }
  }
  return { slots, total: Math.max(t, 8), columns, mood, snow }
}

const clamp01 = (v: number) => Math.max(0, Math.min(1, v))
const hopAt = (u: number, every: number, h: number) => Math.abs(Math.sin((Math.PI * u) / every)) * h
const NONE = { lying: 0 as const, lean: 0, stars: 0 as const, laptop: -1, laptopFly: 0, laptopOpen: 0, shiver: false, snow: null, ice: null, hat: null }

// The pose at `time` seconds into the loop (any number: it wraps)
export function poseAt(plan: Plan, time: number): Pose {
  const t = ((time % plan.total) + plan.total) % plan.total
  const s = plan.slots.find(k => t >= k.t0 && t < k.t0 + k.d) ?? (plan.slots[plan.slots.length - 1] as Slot)
  const u = t - s.t0
  const p: Pose = { x: s.x0, lift: 0, dir: s.dir, eyes: 'open', mouth: 'flat', zs: 0, heart: -1, bang: false, sweat: plan.mood > 0, drops: [], ...NONE }
  switch (s.kind) {
    case 'walk': {
      const run = s.speed > 6
      p.x = s.x0 + (s.x1 - s.x0) * clamp01(u / s.d)
      p.lift = hopAt(u, run ? 0.34 : STEP, run ? 0.24 : 0.11)
      if (plan.mood === 1) p.eyes = 'blink'
      break
    }
    case 'look':
      p.dir = (u > 0.8 && u < 1.9 ? -s.dir : u > 2.6 && u < 3.0 ? -s.dir : s.dir) as 1 | -1
      break
    case 'hop':
      p.lift = hopAt(u, 0.8, 0.33)
      p.mouth = 'smile'
      break
    case 'dance':
      p.lift = hopAt(u, 0.55, 0.22)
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
      p.lift = hopAt(u, 0.8, 0.38)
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
    case 'work':
      Object.assign(p, workPose(u, plan.mood === 2, s.d))
      break
    case 'cheer':
      p.lift = hopAt(u, 0.55, 0.3)
      p.mouth = 'smile'
      p.heart = Math.floor(u / 0.55) % 2 === 0 ? 0 : 1
      break
    case 'build':
      // Rolls the snow to and fro, then hops about the finished snowman
      p.x = s.x0 + (u < 6 ? Math.sin(u * 2.2) * 0.5 : 0)
      p.lift = u < 6 ? hopAt(u, 0.45, 0.06) : hopAt(u, 0.6, 0.3)
      p.mouth = u > 7.4 ? 'smile' : 'flat'
      p.dir = (plan.snow && plan.snow.x > s.x0 ? 1 : -1) as 1 | -1
      break
    case 'slip':
      Object.assign(p, slipPose(s, u))
      break
    case 'hatdive':
      Object.assign(p, hatDivePose(s, u))
      break
  }
  if (plan.snow && t >= plan.snow.t0) {
    const q = t - plan.snow.t0
    // The stages come as it works; it stands from the end of the loop's act to the start of the next loop
    p.snow = { x: plan.snow.x, stage: q < 1.5 ? 0 : q < 3.5 ? 1 : q < 5.5 ? 2 : q < 7 ? 3 : 4 }
  }
  // A blink every few seconds, but not while asleep or yawning
  if (p.eyes === 'open' && t % 3.7 > 3.54) p.eyes = 'blink'
  return p
}

// At the laptop: it takes it out of its pocket (0.8 s), opens it (0.4 s), puts on glasses and a tie, types, and at the end
// of a spell of length `d` closes it and puts it away. A turn that is still running has no end (`d` null).
export function workPose(u: number, hurry = false, d: number | null = null): Partial<Pose> {
  let fly = clamp01(u / 0.8)
  let open = clamp01((u - 0.8) / 0.4)
  if (d !== null && u > d - 1) {
    const q = u - (d - 1)
    open = Math.min(open, 1 - clamp01(q / 0.4))
    fly = Math.min(fly, 1 - clamp01((q - 0.4) / 0.6))
  }
  const beat = hurry ? 0.14 : 0.3
  const typing = open >= 1
  return {
    laptop: fly > 0 ? (typing ? Math.floor(u / beat) % 3 : 0) : -1,
    laptopFly: fly,
    laptopOpen: open,
    lift: typing && Math.floor(u / beat) % 2 === 1 ? 0.04 : 0,
    eyes: 'open',
    mouth: 'flat',
    sweat: hurry,
  }
}

// The laptop being put away `s` seconds after a turn ended
export function stowPose(s: number): Partial<Pose> {
  const open = 1 - clamp01(s / 0.4)
  const fly = 1 - clamp01((s - 0.4) / 0.6)
  return fly > 0 ? { laptop: 0, laptopFly: fly, laptopOpen: open } : {}
}

// The beanie: it comes out of the pocket and lands on the ground (0.8 s), the carton hops with joy, jumps in (it lands at 2.6 s
// and the beanie, drawn over its lower part, hides its feet), dozes in it with z's, pops out (6.0 s) and puts the beanie away
function hatDivePose(s: Slot, u: number): Partial<Pose> {
  const hx = s.aux ?? s.x0
  const toward: 1 | -1 = hx >= s.x0 ? 1 : -1
  const fly = u < 0.8 ? u / 0.8 : u < 6.8 ? 1 : clamp01(1 - (u - 6.8) / 0.7)
  const hat = { x: hx, fly }
  const base = { hat, dir: toward, mouth: 'smile' as const }
  if (u < 0.8) return base
  if (u < 1.8) return { ...base, lift: hopAt(u - 0.8, 0.5, 0.25) }
  if (u < 2.6) {
    const k = (u - 1.8) / 0.8
    return { ...base, x: s.x0 + (hx - s.x0) * k, lift: Math.sin(Math.PI * k) * 0.55 }
  }
  if (u < 6.0) {
    return { ...base, x: hx + Math.sin(u * 2) * 0.04, eyes: 'closed', mouth: 'flat', zs: u > 3.2 ? Math.min(3, Math.floor(((u - 3.2) % 2.4) / 0.6)) : 0 }
  }
  if (u < 6.8) {
    const k = (u - 6.0) / 0.8
    return { ...base, x: hx + (s.x0 - hx) * k, lift: Math.sin(Math.PI * k) * 0.5, bang: k < 0.5, dir: (s.x0 >= hx ? 1 : -1) as 1 | -1 }
  }
  return { hat, x: s.x0, dir: (s.x0 >= hx ? 1 : -1) as 1 | -1, mouth: 'smile' }
}

// On the ice: a few steps, a long slide with the arms of a windmill (a bang), a fall on its back, stars, and up again
function slipPose(s: Slot, u: number): Partial<Pose> {
  const ice = { x0: Math.min(s.x0, s.x1) + 0.4, x1: Math.max(s.x0, s.x1) + 1.2 }
  const slide = clamp01((u - 0.7) / 0.9)
  const x = s.x0 + s.dir * (0.5 * clamp01(u / 0.7) + 3.3 * slide * slide)
  if (u < 0.7) return { x, ice, lift: hopAt(u, STEP, 0.1) }
  if (u < 1.6) return { x, ice, lean: -slide * 5, bang: true, mouth: 'open', lift: 0.05 }
  if (u < 3.4) return { x: s.x1, ice, lying: (-s.dir) as 1 | -1, stars: (Math.floor(u / 0.3) % 2 === 0 ? 1 : 2) as 1 | 2, eyes: 'closed' }
  return { x: s.x1, ice, lean: Math.sin((u - 3.4) * 18) * 2, mouth: 'open' }
}

// ---------- What a click does ----------

export type Reaction = 'fall' | 'startle' | 'dance'
export const REACTION_S: Record<Reaction, number> = { fall: 3.0, startle: 1.2, dance: 4.4 }

// A reaction laid over the pose it was in (`base`): tips over and lies dizzy, or jumps with a bang, or dances
export function reactionPose(kind: Reaction, u: number, base: Pose): Pose {
  const p: Pose = { ...base, drops: [], zs: 0, heart: -1, bang: false, laptop: -1, laptopFly: 0, laptopOpen: 0, shiver: false, lying: 0, lean: 0, stars: 0 }
  if (kind === 'startle') {
    p.lift = hopAt(u, 0.6, 0.45)
    p.bang = true
    p.mouth = 'open'
  } else if (kind === 'dance') {
    p.lift = hopAt(u, 0.55, 0.22)
    p.x = base.x + Math.sin(u * 11) * 0.12
    p.mouth = 'smile'
    p.heart = Math.floor(u / 0.55) % 2 === 0 ? 0 : 1
  } else if (u < 0.45) {
    // wobbles, harder and harder
    p.lean = Math.sin(u * 30) * (1 + u * 6)
    p.mouth = 'open'
    p.bang = true
  } else if (u < 2.3) {
    p.lying = base.dir
    p.stars = Math.floor(u / 0.3) % 2 === 0 ? 1 : 2
    p.eyes = 'closed'
    p.lift = 0
  } else {
    p.lean = Math.sin((u - 2.3) * 18) * 2
    p.mouth = 'open'
  }
  return p
}
