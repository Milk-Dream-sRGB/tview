import type { ClientSurface } from 'claude-code'

import { BANG, BODY, CHILL, DROP, GLASSES, HEAD_HAT, HEART, HAT_ROWS, LAPTOP_H, LAPTOP_W, MAX_LIFT, MASCOT_ROWS, PX_H, PX_W, REACTION_S, SNOW_H, SNOW_W, SPRITE_H, SPRITE_W, STARS, SWEAT, TIE, ZEE, buildPlan, eyesPixels, hatPixels, laptopPixels, mouthPixels, poseAt, reactionPose, scarfPixels, snowmanPixels, stowPose, workPose } from './mascot'
import type { Mood, Pixel, Plan, Pose, Reaction } from './mascot'
import type { Season } from './season'

// The milk carton's drawing, a surface module of the band (`Client` in a `BesidePrompt` cell). It runs on the app's
// own frame clock, 6 frames a second, and rests while the window is not in front or the person asked for less motion;
// the hooks module does nothing per frame. It paints only its own pixels: the rest of the region shows what is under it.
// What the chat is doing arrives as props: a turn running (it puts on glasses and types), the cache about to cool
// (it shivers), the 5-hour limit nearly spent (it sweats), subagents (small cartons follow it).

type Props = { columns: number; mood: Mood; season: Season | null; working: boolean; chill: boolean; hot: boolean; agents: number; clicks: boolean }
type Ctl = {
  t0: number
  n: number
  // Script time stands still while a turn runs, so it goes on from where it stopped
  paused: number
  workStart: number | null
  cheerFrom: number | null
  react: { kind: Reaction; at: number } | null
  lastClick: number
  clicks: number
  // Where it stands, for a click to find it
  x: number
  top: number
  clickable: boolean
}
type State = { ctl: Ctl; n: number }

const FRAME_MS = 160
const CHEER_MS = 2400
const plans = new Map<string, Plan>()
const planFor = (columns: number, mood: Mood, season: Season | null) => {
  const key = `${columns}:${mood}:${season ?? ''}`
  let p = plans.get(key)
  if (!p) {
    p = buildPlan(columns, mood, season)
    plans.set(key, p)
    if (plans.size > 8) plans.delete(plans.keys().next().value as string)
  }
  return p
}

const half = (SPRITE_W * PX_W) / 2

export default function Carton(props: Props, surface: ClientSurface<State>) {
  const { Box } = surface.elements
  let ctl = surface.state?.ctl
  if (ctl === undefined) {
    // Started once: the clock and the pointer listener live as long as the instance. The state is a new object at
    // every frame (that is what asks for a redraw) around the one `Ctl` they all share.
    const made: Ctl = { t0: Date.now(), n: 0, paused: 0, workStart: null, cheerFrom: null, react: null, lastClick: 0, clicks: 0, x: 0, top: 0, clickable: false }
    ctl = made
    surface.setState({ ctl: made, n: 0 })
    surface.every(FRAME_MS, () => {
      if (surface.isWindowFocused && !surface.isMotionReduced) surface.setState({ ctl: made, n: ++made.n })
    })
    surface.onPointer(e => {
      if (e.type !== 'down' || !made.clickable) return
      const x = e.fine?.x ?? e.x + 0.5
      const y = e.fine?.y ?? e.y + 0.5
      // On the carton: its width, and from its top down to the ground
      if (Math.abs(x - made.x) > half + 0.5 || y < made.top - 0.3) return
      const now = Date.now()
      const quick = now - made.lastClick < 1300
      made.lastClick = now
      made.clicks += 1
      made.react = { kind: quick ? 'dance' : made.clicks % 3 === 0 ? 'startle' : 'fall', at: now }
      surface.setState({ ctl: made, n: ++made.n })
    })
  }
  const c = ctl
  c.clickable = props.clicks
  const columns = Math.max(8, Math.round(props.columns))
  const rows = MASCOT_ROWS
  const now = Date.now()
  const still = surface.isMotionReduced

  // A turn running: the script stands still and it works at a laptop; when the turn ends it cheers
  if (props.working && c.workStart === null) c.workStart = now
  if (!props.working && c.workStart !== null) {
    c.paused += now - c.workStart
    c.workStart = null
    c.cheerFrom = now
  }
  const plan = planFor(columns, props.mood, props.season)
  const scriptT = ((c.workStart ?? now) - c.t0 - c.paused) / 1000
  let pose: Pose = poseAt(plan, still ? 0 : scriptT)
  if (!still) {
    const clear = { ...pose, drops: [], zs: 0, heart: -1 as const, bang: false, stars: 0 as const, lying: 0 as const, lean: 0 }
    // At the laptop it wears and carries nothing else: no beanie in flight, no snowman act in the way
    if (c.workStart !== null) pose = { ...clear, hat: null, ...workPose((now - c.workStart) / 1000, props.mood === 2) }
    else if (c.cheerFrom !== null && now - c.cheerFrom < CHEER_MS) {
      pose = reactionPose('dance', (now - c.cheerFrom) / 1000, pose)
      // the laptop goes back into the pocket while it cheers
      pose = { ...pose, ...stowPose((now - c.cheerFrom) / 1000) }
    }
    if (c.react) {
      const u = (now - c.react.at) / 1000
      if (u < REACTION_S[c.react.kind]) pose = reactionPose(c.react.kind, u, pose)
      else c.react = null
    }
    if (props.chill) pose = { ...pose, shiver: true, x: pose.x + Math.sin(now / 45) * 0.06 }
    if (props.hot) pose = { ...pose, sweat: true }
  }

  const lying = pose.lying
  const left0 = lying ? pose.x - (SPRITE_H * PX_W) / 2 : pose.x - half
  const top0 = rows - pose.lift - (lying ? SPRITE_W : SPRITE_H) * PX_H
  c.x = pose.x
  c.top = rows - pose.lift - (SPRITE_H + (hatPixels(props.season).length > 0 ? HAT_ROWS : 0)) * PX_H
  void MAX_LIFT

  const out: unknown[] = []
  let k = 0
  const box = (left: number, top: number, bw: number, bh: number, color: string) =>
    out.push(<Box key={`p${k++}`} position="absolute" left={left} top={top} width={bw} height={bh} backgroundColor={color} />)
  // Pixels of the sprite's own grid: leaned, then mirrored when it faces left, or turned onto its side when it lies
  const put = (list: readonly Pixel[], origin: { left: number; top: number } = { left: left0, top: top0 }, mirror = true) => {
    for (const p of list) {
      let cc = p.c
      let rr = p.r
      let bw = p.w
      let bh = p.h
      if (lying === 1) { cc = SPRITE_H - p.r - p.h; rr = p.c; bw = p.h; bh = p.w }
      else if (lying === -1) { cc = p.r; rr = SPRITE_W - p.c - p.w; bw = p.h; bh = p.w }
      else {
        if (pose.lean) cc = p.c + Math.round((pose.lean * (SPRITE_H - 1 - (p.r + (p.h - 1) / 2))) / (SPRITE_H - 1))
        if (mirror && pose.dir === -1) cc = SPRITE_W - cc - p.w
      }
      box(origin.left + cc * PX_W, origin.top + rr * PX_H, bw * PX_W, bh * PX_H, p.color)
    }
  }
  // Small things beside it, placed by their own corner
  const at = (list: readonly Pixel[], left: number, top: number, scale = 1) => {
    for (const p of list) box(left + p.c * PX_W * scale, top + p.r * PX_H * scale, p.w * PX_W * scale, p.h * PX_H * scale, p.color)
  }

  // Under it: the ice and the snowman
  if (pose.ice) box(pose.ice.x0, rows - PX_H * 1.3, pose.ice.x1 - pose.ice.x0, PX_H * 1.3, '#bfe3f7')
  if (pose.snow && pose.snow.stage > 0) at(snowmanPixels(pose.snow.stage), pose.snow.x - (SNOW_W * PX_W) / 2, rows - SNOW_H * PX_H)
  // Behind it, small cartons that follow: one for each running subagent
  const followers = Math.min(3, props.agents)
  for (let i = 0; i < followers; i++) {
    const mx = Math.max(0.6, Math.min(columns - 0.6, pose.x - pose.dir * (half + 0.9 + i * 1.1)))
    const hop = lying ? 0 : Math.abs(Math.sin(Math.PI * (now / 1000 * 1.6 + i * 0.5))) * 0.1
    at(BODY, mx - (SPRITE_W * PX_W) / 4, rows - hop - (SPRITE_H * PX_H) / 2, 0.5)
  }

  put(BODY)
  put(eyesPixels(pose.eyes))
  put(mouthPixels(pose.mouth))
  if (pose.laptopOpen > 0.5) put(GLASSES)
  put(scarfPixels(props.season))
  if (pose.laptopOpen > 0.5) put(TIE)
  put(hatPixels(props.season))
  if (pose.shiver && !lying) put(CHILL)

  // Its beanie: on the head it is part of the carton; on its way from the pocket it flies up and over, growing
  if (pose.hat && !lying) {
    const f = pose.hat.fly
    if (f >= 1) put(HEAD_HAT)
    else {
      const scale = 0.4 + 0.6 * f
      const startX = pose.x + pose.dir * 0.5
      const startY = rows - pose.lift - 4 * PX_H
      const endX = pose.x
      const endY = top0 - 5 * PX_H
      const cx = startX + (endX - startX) * f
      const cy = startY + (endY - startY) * f - Math.sin(Math.PI * f) * 0.7
      at(HEAD_HAT, cx - (SPRITE_W * PX_W * scale) / 2, cy, scale)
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

  return <Box width={columns} height={rows}>{out as never}</Box>
}
