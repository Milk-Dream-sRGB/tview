import type { ClientSurface } from 'claude-code'

import { MASCOT_ROWS } from './mascot'
import { half, newCtl, scene } from './scene'
import type { Ctl, Props, Rect } from './scene'

// The milk carton's drawing, a surface module of the band (`Client` in a `BesidePrompt` cell). It runs on the app's
// own frame clock and rests while the window is not in front or the person asked for less motion; the hooks module does
// nothing per frame. A tick that changes nothing on screen redraws nothing. It paints only its own pixels: the rest of
// the region shows what is under it. What the chat is doing arrives as props (see `scene.ts`).

type Memory = { ctl: Ctl; n: number; props: Props; drawn: string }
type State = { m: Memory; n: number }

export const FRAME_MS = 130
const keyOf = (list: Rect[]) => list.map(r => `${r.left},${r.top},${r.width},${r.height},${r.color}`).join(';')

export default function Carton(props: Props, surface: ClientSurface<State>) {
  const { Box } = surface.elements
  let m = surface.state?.m
  if (m === undefined) {
    // Started once: the clock and the pointer listener live as long as the instance. The state is a new object at
    // every redraw (that is what asks for it) around the one `Memory` they all share.
    const made: Memory = { ctl: newCtl(Date.now()), n: 0, props, drawn: '' }
    m = made
    surface.setState({ m: made, n: 0 })
    surface.every(FRAME_MS, () => {
      if (!surface.isWindowFocused || surface.isMotionReduced) return
      if (keyOf(scene(made.ctl, made.props, Date.now())) !== made.drawn) surface.setState({ m: made, n: ++made.n })
    })
    surface.onPointer(e => {
      const c = made.ctl
      if (e.type !== 'down' || !made.props.clicks) return
      const x = e.fine?.x ?? e.x + 0.5
      const y = e.fine?.y ?? e.y + 0.5
      // On the carton: its width, and from its top down to the ground
      if (Math.abs(x - c.x) > half + 0.5 || y < c.top - 0.3) return
      const now = Date.now()
      const quick = now - c.lastClick < 1300
      c.lastClick = c.busyAt = now
      c.clicks += 1
      c.react = { kind: quick ? 'dance' : c.clicks % 3 === 0 ? 'startle' : 'fall', at: now }
      surface.setState({ m: made, n: ++made.n })
    })
  }
  m.props = props
  const list = scene(m.ctl, props, Date.now(), surface.isMotionReduced)
  m.drawn = keyOf(list)

  return (
    <Box width={Math.max(8, Math.round(props.columns))} height={MASCOT_ROWS}>
      {list.map((r, i) => <Box key={`p${i}`} position="absolute" left={r.left} top={r.top} width={r.width} height={r.height} backgroundColor={r.color} />) as never}
    </Box>
  )
}
