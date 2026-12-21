import type { ClientSurface } from 'claude-code'

import { BANG, BODY, DROP, HEART, MASCOT_ROWS, PX_H, PX_W, SPRITE_H, SPRITE_W, SWEAT, ZEE, buildPlan, eyesPixels, hatPixels, mouthPixels, poseAt } from './mascot'
import type { Mood, Pixel, Plan } from './mascot'
import type { Season } from './season'

// The milk carton's drawing, a surface module of the band (`Client` in a `BesidePrompt` cell). It runs on the app's
// own frame clock, 6 frames a second, and rests while the window is not in front or the person asked for less motion;
// the hooks module does nothing per frame. It paints only its own pixels: the rest of the region shows what is under it.

type Props = { columns: number; mood: Mood; season: Season | null }
type State = { t0: number; n: number }

const FRAME_MS = 160
const plans = new Map<string, Plan>()
const planFor = (columns: number, mood: Mood) => {
  const key = `${columns}:${mood}`
  let p = plans.get(key)
  if (!p) {
    p = buildPlan(columns, mood)
    plans.set(key, p)
    if (plans.size > 6) plans.delete(plans.keys().next().value as string)
  }
  return p
}

export default function Carton(props: Props, surface: ClientSurface<State>) {
  const { Box } = surface.elements
  const st = surface.state
  if (st === undefined) {
    // Started once: the clock lives as long as the instance
    const t0 = Date.now()
    let n = 0
    surface.setState({ t0, n })
    surface.every(FRAME_MS, () => {
      if (surface.isWindowFocused && !surface.isMotionReduced) surface.setState({ t0, n: ++n })
    })
  }
  const columns = Math.max(8, Math.round(props.columns))
  const rows = MASCOT_ROWS
  const pose = poseAt(planFor(columns, props.mood), st && !surface.isMotionReduced ? (Date.now() - st.t0) / 1000 : 0)

  const half = (SPRITE_W * PX_W) / 2
  const left0 = pose.x - half
  const top0 = rows - pose.lift - SPRITE_H * PX_H
  const out: unknown[] = []
  let k = 0
  // Pixels of the sprite's own grid; mirrored when it faces left
  const put = (list: readonly Pixel[], mirror: boolean) => {
    for (const p of list) {
      const c = mirror && pose.dir === -1 ? SPRITE_W - p.c - p.w : p.c
      out.push(<Box key={`p${k++}`} position="absolute" left={left0 + c * PX_W} top={top0 + p.r * PX_H} width={p.w * PX_W} height={p.h * PX_H} backgroundColor={p.color} />)
    }
  }
  // Small things that float beside it, placed by their corner
  const at = (list: readonly Pixel[], left: number, top: number) => {
    for (const p of list) out.push(<Box key={`p${k++}`} position="absolute" left={left + p.c * PX_W} top={top + p.r * PX_H} width={p.w * PX_W} height={p.h * PX_H} backgroundColor={p.color} />)
  }

  put(BODY, true)
  put(eyesPixels(pose.eyes), true)
  put(mouthPixels(pose.mouth), true)
  put(hatPixels(props.season), true)
  // The side it faces is where the small things are drawn; behind it the others
  const side = pose.dir
  const rightX = pose.x + side * (half + 0.1)
  if (pose.sweat) at(SWEAT, rightX, top0 + 4 * PX_H)
  if (pose.bang) at(BANG, rightX + 0.1, top0 - 4 * PX_H)
  if (pose.heart >= 0) at(HEART, pose.heart === 0 ? pose.x - half - 1.5 : rightX + 0.2, top0 - (pose.heart === 0 ? 2 : 3) * PX_H)
  if (pose.zs > 0) for (let i = 0; i < pose.zs; i++) at(ZEE[i] as Pixel[], rightX + i * 0.3, top0 - (2 + i * 3) * PX_H)
  for (const d of pose.drops) at(DROP, pose.x + d.dx - 0.25, rows - d.lift - 4 * PX_H)

  return <Box width={columns} height={rows}>{out as never}</Box>
}
