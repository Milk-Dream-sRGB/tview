// One frame of the milk carton as a list of coloured rectangles (in cells of the region). Pure apart from the small memory
// in `Ctl` (when the turn began, the last click): no engine, no `$`. `carton.tsx` turns the list into boxes.

import { BANG, BIG_H, BIG_W, BLANKET, BODY, AKITA_H, AKITA_W, CANDLE, FLASH, FLOWER_H, FLOWER_W, PILE_W, POM_H, POM_W, akitaPixels, butterfly, flowerPixels, flyingLeaves, leafPile, pomPixels, NIGHTCAP, SUN, TWINKLE, bigMug, dayPart, steam, CHILL, DROP, HEAD_HAT, HEART, HAT_ROWS, LAPTOP_H, LAPTOP_W, MASCOT_ROWS, MOON, OOPS_S, PX_H, PX_W, REACTION_S, SNOW_H, SNOW_W, SPARKS, SPRITE_H, SPRITE_W, SQUEEZE_S, STARS, SWEAT, TIE, ZEE, armPixels, bobble, buildPlan, eyesPixels, hatPixels, itemPixels, laptopPixels, legPixels, mouthPixels, oopsPose, poseAt, reactionPose, scarfPixels, snowmanPixels, squeezePose, stowPose, workPose } from './mascot'
import type { DayPart, Doing, Mood, Pixel, Plan, Pose, Reaction } from './mascot'
import type { Season } from './season'

export type Props = { columns: number; mood: Mood; season: Season | null; working: boolean; chill: boolean; hot: boolean; agents: number; clicks: boolean; doing?: Doing; oops?: number; squeezes?: number }
export type Rect = { left: number; top: number; width: number; height: number; color: string }
export type Ctl = {
  t0: number
  // Script time stands still while a turn runs, so it goes on from where it stopped
  paused: number
  workStart: number | null
  cheerFrom: number | null
  // The last moment the chat did anything: after a long quiet it dozes off
  busyAt: number
  // What it holds at work, and since when (held for a while, so that quick tools do not make it flicker)
  gear: Doing
  gearAt: number
  // The counts last seen, and when the newest one came
  oopsSeen: number | null
  oopsAt: number
  squeezeSeen: number | null
  squeezeAt: number
  react: { kind: Reaction; at: number } | null
  clicks: number
  // Where it stands, for a click to find it
  x: number
  top: number
}

export const newCtl = (now: number): Ctl => ({ t0: now, paused: 0, workStart: null, cheerFrom: null, busyAt: now, gear: null, gearAt: 0, oopsSeen: null, oopsAt: 0, squeezeSeen: null, squeezeAt: 0, react: null, clicks: 0, x: 0, top: 0 })

const CHEER_MS = 2400
const GEAR_MS = 4000
// It dozes off after this long with nothing to do; sooner at night
export const DOZE_MS = 10 * 60_000
export const NIGHT_DOZE_MS = 2 * 60_000

const plans = new Map<string, Plan>()
const planFor = (columns: number, mood: Mood, season: Season | null, part: DayPart) => {
  const key = `${columns}:${mood}:${season ?? ''}:${part}`
  let p = plans.get(key)
  if (!p) {
    p = buildPlan(columns, mood, season, part)
    plans.set(key, p)
    if (plans.size > 8) plans.delete(plans.keys().next().value as string)
  }
  return p
}

export const half = (SPRITE_W * PX_W) / 2

// The tool in its hand while a turn runs: `u` seconds into the turn
function gearPose(gear: Exclude<Doing, null>, u: number): Partial<Pose> {
  const beat = Math.floor(u / 0.35) % 2
  const rest = { laptop: -1, laptopFly: 0, laptopOpen: 0, frame: beat, legs: 0 as const, rear: 'down' as const, eyes: 'open' as const, mouth: 'flat' as const }
  if (gear === 'read') return { ...rest, item: 'glass', arm: beat ? 'fwd' : 'low', lift: beat ? 0.04 : 0 }
  if (gear === 'run') return { ...rest, item: 'hammer', arm: beat ? 'low' : 'up', lift: beat ? 0 : 0.06 }
  return { ...rest, item: 'spyglass', arm: 'mouth', mouth: 'smile' }
}

function poseNow(c: Ctl, props: Props, columns: number, now: number, still: boolean): { pose: Pose; part: DayPart } {
  // A turn running: the script stands still and it works; when the turn ends it cheers
  if (props.working && c.workStart === null) c.workStart = now
  if (!props.working && c.workStart !== null) {
    c.paused += now - c.workStart
    c.workStart = null
    c.cheerFrom = now
  }
  if (props.working) c.busyAt = now
  const failed = props.oops ?? 0
  if (c.oopsSeen !== null && failed > c.oopsSeen) c.oopsAt = now
  c.oopsSeen = failed
  const squeezed = props.squeezes ?? 0
  if (c.squeezeSeen !== null && squeezed > c.squeezeSeen) c.squeezeAt = c.busyAt = now
  c.squeezeSeen = squeezed

  const part = dayPart(new Date(now).getHours())
  const night = part === 'night'
  const plan = planFor(columns, props.mood, props.season, part)
  const scriptT = ((c.workStart ?? now) - c.t0 - c.paused) / 1000
  let pose = poseAt(plan, still ? 0 : scriptT)
  if (still) return { pose, part }
  const calm = { drops: [], zs: 0, heart: -1 as const, bang: false, stars: 0 as const, lying: 0 as const, lean: 0, squash: 0, big: null, dogs: null, flash: false, flower: null, pile: null, bed: false, candle: null }
  if (c.workStart !== null) {
    const u = (now - c.workStart) / 1000
    const wanted = props.doing ?? null
    if (wanted !== c.gear && now - c.gearAt >= GEAR_MS) {
      c.gear = wanted
      c.gearAt = now
    }
    // At work it wears and carries nothing else: no beanie in flight, no snowman act in the way
    pose = { ...pose, ...calm, hat: null, item: null, ...(c.gear === null ? workPose(u, props.mood === 2) : gearPose(c.gear, u)) }
  } else {
    c.gear = null
    c.gearAt = 0
    if (c.cheerFrom !== null && now - c.cheerFrom < CHEER_MS) {
      pose = reactionPose('dance', (now - c.cheerFrom) / 1000, pose)
      // the laptop goes back into the pocket while it cheers
      pose = { ...pose, ...stowPose((now - c.cheerFrom) / 1000) }
    } else if (now - c.busyAt > (night ? NIGHT_DOZE_MS : DOZE_MS)) {
      // Nobody has asked for anything for long: it dozes where it stands
      const u = (now - c.busyAt) / 1000
      pose = { ...pose, ...calm, x: poseAt(plan, (c.busyAt - c.t0 - c.paused) / 1000).x, lift: 0, hat: null, item: null, ice: null, legs: 0, arm: 'down', rear: 'down', bed: night, eyes: 'closed', mouth: 'flat', zs: Math.min(3, Math.floor((u % 2.4) / 0.6)) }
    }
  }
  if (c.oopsAt && now - c.oopsAt < OOPS_S * 1000) pose = oopsPose((now - c.oopsAt) / 1000, pose)
  if (c.squeezeAt && now - c.squeezeAt < SQUEEZE_S * 1000) pose = squeezePose((now - c.squeezeAt) / 1000, pose)
  if (c.react) {
    const u = (now - c.react.at) / 1000
    if (u < REACTION_S[c.react.kind]) {
      pose = reactionPose(c.react.kind, u, pose)
      // the camera needs room in front of it: at an edge it turns round
      if (c.react.kind === 'camera' && (pose.x + pose.dir * 5 > columns || pose.x + pose.dir * 5 < 0)) pose = { ...pose, dir: (pose.dir * -1) as 1 | -1 }
    } else c.react = null
  }
  if (props.chill) pose = { ...pose, shiver: true, x: pose.x + Math.sin(now / 45) * 0.06 }
  if (props.hot) pose = { ...pose, sweat: true }
  return { pose, part }
}

const round = (v: number) => Math.round(v * 1000) / 1000
const overlap = (a: Rect, b: Rect) => a.left < b.left + b.width - 0.001 && b.left < a.left + a.width - 0.001 && a.top < b.top + b.height - 0.001 && b.top < a.top + a.height - 0.001

// Fewer boxes for the app to lay out: a rectangle joins an earlier one of the same colour that it continues (below or to
// the right), if nothing painted between them lies where it is
export function merge(list: readonly Rect[]): Rect[] {
  const out: Rect[] = []
  next: for (const r of list) {
    for (let i = out.length - 1; i >= 0; i--) {
      const a = out[i] as Rect
      if (a.color === r.color) {
        if (Math.abs(a.left - r.left) < 0.002 && Math.abs(a.width - r.width) < 0.002 && Math.abs(a.top + a.height - r.top) < 0.002) {
          out[i] = { ...a, height: round(a.height + r.height) }
          continue next
        }
        if (Math.abs(a.top - r.top) < 0.002 && Math.abs(a.height - r.height) < 0.002 && Math.abs(a.left + a.width - r.left) < 0.002) {
          out[i] = { ...a, width: round(a.width + r.width) }
          continue next
        }
      }
      if (overlap(a, r)) break
    }
    out.push(r)
  }
  return out
}

export function scene(c: Ctl, props: Props, now: number, still = false): Rect[] {
  const columns = Math.max(8, Math.round(props.columns))
  const rows = MASCOT_ROWS
  const { pose, part } = poseNow(c, props, columns, now, still)

  const lying = pose.lying
  const left0 = lying ? pose.x - (SPRITE_H * PX_W) / 2 : pose.x - half
  const top0 = rows - pose.lift - (lying ? SPRITE_W : SPRITE_H) * PX_H
  c.x = pose.x
  c.top = rows - pose.lift - (SPRITE_H + (hatPixels(props.season).length > 0 ? HAT_ROWS : 0)) * PX_H

  const out: Rect[] = []
  const box = (left: number, top: number, width: number, height: number, color: string) =>
    out.push({ left: round(left), top: round(top), width: round(width), height: round(height), color })
  // Pixels of the sprite's own grid: leaned, then mirrored when it faces left, or turned onto its side when it lies; a squeeze
  // flattens it towards the ground and spreads it a little
  const ground = rows - pose.lift
  const flat = 1 - 0.4 * pose.squash
  const wide = 1 + 0.25 * pose.squash
  const put = (list: readonly Pixel[]) => {
    for (const p of list) {
      let cc = p.c
      let rr = p.r
      let bw = p.w
      let bh = p.h
      if (lying === 1) { cc = SPRITE_H - p.r - p.h; rr = p.c; bw = p.h; bh = p.w }
      else if (lying === -1) { cc = p.r; rr = SPRITE_W - p.c - p.w; bw = p.h; bh = p.w }
      else {
        if (pose.lean) cc = p.c + Math.round((pose.lean * (SPRITE_H - 1 - (p.r + (p.h - 1) / 2))) / (SPRITE_H - 1))
        if (pose.dir === -1) cc = SPRITE_W - cc - p.w
      }
      let left = left0 + cc * PX_W
      let top = top0 + rr * PX_H
      if (pose.squash) {
        left = pose.x + (left - pose.x) * wide
        top = ground - (ground - top) * flat
      }
      box(left, top, bw * PX_W * (pose.squash ? wide : 1), bh * PX_H * (pose.squash ? flat : 1), p.color)
    }
  }
  // Small things beside it, placed by their own corner
  const at = (list: readonly Pixel[], left: number, top: number, scale = 1) => {
    for (const p of list) box(left + p.c * PX_W * scale, top + p.r * PX_H * scale, p.w * PX_W * scale, p.h * PX_H * scale, p.color)
  }

  // Far up in the corner: the sun of the morning, the first star of the evening, the moon and stars at night
  const blink = still ? 0 : Math.floor(now / 900)
  if (part === 'morning') at(SUN(blink), columns - 3, 0.1)
  if (part === 'evening') at(TWINKLE(blink), columns - 2, 0.3)
  if (part === 'night') {
    at(MOON, columns - 3, 0.1)
    at(TWINKLE(blink), columns - 6, 0.6)
    at(TWINKLE(blink + 1), columns - 9, 0.1)
  }
  // Under it: the candle, the ice and the snowman
  if (pose.candle) at(CANDLE(pose.candle.f), Math.max(0.4, Math.min(columns - 1, pose.candle.x)), rows - 9 * PX_H)
  if (pose.ice) box(pose.ice.x0, rows - PX_H * 1.3, pose.ice.x1 - pose.ice.x0, PX_H * 1.3, '#bfe3f7')
  if (pose.snow && pose.snow.stage > 0) at(snowmanPixels(pose.snow.stage), pose.snow.x - (SNOW_W * PX_W) / 2, rows - SNOW_H * PX_H)
  // Behind it, small cartons that follow: one for each running subagent
  const followers = Math.min(3, props.agents)
  for (let i = 0; i < followers; i++) {
    const mx = Math.max(0.6, Math.min(columns - 0.6, pose.x - pose.dir * (half + 1.4 + i * 1.3)))
    const step = Math.floor(now / 260 + i) % 2
    const hop = lying || still ? 0 : step * 0.07
    at([...BODY, ...legPixels(still ? 0 : step ? 1 : 2)], mx - (SPRITE_W * PX_W) / 4, rows - hop - (SPRITE_H * PX_H) / 2, 0.5)
  }

  put(BODY)
  put(legPixels(pose.legs))
  put(eyesPixels(pose.eyes))
  put(mouthPixels(pose.mouth))
  put(scarfPixels(props.season))
  if (pose.laptopOpen > 0.5) put(TIE)
  put(pose.bed ? NIGHTCAP : hatPixels(props.season))
  if (pose.bed) put(BLANKET)
  else put(armPixels(pose.arm, pose.rear))
  if (pose.item && !lying) put(itemPixels(pose.item, pose.frame, pose.arm))
  if (pose.squash === 0 && c.squeezeAt && now - c.squeezeAt < SQUEEZE_S * 1000 && !still) put(SPARKS)
  if (pose.shiver && !lying) put(CHILL)

  // Its beanie: on the head it is part of the carton; on its way from the pocket it flies up and over, growing
  if (pose.hat && !lying) {
    const f = pose.hat.fly
    if (f >= 1) put([...HEAD_HAT, ...bobble(pose.lift > 0.08)])
    else {
      const scale = 0.4 + 0.6 * f
      const startX = pose.x + pose.dir * 0.5
      const startY = rows - pose.lift - 4 * PX_H
      const endY = top0 - 5 * PX_H
      const cx = startX + (pose.x - startX) * f
      const cy = startY + (endY - startY) * f - Math.sin(Math.PI * f) * 0.7
      at([...HEAD_HAT, ...bobble(f < 0.5)], cx - (SPRITE_W * PX_W * scale) / 2, cy, scale)
    }
  }
  if (pose.big && pose.big.out > 0) {
    const g = pose.big.out
    const scale = 0.3 + 0.7 * g
    const cx = pose.x + (pose.big.x - pose.x) * g
    const top = rows - BIG_H * PX_H * scale - Math.sin(Math.PI * g) * 0.5
    const left = cx - (BIG_W * PX_W * scale) / 2
    at(bigMug, left, top, scale)
    if (g >= 1) at(steam(pose.big.f), left, top)
  }
  // drawn looking left: mirrored when it looks right
  const face = (list: Pixel[], w: number, dir: 1 | -1) => (dir === -1 ? list : list.map(p => ({ ...p, c: w - p.c - p.w })))
  if (pose.dogs) {
    const { akita, pom } = pose.dogs
    at(face(akitaPixels(akita.step, akita.wag), AKITA_W, akita.dir), akita.x - (AKITA_W * PX_W) / 2, rows - AKITA_H * PX_H)
    at(face(pomPixels(pom.step, pom.wag), POM_W, pom.dir), pom.x - (POM_W * PX_W) / 2, rows - pom.lift - POM_H * PX_H)
  }
  if (pose.flash) put(FLASH)
  if (pose.flower) {
    const f = pose.flower
    at(flowerPixels(f.stage), f.x - (FLOWER_W * PX_W) / 2, rows - FLOWER_H * PX_H)
    if (f.stage >= 3) at(butterfly(f.f), f.x + Math.sin(f.f / 3) * 1.4 - 0.7, rows - (FLOWER_H + 6) * PX_H + Math.cos(f.f / 2) * 0.25)
  }
  if (pose.pile) {
    at(leafPile, pose.pile.x - (PILE_W * PX_W) / 2, rows - 4 * PX_H)
    if (pose.pile.fly > 0) at(flyingLeaves(pose.pile.fly), pose.pile.x - (8 * PX_W) / 2, rows - 16 * PX_H)
  }
  // A little snow in winter, over the whole strip: one flake in each slice of the width, at a random place in it,
  // and at another one with every fall (0.67.2: before, nine flakes bunched beside the carton)
  if (props.season === 'winter' && !still) {
    const tick = Math.floor(now / 260)
    const count = Math.max(6, Math.round(columns / 14))
    const rnd = (n: number) => {
      const v = Math.sin(n * 127.1 + 311.7) * 43758.5453
      return v - Math.floor(v)
    }
    for (let i = 0; i < count; i++) {
      const at = tick + Math.floor(rnd(i) * 30)
      const fall = Math.floor(at / 30)
      const y = (at % 30) * PX_H
      const x = Math.min(columns - 2 * PX_W, ((i + rnd(i * 31 + fall)) * columns) / count) + (Math.floor((tick + i) / 3) % 2) * PX_W
      if (x >= 0) box(x, y, PX_W, PX_H, i % 3 ? '#dbe9ff' : '#ffffff')
    }
  }
  const side = pose.dir
  const rightX = pose.x + side * (half + 0.1)
  if (pose.laptop >= 0) {
    // From the pocket at its side to the ground in front of it, in an arc, growing; the lid back faces us, the screen the carton
    const f = pose.laptopFly
    const scale = 0.4 + 0.6 * f
    const restCx = pose.x + side * (half + 0.9 + (LAPTOP_W * PX_W) / 2)
    const cx = pose.x + side * 0.5 + (restCx - (pose.x + side * 0.5)) * f
    const bottom = rows - pose.lift - 3 * PX_H + (3 * PX_H + pose.lift) * f - Math.sin(Math.PI * f) * 0.5
    at(laptopPixels(pose.laptop, pose.laptopOpen), cx - (LAPTOP_W * PX_W * scale) / 2, bottom - LAPTOP_H * PX_H * scale, scale)
  }
  if (!lying) {
    if (pose.sweat) at(SWEAT, rightX, top0 + 4 * PX_H)
    if (pose.bang) at(BANG, rightX + 0.1, top0 - 4 * PX_H)
    if (pose.heart >= 0) at(HEART, pose.heart === 0 ? pose.x - half - 1.5 : rightX + 0.2, top0 - (pose.heart === 0 ? 2 : 3) * PX_H)
    if (pose.zs > 0) for (let i = 0; i < pose.zs; i++) at(ZEE[i] as Pixel[], rightX + i * 0.3, top0 - (2 + i * 3) * PX_H)
  }
  if (pose.stars > 0) at(STARS[pose.stars - 1] as Pixel[], pose.x - 2.4, top0 - (lying ? 0.4 : 0.75))
  for (const d of pose.drops) at(DROP, pose.x + d.dx - 0.25, rows - d.lift - 4 * PX_H)

  return merge(out)
}
