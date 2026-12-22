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
// What kind of tool runs, for what the carton holds; anything else is work at the laptop
export type Doing = 'read' | 'run' | 'web' | null
export const toolKind = (tool: string): Doing =>
  /^(Read|Grep|Glob|LS)$/.test(tool) ? 'read' : /^(Bash|PowerShell)$/.test(tool) ? 'run' : /^(WebFetch|WebSearch)$|Browser|chrome/.test(tool) ? 'web' : null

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
]
export const SPRITE_W = 10
// the body and two rows of legs under it
export const SPRITE_H = SPRITE.length + 2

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
const KNIT = '#f4f7fb'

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

// ---------- Arms, legs and what it holds ----------

const LIMB = '#8fa0bf'
const HAND = '#f7f9fc'
const FOOT = '#6f819f'
// 0 standing, 1 the back foot up, 2 the front foot up, 3 both legs out (in the air or on its back)
export type Legs = 0 | 1 | 2 | 3
export const legPixels = (l: Legs): Pixel[] => {
  if (l === 3) return [px(1, 16, 2, 1, LIMB), px(7, 16, 2, 1, LIMB), px(0, 17, 2, 1, FOOT), px(8, 17, 2, 1, FOOT)]
  const leg = (c: number, up: boolean) => (up ? [px(c, 16, 3, 1, FOOT)] : [px(c, 16, 2, 1, LIMB), px(c, 17, 3, 1, FOOT)])
  return [...leg(l === 1 ? 1 : 2, l === 1), ...leg(l === 2 ? 7 : 6, l === 2)]
}

// Where a hand is: hanging, swung forward or back, out to the side, up, up and further (the other half of a wave), reaching
// forward, reaching forward and lower, at the mouth
export type Arm = 'down' | 'swing' | 'back' | 'out' | 'up' | 'wave' | 'fwd' | 'low' | 'mouth'
// The front arm (the side it faces), from the shoulder at column 10; the other one is its mirror
const ARM: Record<Arm, [number, number, number, number, string][]> = {
  down: [[10, 9, 2, 1, LIMB], [11, 10, 2, 2, LIMB], [11, 12, 2, 2, HAND]],
  swing: [[10, 9, 2, 1, LIMB], [11, 10, 2, 1, LIMB], [12, 11, 2, 2, HAND]],
  back: [[10, 9, 1, 3, LIMB], [9, 12, 2, 2, HAND]],
  out: [[10, 10, 3, 2, LIMB], [13, 9, 2, 3, HAND]],
  up: [[10, 9, 2, 1, LIMB], [11, 7, 2, 2, LIMB], [12, 4, 2, 3, HAND]],
  wave: [[10, 9, 2, 1, LIMB], [11, 8, 3, 1, LIMB], [13, 5, 2, 3, HAND]],
  fwd: [[10, 10, 2, 2, LIMB], [12, 9, 2, 3, HAND]],
  low: [[10, 11, 2, 2, LIMB], [12, 12, 2, 2, HAND]],
  mouth: [[10, 10, 2, 2, LIMB], [9, 9, 2, 1, LIMB], [7, 8, 2, 2, HAND]],
}
export const armPixels = (front: Arm, rear: Arm): Pixel[] => [
  ...ARM[rear].map(([c, r, w, h, col]) => px(SPRITE_W - c - w, r, w, h, col)),
  ...ARM[front].map(([c, r, w, h, col]) => px(c, r, w, h, col)),
]

export type Item = 'glass' | 'hammer' | 'spyglass' | 'mug' | 'spark' | 'cookie' | 'book' | 'camera' | 'photo' | 'can' | 'icecream'
const WOOD = '#a5744a'
const STEEL = '#aab4c4'
const GLASS_C = '#bfe3f7'
// What is in its front hand (or flying over its head, the spark), in the sprite's own grid; `f` is the frame
export const itemPixels = (item: Item, f: number, arm: Arm): Pixel[] => {
  if (item === 'glass') return [px(13, 5, 3, 1, STEEL), px(12, 6, 1, 3, STEEL), px(16, 6, 1, 3, STEEL), px(13, 6, 3, 3, GLASS_C), px(13, 9, 3, 1, STEEL), px(13, 6, 1, 1, KNIT)]
  if (item === 'hammer') {
    return arm === 'up'
      ? [px(12, 2, 1, 3, WOOD), px(11, 0, 3, 2, STEEL)]
      : [px(14, 11, 2, 1, WOOD), px(16, 10, 2, 3, STEEL), ...(f % 2 ? [px(18, 9, 1, 1, '#f5d76e'), px(19, 12, 1, 1, '#f5d76e'), px(17, 14, 1, 1, '#f5d76e')] : [])]
  }
  if (item === 'spyglass') return [px(8, 5, 3, 2, WOOD), px(11, 4, 3, 3, BLUE), px(14, 3, 2, 5, STEEL)]
  if (item === 'mug') {
    const top = arm === 'mouth' ? 7 : 8
    const left = arm === 'mouth' ? 6 : 12
    const steam = arm === 'mouth' ? [] : f % 2 ? [px(left + 1, top - 3, 1, 1, KNIT), px(left + 2, top - 2, 1, 1, KNIT)] : [px(left + 2, top - 3, 1, 1, KNIT), px(left + 1, top - 2, 1, 1, KNIT)]
    return [px(left, top, 3, 3, ORANGE), px(left, top, 3, 1, DEEP), px(left + 3, top + 1, 1, 1, ORANGE), ...steam]
  }
  if (item === 'cookie') {
    // bitten twice: `f` is how much is gone (0, 1, 2), then only crumbs
    if (f >= 3) return [px(12, 13, 1, 1, COOKIE), px(14, 15, 1, 1, COOKIE), px(11, 16, 1, 1, COOKIE)]
    const [c, r] = arm === 'mouth' ? [6, 6] : [12, 7]
    const rows: [number, number, number][] = [[1, 0, 3], [0, 1, 5], [0, 2, 5], [0, 3, 5], [1, 4, 3]]
    return [...rows.map(([dx, dy, w]) => px(c + dx + (dy < 3 ? f : 0), r + dy, Math.max(1, w - (dy < 3 ? f : 0)), 1, COOKIE)), px(c + 2, r + 3, 1, 1, CHOCO), px(c + 3, r + 1, 1, 1, CHOCO)]
  }
  if (item === 'book') return [px(10, 8, 4, 5, '#8a3f5c'), px(14, 8, 4, 5, '#8a3f5c'), px(11, 9, 3, 3, CREAM), px(14, 9, 3, 3, CREAM), px(13, 8, 1, 5, DEEP), ...(f % 2 ? [px(14, 6, 1, 3, CREAM_SHADE)] : [])]
  if (item === 'camera') {
    // held beside the face, never over it
    return [px(12, 4, 3, 1, STEEL), px(17, 4, 1, 1, ORANGE), px(11, 5, 8, 5, K), px(13, 6, 4, 3, STEEL), px(14, 6, 2, 3, BLUE), px(14, 6, 1, 1, KNIT)]
  }
  if (item === 'photo') {
    // the picture it took: a little apricot dog on blue
    return [px(11, 2, 8, 9, '#ffffff'), px(12, 3, 6, 6, '#9fd0ff'), px(12, 7, 6, 2, '#7fbf6a'), px(13, 4, 1, 1, '#d9823f'), px(16, 4, 1, 1, '#d9823f'), px(13, 5, 4, 2, '#f2b366'), px(14, 5, 1, 1, K), px(16, 5, 1, 1, K), px(14, 7, 2, 1, '#ffe2b5')]
  }
  if (item === 'can') return [px(12, 9, 4, 4, '#6fae9f'), px(11, 8, 1, 3, '#6fae9f'), px(16, 10, 1, 1, '#6fae9f'), px(17, 9, 2, 1, '#6fae9f'), ...(f % 2 ? [px(18, 11, 1, 1, '#9fd0ff'), px(19, 13, 1, 1, '#9fd0ff')] : [px(19, 11, 1, 1, '#9fd0ff'), px(18, 14, 1, 1, '#9fd0ff')])]
  if (item === 'icecream') {
    const [c, r] = arm === 'mouth' ? [6, 4] : [12, 4]
    return [px(c + 1, r, 2, 1, '#f08aa8'), px(c, r + 1, 4, 2, '#f08aa8'), px(c, r + 3, 4, 1, CREAM), px(c, r + 4, 4, 1, COOKIE), px(c + 1, r + 5, 2, 2, COOKIE), ...(f % 4 === 3 ? [px(c + 4, r + 4, 1, 2, '#f08aa8')] : [])]
  }
  // Claude's spark, tossed from hand to hand
  const [c, r] = [[12, 3], [10, -2], [4, -4], [-2, -2], [-4, 3], [-2, -2], [4, -4], [10, -2]][f % 8] as [number, number]
  return [px(c + 1, r - 1, 1, 3, ORANGE), px(c, r, 3, 1, ORANGE)]
}
const COOKIE = '#d9a05b'
const CHOCO = '#6b4226'

// The giant mug, bigger than the carton's lower half: a handle, coffee at the rim, a little heart on it. 16 by 13 pixels
export const BIG_W = 16
export const BIG_H = 13
export const bigMug: Pixel[] = [
  px(1, 0, 12, 1, CREAM), px(2, 1, 10, 1, CHOCO), px(1, 1, 1, 1, CREAM), px(12, 1, 1, 1, CREAM),
  px(1, 2, 12, 10, ORANGE), px(2, 12, 10, 1, DEEP), px(1, 11, 12, 1, DEEP),
  px(13, 3, 3, 1, ORANGE), px(15, 4, 1, 4, ORANGE), px(13, 8, 3, 1, ORANGE),
  px(4, 5, 2, 1, CREAM), px(8, 5, 2, 1, CREAM), px(3, 6, 8, 1, CREAM), px(4, 7, 6, 1, CREAM), px(5, 8, 4, 1, CREAM), px(6, 9, 2, 1, CREAM),
]
// Three curls of steam that drift up; rows above the mug's rim are negative
export const steam = (f: number): Pixel[] =>
  [3, 7, 10].flatMap((c, i) => [0, 1, 2].map(k => {
    const h = (f + i * 2 + k * 3) % 9
    return px(c + (Math.floor((h + i) / 2) % 2), -2 - h, 1, 2, h > 5 ? '#8aa0c0' : KNIT)
  }))

// A drawing written as rows of letters, turned into runs of one colour
const art = (lines: string[], colors: Record<string, string>): Pixel[] =>
  lines.flatMap((line, r) => {
    const out: Pixel[] = []
    let c = 0
    while (c < line.length) {
      const ch = line[c] as string
      let e = c
      while (e < line.length && line[e] === ch) e++
      if (ch !== '.') out.push(px(c, r, e - c, 1, colors[ch] as string))
      c = e
    }
    return out
  })

// Two dogs come to visit, both drawn looking left. An akita: red with a cream muzzle and chest, pointed ears, the tail curled
// over its back. A German small spitz (pomeranian): a round apricot ball of fluff with a big ruff. `step` 0 stands, 1 and 2
// walk; `wag` moves the tail
const DOG = { R: '#d9823f', W: '#fbf1dd', P: '#f2b366', L: '#ffe2b5', k: '#2b2320', p: '#f08aa8' }
export const AKITA_W = 15
export const AKITA_H = 12
export const akitaPixels = (step: 0 | 1 | 2, wag: boolean): Pixel[] => [
  ...art([
    '..R...R',
    '.RWR.RWR',
    '.RRRRRRR',
    '.RkRRRkR',
    'WWRRRRRW',
    'kWWWRWWWRRRRRR',
    '.WWpWWWRRRRRRR',
    '..WWWWWRRRRRRR',
    '...WWWWRRRRRRR',
    '...RWWWWWWWRRR',
  ], DOG),
  // the curl of the tail
  ...art(wag ? ['.WW.', 'WRRW', 'W.RR', '..RR'] : ['..WW', '.WRRW', '.W.RR', '...RR'], DOG).map(p => ({ ...p, c: p.c + 9, r: p.r + 1 })),
  ...art(step === 1 ? ['..RR..RR..RR.RR', '..WW..WW..WW.WW'] : step === 2 ? ['....RRRR....RR', '....WWWW....WW'] : ['...RR.RR...RR.R', '...WW.WW...WW.W'], DOG).map(p => ({ ...p, r: p.r + 10 })),
]
export const POM_W = 11
export const POM_H = 9
export const pomPixels = (step: 0 | 1 | 2, wag: boolean): Pixel[] => [
  ...art([
    '.P...P',
    '.PPPPP',
    'PPPPPPPL',
    'PkPPPkPLP',
    'LLLkLLPPPP',
    'LLLpLLPPPP',
    '.LLLLLPPPP',
    '..LLLPPPP',
  ], DOG),
  ...art(wag ? ['LL.', 'LPPL', '.PPL', '.PP'] : ['.LL', 'LPPL', 'LPPL', '.PP'], DOG).map(p => ({ ...p, c: p.c + 7, r: p.r + 1 })),
  ...art(step === 1 ? ['.L...L.L.L'] : step === 2 ? ['...LL...LL'] : ['..L.L..L.L'], DOG).map(p => ({ ...p, r: p.r + 8 })),
]

// Bedtime: a nightcap whose end droops, and a blanket with stars up to under the mouth
export const NIGHTCAP: Pixel[] = [px(1, 0, 8, 1, KNIT), px(1, -1, 8, 1, '#7b6bc4'), px(2, -2, 6, 1, '#7b6bc4'), px(1, -3, 4, 1, '#7b6bc4'), px(-1, -2, 3, 1, '#7b6bc4'), px(-2, -1, 2, 2, KNIT)]
export const BLANKET: Pixel[] = [px(-3, 10, 16, 1, KNIT), px(-3, 11, 16, 7, '#5f6fb5'), px(-1, 13, 1, 1, '#f5d76e'), px(5, 15, 1, 1, '#f5d76e'), px(10, 12, 1, 1, '#f5d76e')]
export const CANDLE = (f: number): Pixel[] => [px(0, 4, 2, 4, CREAM), px(-1, 8, 4, 1, STEEL), px(0, f % 2 ? 1 : 2, 1, f % 2 ? 3 : 2, '#f5a742'), px(1, 2, 1, 2, '#f5d76e')]
export const SUN = (f: number): Pixel[] => [px(2, 2, 3, 4, '#f5d76e'), px(1, 3, 5, 2, '#f5d76e'), ...(f % 2 ? [px(3, 0, 1, 1, '#f5c14e'), px(3, 7, 1, 1, '#f5c14e'), px(-1, 4, 1, 1, '#f5c14e'), px(7, 4, 1, 1, '#f5c14e')] : [px(0, 1, 1, 1, '#f5c14e'), px(6, 1, 1, 1, '#f5c14e'), px(0, 6, 1, 1, '#f5c14e'), px(6, 6, 1, 1, '#f5c14e')])]
export const TWINKLE = (f: number): Pixel[] => (f % 2 ? [px(1, 0, 1, 3, '#f5d76e'), px(0, 1, 3, 1, '#f5d76e')] : [px(1, 1, 1, 1, '#f5d76e')])

export const FLASH: Pixel[] = [px(20, 4, 1, 7, '#ffffff'), px(17, 7, 7, 1, '#ffffff'), px(18, 5, 1, 1, '#ffffff'), px(22, 5, 1, 1, '#ffffff'), px(18, 9, 1, 1, '#ffffff'), px(22, 9, 1, 1, '#ffffff')]
// A flower in a pot, grown in stages (0 just the pot, 3 in bloom); 7 by 11 pixels
export const FLOWER_W = 7
export const FLOWER_H = 11
export const flowerPixels = (stage: number): Pixel[] => [
  px(1, 8, 5, 1, '#a9563a'), px(2, 9, 3, 2, '#c96f4a'),
  ...(stage >= 1 ? [px(3, 6, 1, 2, '#6aa86a')] : []),
  ...(stage >= 2 ? [px(3, 3, 1, 3, '#6aa86a'), px(1, 5, 2, 1, '#6aa86a'), px(4, 4, 2, 1, '#6aa86a')] : []),
  ...(stage >= 3 ? [px(2, 0, 3, 1, '#f0a6bf'), px(1, 1, 5, 1, '#f0a6bf'), px(2, 2, 3, 1, '#f0a6bf'), px(3, 1, 1, 1, '#f5d76e')] : []),
]
export const butterfly = (f: number): Pixel[] => (f % 2 ? [px(0, 0, 2, 2, '#c9a6ee'), px(3, 0, 2, 2, '#c9a6ee'), px(2, 1, 1, 2, K)] : [px(1, 0, 1, 2, '#c9a6ee'), px(3, 0, 1, 2, '#c9a6ee'), px(2, 1, 1, 2, K)])
const LEAF = ['#d98a3d', '#b8583a', '#e0a93f']
export const PILE_W = 14
export const leafPile: Pixel[] = [px(5, 0, 4, 1, LEAF[2] as string), px(3, 1, 7, 1, LEAF[0] as string), px(10, 1, 1, 1, LEAF[1] as string), px(2, 2, 5, 1, LEAF[1] as string), px(7, 2, 5, 1, LEAF[2] as string), px(0, 3, 4, 1, LEAF[0] as string), px(4, 3, 6, 1, LEAF[1] as string), px(10, 3, 4, 1, LEAF[0] as string)]
export const flyingLeaves = (u: number): Pixel[] => [-6, -3, 2, 7, 11, 14].map((c, i) => px(c, Math.round(14 - 16 * u + 12 * u * u) + (i % 3) * 2, 2, 1, LEAF[i % 3] as string))

export const SPARKS: Pixel[] = [px(-4, 3, 1, 1, '#f5d76e'), px(13, 2, 1, 1, '#f5d76e'), px(-3, 12, 1, 1, '#f5d76e'), px(14, 13, 1, 1, '#f5d76e')]
export const MOON: Pixel[] = [px(1, 0, 3, 1, '#f5d76e'), px(0, 1, 2, 3, '#f5d76e'), px(1, 4, 3, 1, '#f5d76e')]

// What it wears in each season (rows above the sprite are negative). Winter: no hat on the head (it hid that this is a
// carton of milk); it has a wide red scarf with MILK on it, below the mouth, and a knitted beanie of its own colours that
// it takes out of a pocket and puts on (the 'hatwear' act)
const BLUE = '#5c8ee0'
const RIB = '#d6e2f2'
const RED = '#d9534f'
const RED_D = '#b23a37'
const RED_HAT = '#d9534f'
const HAT: Record<Season, Pixel[]> = {
  winter: [],
  spring: [px(0, -2, 2, 2, '#f0a6bf'), px(4, -3, 2, 2, '#f5d76e'), px(8, -2, 2, 2, '#f0a6bf'), px(2, -1, 2, 1, '#6aa86a'), px(6, -1, 2, 1, '#6aa86a'), px(1, 0, 8, 1, '#6aa86a')],
  summer: [px(2, -3, 6, 1, '#e8c56a'), px(1, -2, 8, 1, '#e8c56a'), px(1, -1, 8, 1, RED_HAT), px(-2, 0, 14, 1, '#e8c56a'), px(0, 1, 10, 1, '#c9a24a')],
  autumn: [px(1, -3, 8, 1, '#d98a3d'), px(-1, -2, 12, 2, DEEP), px(0, 0, 10, 1, '#8a5a30'), px(7, -4, 1, 1, '#8a5a30')],
}
export const hatPixels = (s: Season | null | undefined): Pixel[] => (s ? HAT[s] : [])

// The scarf: a band across the body, 12 pixels wide (two more than the carton), rows 9 to 13, and a tail on the left
export const SCARF: Pixel[] = [px(-1, 9, 12, 1, RED_D), px(-1, 10, 12, 3, RED), px(-1, 13, 12, 1, RED_D), px(-1, 14, 3, 2, RED), px(-1, 16, 3, 1, RED_D)]
export const scarfPixels = (s: Season | null | undefined): Pixel[] => (s === 'winter' ? SCARF : [])

// The beanie it keeps in its pocket, in its own colours (white and blue like its label): it takes it out, throws it up and puts
// it ON its head (the 'hatwear' act), wears it for a while, and takes it off again. Rows above the sprite are negative.
const KNIT_BLUE = '#8fb8ff'
export const HEAD_HAT: Pixel[] = [
  px(3, -4, 4, 1, BLUE), px(2, -3, 6, 1, BLUE), px(1, -2, 8, 1, BLUE), px(1, -1, 9, 1, KNIT),
  px(3, -4, 1, 1, KNIT_BLUE), px(5, -3, 1, 1, KNIT_BLUE), px(2, -2, 1, 1, KNIT_BLUE), px(7, -2, 1, 1, KNIT_BLUE),
  px(0, 0, 10, 2, BLUE), px(1, 0, 1, 2, KNIT_BLUE), px(3, 0, 1, 2, KNIT_BLUE), px(5, 0, 1, 2, KNIT_BLUE), px(7, 0, 1, 2, KNIT_BLUE), px(9, 0, 1, 2, KNIT_BLUE),
]
// The bobble stands up while it is still and flops down on a hop
export const bobble = (flop: boolean): Pixel[] => (flop ? [px(0, -4, 3, 2, KNIT)] : [px(2, -5, 2, 2, KNIT)])
// The businesslike thing: a tie (glasses were dropped: at this size they blotted out its face)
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

type Kind = 'walk' | 'look' | 'hop' | 'dance' | 'sleep' | 'wake' | 'spill' | 'peek' | 'yawn' | 'shake' | 'work' | 'build' | 'slip' | 'cheer' | 'hatwear' | 'wave' | 'juggle' | 'coffee' | 'stretch' | 'bigcup' | 'cookie' | 'book' | 'nap' | 'dogs' | 'photo' | 'flower' | 'icecream' | 'leaves'
type Act = { kind: Kind; d?: number; to?: number; speed?: number }

// Columns per second: a stroll and a run
const STROLL = 3.2
const RUN = 8

// Calm: a stroll with a look around, hops, a dance, a sleep, a spill of milk, and a spell of work at the laptop
const CALM: Act[] = [
  { kind: 'walk', to: 0.3, speed: STROLL }, { kind: 'look', d: 3.6 }, { kind: 'hop', d: 2.4 },
  { kind: 'wave', d: 2.8 }, { kind: 'walk', to: 0.45, speed: STROLL }, { kind: 'juggle', d: 5.2 },
  { kind: 'walk', to: 0.62, speed: STROLL }, { kind: 'spill', d: 4.2 },
  { kind: 'walk', to: 0.92, speed: RUN }, { kind: 'dance', d: 4.4 },
  { kind: 'walk', to: 0.74, speed: STROLL }, { kind: 'sleep', d: 9 }, { kind: 'wake', d: 1.6 },
  { kind: 'walk', to: 0.04, speed: RUN }, { kind: 'peek', d: 3 },
  { kind: 'walk', to: 0.3, speed: STROLL }, { kind: 'work', d: 9 }, { kind: 'cheer', d: 2.2 },
  { kind: 'walk', to: 0.6, speed: STROLL }, { kind: 'coffee', d: 6.4 }, { kind: 'stretch', d: 2.4 },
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
const WINTER_EXTRA: Act[] = [{ kind: 'walk', to: 0.2, speed: STROLL }, { kind: 'build', d: 9.5 }, { kind: 'walk', to: 0.45, speed: STROLL }, { kind: 'hatwear', d: 9 }, { kind: 'walk', to: 0.7, speed: STROLL }, { kind: 'slip', d: 4.4 }]
// The time of day, by the person's own clock
export type DayPart = 'morning' | 'day' | 'evening' | 'night'
export const dayPart = (hour: number): DayPart => (hour >= 23 || hour < 6 ? 'night' : hour < 11 ? 'morning' : hour < 18 ? 'day' : 'evening')
// What each part of the day adds near the start of the calm loop: the giant mug in the morning, a cookie by day, a book by
// candlelight in the evening
const to = (at: number): Act => ({ kind: 'walk', to: at, speed: STROLL })
const PART_EXTRA: Record<Exclude<DayPart, 'night'>, Act[]> = {
  morning: [to(0.4), { kind: 'stretch', d: 2.4 }, { kind: 'bigcup', d: 11 }],
  day: [to(0.4), { kind: 'cookie', d: 7 }, to(0.55), { kind: 'bigcup', d: 11 }],
  evening: [to(0.4), { kind: 'book', d: 9 }, to(0.55), { kind: 'bigcup', d: 11 }],
}
// What the other three seasons add, as the winter has its snowman, beanie and ice
const SEASON_EXTRA: Record<Season, Act[]> = {
  winter: WINTER_EXTRA,
  spring: [to(0.25), { kind: 'flower', d: 10 }],
  summer: [to(0.65), { kind: 'icecream', d: 8 }],
  autumn: [to(0.3), { kind: 'leaves', d: 8 }],
}
// The visit of the dogs, with a photo of them, and the photographer at work
const DOGS: Act = { kind: 'dogs', d: 15 }
const PHOTO: Act = { kind: 'photo', d: 9 }
// Night: slow, yawns, a mug of something warm and long naps under a blanket
const NIGHT: Act[] = [
  to(0.45), DOGS, to(0.35), { kind: 'yawn', d: 2.4 }, { kind: 'nap', d: 16 }, { kind: 'wake', d: 1.6 }, to(0.7), PHOTO,
  to(0.6), { kind: 'bigcup', d: 11 }, { kind: 'yawn', d: 2.4 }, { kind: 'nap', d: 18 }, { kind: 'wake', d: 1.6 },
  to(0.45), { kind: 'book', d: 9 }, { kind: 'nap', d: 14 }, to(0.5),
]
const SCRIPTS: Record<Mood, Act[]> = { 0: CALM, 1: TIRED, 2: OVERLOADED }
function scriptFor(mood: Mood, season: Season | null, part: DayPart): Act[] {
  if (mood !== 0) return SCRIPTS[mood]
  if (part === 'night') return NIGHT
  return [...CALM.slice(0, 3), DOGS, ...PART_EXTRA[part], to(0.6), PHOTO, ...(season ? SEASON_EXTRA[season] : []), ...CALM.slice(3)]
}

export type Dog = { x: number; dir: 1 | -1; step: 0 | 1 | 2; wag: boolean }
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
  // Its beanie: how far it has flown from the pocket to its head (0 pocket, 1 on the head, worn)
  hat: { fly: number } | null
  // Legs, the front and the back arm, what it holds (with its frame), and how squashed it is (0 to 1)
  legs: Legs
  arm: Arm
  rear: Arm
  item: Item | null
  frame: number
  squash: number
  // The giant mug: its centre column, how far it is out of the pocket (0 to 1) and the steam's frame
  big: { x: number; out: number; f: number } | null
  // The dogs: each one's centre column, which way it looks, its step, its tail; the little one hops (rows)
  dogs: { akita: Dog; pom: Dog & { lift: number } } | null
  // The camera flashes
  flash: boolean
  // The flower it grows (column, stage, the butterfly's frame) and the heap of leaves (column, seconds since it jumped in)
  flower: { x: number; stage: number; f: number } | null
  pile: { x: number; fly: number } | null
  // In bed: a nightcap and a blanket. A candle beside it, at its column
  bed: boolean
  candle: { x: number; f: number } | null
}

type Slot = { kind: Kind; t0: number; d: number; x0: number; x1: number; dir: 1 | -1; speed: number }
export type Plan = { slots: Slot[]; total: number; columns: number; mood: Mood; snow: { x: number; t0: number; d: number } | null }

const STEP = 0.62
const HALF = (SPRITE_W * PX_W) / 2 // half of the carton's width in columns

// The timeline for a region `columns` wide: where it is and what it does at every second of one loop
export function buildPlan(columns: number, mood: Mood, season: Season | null = null, part: DayPart = 'day'): Plan {
  const lo = HALF + 1
  const hi = Math.max(lo + 1, columns - HALF - 1)
  const xAt = (fr: number) => lo + (hi - lo) * fr
  const slots: Slot[] = []
  let snow: Plan['snow'] = null
  let t = 0
  let x = xAt(0.5)
  let dir: 1 | -1 = 1
  for (const a of scriptFor(mood, season, part)) {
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
      // What stands in front of it needs room: turns round at an edge
      const reach = a.kind === 'bigcup' ? 6.4 : a.kind === 'dogs' ? 8 : a.kind === 'photo' ? 6 : a.kind === 'flower' || a.kind === 'leaves' ? 5.5 : a.kind === 'book' ? 4.5 : 0
      if (reach && (x + dir * reach > columns || x + dir * reach < 0)) dir = (dir * -1) as 1 | -1
      slots.push({ kind: a.kind, t0: t, d, x0: x, x1, dir, speed: 0 })
      if (a.kind === 'build') snow = { x: Math.max(1.5, Math.min(columns - 1.5, x + (x < columns / 2 ? 2.6 : -2.6))), t0: t, d }
      t += d
      x = x1
    }
  }
  return { slots, total: Math.max(t, 8), columns, mood, snow }
}

const clamp01 = (v: number) => Math.max(0, Math.min(1, v))
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))
const hopAt = (u: number, every: number, h: number) => Math.abs(Math.sin((Math.PI * u) / every)) * h
const NONE = { lying: 0 as const, lean: 0, stars: 0 as const, laptop: -1, laptopFly: 0, laptopOpen: 0, shiver: false, snow: null, ice: null, hat: null, legs: 0 as Legs, arm: 'down' as Arm, rear: 'down' as Arm, item: null, frame: 0, squash: 0, big: null, dogs: null, flash: false, flower: null, pile: null, bed: false, candle: null }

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
      const stride = Math.floor(u / (run ? 0.17 : STEP / 2)) % 4
      p.legs = stride === 0 ? 1 : stride === 2 ? 2 : 0
      p.arm = stride === 0 ? 'back' : stride === 2 ? 'swing' : 'down'
      p.rear = stride === 0 ? 'swing' : stride === 2 ? 'back' : 'down'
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
    case 'hatwear':
      Object.assign(p, hatWearPose(u))
      break
  }
  const beat = (every: number) => Math.floor(u / every) % 2 === 0
  switch (s.kind) {
    case 'hop':
    case 'cheer':
      p.arm = p.rear = beat(0.4) ? 'up' : 'out'
      p.legs = p.lift > 0.15 ? 3 : 0
      break
    case 'dance':
      p.arm = beat(0.55) ? 'up' : 'out'
      p.rear = beat(0.55) ? 'out' : 'up'
      p.legs = beat(0.55) ? 1 : 2
      break
    case 'wake':
      p.arm = p.rear = 'up'
      break
    case 'spill':
      p.arm = p.rear = p.drops.length ? 'out' : 'down'
      break
    case 'yawn':
      p.arm = 'mouth'
      break
    case 'shake':
      p.arm = beat(0.15) ? 'up' : 'out'
      p.rear = beat(0.15) ? 'out' : 'up'
      break
    case 'build':
      if (u < 6) { p.arm = beat(0.35) ? 'fwd' : 'low'; p.rear = 'down' }
      else p.arm = p.rear = 'up'
      break
    case 'wave':
      p.arm = beat(0.28) ? 'up' : 'wave'
      p.mouth = 'smile'
      break
    case 'juggle':
      p.item = 'spark'
      p.frame = Math.floor(u / 0.17)
      p.arm = beat(0.68) ? 'fwd' : 'out'
      p.rear = beat(0.68) ? 'out' : 'fwd'
      p.mouth = 'smile'
      break
    case 'coffee': {
      // holds the mug, sips twice, sighs happily
      const sip = (u > 1.6 && u < 2.8) || (u > 3.8 && u < 4.8)
      p.item = 'mug'
      p.arm = sip ? 'mouth' : 'fwd'
      p.frame = Math.floor(u / 0.5)
      if (sip) p.eyes = 'closed'
      if (u > 4.8) p.mouth = 'smile'
      break
    }
    case 'bigcup': {
      // out of the pocket and down it goes, huge; rubs its hands, leans in for two long sips, and back it goes
      const out = u < 1 ? u : u > s.d - 1 ? clamp01(s.d - u) : 1
      const sip = (u > 3.4 && u < 5) || (u > 6.6 && u < 8.2)
      p.big = { x: s.x0 + s.dir * (HALF + 0.5 + (BIG_W * PX_W) / 2), out, f: Math.floor(u / 0.25) }
      if (sip) { p.lean = 3; p.eyes = 'closed'; p.arm = 'fwd'; p.rear = 'down' }
      else if (u > 1.2 && u < 3.4) { p.arm = beat(0.2) ? 'fwd' : 'low'; p.mouth = 'open' }
      else if (u > 5 && u < s.d - 1) { p.mouth = 'smile'; p.heart = beat(0.55) ? 0 : 1 }
      else p.arm = 'fwd'
      break
    }
    case 'cookie': {
      // holds it up, two bites, chews happily, shakes the crumbs off
      const bite = u < 1.6 ? 0 : u < 3.2 ? 1 : u < 4.8 ? 2 : 3
      const biting = (u > 1.1 && u < 1.6) || (u > 2.7 && u < 3.2) || (u > 4.3 && u < 4.8)
      p.item = 'cookie'
      p.frame = bite
      p.arm = biting ? 'mouth' : bite >= 3 ? 'down' : 'fwd'
      p.mouth = biting ? 'open' : bite ? (beat(0.25) ? 'smile' : 'flat') : 'smile'
      if (u > 4.8) { p.eyes = 'closed'; p.mouth = 'smile'; p.heart = beat(0.55) ? 0 : 1 }
      break
    }
    case 'book':
      p.item = 'book'
      p.frame = u % 2.6 > 2.3 ? 1 : 0
      p.arm = 'low'
      p.mouth = u > 5.5 && u < 6.6 ? 'smile' : 'flat'
      p.candle = { x: s.x0 + s.dir * 4, f: Math.floor(u / 0.2) }
      break
    case 'dogs': {
      // they trot up from both sides, it pats them, takes their picture, shows it, and off they go
      const come = clamp01(u / 3)
      const go = clamp01((u - 12) / 3)
      const walking = u < 3 || u > 12
      const step = (walking ? (beat(0.22) ? 1 : 2) : 0) as 0 | 1 | 2
      const place = (side: 1 | -1, near: number, w: number) => {
        const out = (1 - come + go) * 11
        // on the right of the carton it looks left (towards it), and the other way; leaving, it turns away
        const look = (u > 12 ? side : -side) as 1 | -1
        return { x: clamp(s.x0 + side * (near + out), (w * PX_W) / 2, plan.columns - (w * PX_W) / 2), dir: look, step, wag: Math.floor(u / 0.26) % 2 === 0 }
      }
      const hop = u > 3 && u < 6 ? hopAt(u, 0.7, 0.3) : 0
      p.dogs = { akita: place(s.dir, 5.9, AKITA_W), pom: { ...place((-s.dir) as 1 | -1, 3.8, POM_W), lift: hop } }
      if (u < 3) { p.mouth = 'open'; p.arm = p.rear = beat(0.3) ? 'up' : 'out' }
      else if (u < 6) { p.mouth = 'smile'; p.heart = beat(0.55) ? 0 : 1; p.arm = beat(0.3) ? 'low' : 'fwd'; p.rear = beat(0.3) ? 'fwd' : 'low' }
      else if (u < 12) Object.assign(p, photoPose(u - 6))
      else { p.mouth = 'smile'; p.arm = beat(0.28) ? 'up' : 'wave' }
      break
    }
    case 'photo':
      // the photographer: aims, three shots with a flash, the picture comes out
      Object.assign(p, photoPose(u < 3 ? u : u < 4.5 ? u - 1.5 : u - 3))
      break
    case 'flower': {
      p.flower = { x: s.x0 + s.dir * 4.4, stage: u < 1.5 ? 0 : u < 3.2 ? 1 : u < 4.8 ? 2 : 3, f: Math.floor(u / 0.26) }
      if (u < 5.6) { p.item = 'can'; p.arm = 'fwd'; p.frame = Math.floor(u / 0.3) }
      else { p.mouth = 'smile'; p.heart = beat(0.6) ? 0 : 1; p.arm = p.rear = u < 7 ? 'out' : 'down' }
      break
    }
    case 'icecream': {
      const lick = (u > 1.4 && u < 2.4) || (u > 3.6 && u < 4.6) || (u > 5.8 && u < 6.6)
      p.item = 'icecream'
      p.frame = Math.floor(u / 0.5)
      p.arm = lick ? 'mouth' : 'fwd'
      p.mouth = lick ? 'open' : 'smile'
      if (lick) p.eyes = 'closed'
      if (u > 6.8) p.heart = beat(0.55) ? 0 : 1
      break
    }
    case 'leaves': {
      // a heap of leaves in front of it: a run-up, a jump into it, leaves everywhere
      const heap = s.x0 + s.dir * 3.6
      p.pile = { x: heap, fly: u > 2.4 && u < 3.8 ? (u - 2.4) / 1.4 : 0 }
      if (u < 1.6) { p.mouth = 'smile'; p.arm = p.rear = beat(0.3) ? 'out' : 'up' }
      else if (u < 2.4) { const k = (u - 1.6) / 0.8; p.x = s.x0 + (heap - s.x0) * k; p.lift = Math.sin(Math.PI * k) * 0.45; p.arm = p.rear = 'up'; p.legs = 3; p.mouth = 'open' }
      else if (u < 6.4) { p.x = heap; p.arm = p.rear = beat(0.4) ? 'up' : 'out'; p.mouth = 'smile' }
      else { const k = (u - 6.4) / 1.6; p.x = heap + (s.x0 - heap) * k; p.legs = beat(0.25) ? 1 : 2; p.mouth = 'smile' }
      break
    }
    case 'nap':
      p.bed = true
      p.eyes = 'closed'
      p.zs = Math.min(3, Math.floor((u % 2.4) / 0.6))
      p.candle = { x: s.x0 - s.dir * 3.6, f: Math.floor(u / 0.3) }
      break
    case 'stretch':
      p.arm = p.rear = u < 1.8 ? 'up' : 'down'
      p.eyes = u < 1.8 ? 'closed' : 'open'
      p.lift = u < 1.8 ? 0.06 : 0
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
    arm: typing ? (Math.floor(u / beat) % 2 ? 'fwd' : 'low') : fly > 0 ? 'fwd' : 'down',
    rear: 'down',
    legs: 0,
    item: null,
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

// The beanie: out of the pocket and up over its head (0.9 s), it lands, the carton hops with joy and wears it (to 7.4 s), then
// takes it off and it flies back into the pocket (0.8 s)
function hatWearPose(u: number): Partial<Pose> {
  const fly = u < 0.9 ? u / 0.9 : u < 7.4 ? 1 : clamp01(1 - (u - 7.4) / 0.8)
  if (u < 0.9) return { hat: { fly }, mouth: 'smile', arm: 'up', rear: 'up' }
  if (u >= 7.4) return { hat: { fly }, mouth: 'smile', arm: 'up', rear: 'up' }
  if (u > 3.2 && u < 4.4) return { hat: { fly }, mouth: 'smile', arm: 'out', rear: 'out', lift: hopAt(u - 3.2, 0.6, 0.18) }
  if (u < 0.9) return { hat: { fly }, mouth: 'smile' }
  if (u < 1.7) return { hat: { fly }, mouth: 'smile', lift: hopAt(u - 0.9, 0.8, 0.3) }
  if (u < 7.4) return { hat: { fly }, mouth: u % 2.2 < 1.1 ? 'smile' : 'flat', lift: u > 3.2 && u < 4.4 ? hopAt(u - 3.2, 0.6, 0.18) : 0 }
  return { hat: { fly }, mouth: 'smile' }
}

// The camera up beside its face, a flash at three moments, then the print held up with a heart
function photoPose(u: number): Partial<Pose> {
  if (u < 3.6) {
    const flash = [1.2, 2.1, 3].some(at => u >= at && u < at + 0.26)
    return { item: 'camera', arm: 'fwd', rear: 'low', flash, mouth: flash ? 'open' : 'smile', heart: -1, lift: 0 }
  }
  return { item: 'photo', arm: 'fwd', rear: 'out', flash: false, mouth: 'smile', heart: Math.floor(u / 0.55) % 2 === 0 ? 0 : -1, lift: 0 }
}

// On the ice: a few steps, a long slide with the arms of a windmill (a bang), a fall on its back, stars, and up again
function slipPose(s: Slot, u: number): Partial<Pose> {
  const ice = { x0: Math.min(s.x0, s.x1) + 0.4, x1: Math.max(s.x0, s.x1) + 1.2 }
  const slide = clamp01((u - 0.7) / 0.9)
  const x = s.x0 + s.dir * (0.5 * clamp01(u / 0.7) + 3.3 * slide * slide)
  if (u < 0.7) return { x, ice, lift: hopAt(u, STEP, 0.1), legs: Math.floor(u / 0.3) % 2 ? 1 : 2 }
  if (u < 1.6) return { x, ice, lean: -slide * 5, bang: true, mouth: 'open', lift: 0.05, legs: 3, arm: Math.floor(u / 0.12) % 2 ? 'up' : 'out', rear: Math.floor(u / 0.12) % 2 ? 'out' : 'up' }
  if (u < 3.4) return { x: s.x1, ice, lying: (-s.dir) as 1 | -1, stars: (Math.floor(u / 0.3) % 2 === 0 ? 1 : 2) as 1 | 2, eyes: 'closed', legs: 3, arm: 'out', rear: 'out' }
  return { x: s.x1, ice, lean: Math.sin((u - 3.4) * 18) * 2, mouth: 'open' }
}

// ---------- What a click does ----------

export type Reaction = 'fall' | 'jump' | 'shiver' | 'camera' | 'dance' | 'wave' | 'startle'
// What the clicks do, one after another
export const CLICKS: Reaction[] = ['fall', 'jump', 'shiver', 'camera', 'dance', 'wave', 'startle']
// How long the flinch after a failed tool and the squeeze of a compaction last
export const OOPS_S = 2
export const SQUEEZE_S = 2.6
export const REACTION_S: Record<Reaction, number> = { fall: 3.0, jump: 1.8, shiver: 2.4, camera: 6, dance: 4.4, wave: 2.6, startle: 1.2 }

// A reaction laid over the pose it was in (`base`): tips over and lies dizzy, or jumps with a bang, or dances
export function reactionPose(kind: Reaction, u: number, base: Pose): Pose {
  const p: Pose = { ...base, drops: [], zs: 0, heart: -1, bang: false, laptop: -1, laptopFly: 0, laptopOpen: 0, shiver: false, lying: 0, lean: 0, stars: 0, legs: 0, arm: 'up', rear: 'up', item: null, squash: 0, big: null, dogs: null, flash: false, flower: null, pile: null, bed: false, candle: null }
  if (kind === 'startle') {
    p.lift = hopAt(u, 0.6, 0.45)
    p.bang = true
    p.mouth = 'open'
  } else if (kind === 'dance') {
    p.lift = hopAt(u, 0.55, 0.22)
    p.x = base.x + Math.sin(u * 11) * 0.12
    p.mouth = 'smile'
    p.heart = Math.floor(u / 0.55) % 2 === 0 ? 0 : 1
    const odd = Math.floor(u / 0.55) % 2 === 1
    p.arm = odd ? 'out' : 'up'
    p.rear = odd ? 'up' : 'out'
    p.legs = odd ? 2 : 1
  } else if (kind === 'jump') {
    // a crouch, a high leap with its legs tucked, and a soft landing
    const up = u > 0.3 && u < 1.4
    p.lift = up ? Math.sin((Math.PI * (u - 0.3)) / 1.1) * 0.85 : 0
    p.squash = u < 0.3 ? (u / 0.3) * 0.5 : u > 1.4 && u < 1.6 ? 0.4 : 0
    p.arm = p.rear = up ? 'up' : 'out'
    p.legs = up ? 3 : 0
    p.mouth = 'smile'
  } else if (kind === 'shiver') {
    p.x = base.x + Math.sin(u * 45) * 0.12
    p.shiver = true
    p.eyes = 'closed'
    p.mouth = 'open'
    p.arm = p.rear = 'low'
    p.legs = Math.floor(u / 0.14) % 2 ? 1 : 2
  } else if (kind === 'camera') {
    Object.assign(p, { lift: 0, legs: 0, eyes: 'open' }, photoPose(u))
  } else if (kind === 'wave') {
    p.arm = Math.floor(u / 0.28) % 2 ? 'wave' : 'up'
    p.rear = 'down'
    p.mouth = 'smile'
    p.lift = 0
    p.legs = 0
    p.heart = u > 1 ? (Math.floor(u / 0.55) % 2 === 0 ? 0 : 1) : -1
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
    p.arm = p.rear = 'out'
    p.legs = 3
  } else {
    p.lean = Math.sin((u - 2.3) * 18) * 2
    p.mouth = 'open'
  }
  return p
}

// A tool failed: it flinches and a little milk goes over, without putting away what it works with
export function oopsPose(u: number, base: Pose): Pose {
  return {
    ...base,
    bang: u < 1.2,
    mouth: 'open',
    arm: u < 1.2 ? 'up' : base.arm,
    rear: u < 1.2 ? 'up' : base.rear,
    lift: u < 0.6 ? hopAt(u, 0.6, 0.3) : base.lift,
    drops: u < 0.9 ? [{ dx: -base.dir * 1.3, lift: 1.5 * (1 - u / 0.9) }] : [],
  }
}

// A compaction: pressed flat with its arms out, holds, springs back and hops among sparks
export function squeezePose(u: number, base: Pose): Pose {
  const squash = u < 0.5 ? u / 0.5 : u < 1.4 ? 1 : clamp01(1 - (u - 1.4) / 0.25)
  const free = u >= 1.65
  return { ...base, squash, big: null, dogs: null, flash: false, flower: null, pile: null, bed: false, candle: null, laptop: -1, laptopFly: 0, laptopOpen: 0, item: null, hat: null, lying: 0, lean: 0, drops: [], zs: 0, heart: -1, bang: false,
    eyes: free ? 'open' : 'closed', mouth: free ? 'smile' : 'open', arm: free ? 'up' : 'out', rear: free ? 'up' : 'out', legs: free ? 0 : 3,
    lift: free ? hopAt(u - 1.65, 0.6, 0.3) : 0 }
}
