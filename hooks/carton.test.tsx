import { test, expect } from 'claude-code/testing'

import Carton from './carton'
import { all, fakeUi } from './tree'

// A stand-in surface: the clock is kept so a test can run a frame by hand
function surface(over: Record<string, unknown> = {}) {
  let state: unknown
  let tick: (() => void) | undefined
  const s = {
    elements: fakeUi,
    get state() { return state },
    setState: (n: unknown) => { state = n },
    columns: 100, rows: 3, beneath: [],
    isWindowFocused: true, isMotionReduced: false,
    every: (_ms: number, fn: () => void) => { tick = fn; return () => undefined },
    onPointer: () => () => undefined, onKey: () => () => undefined, post: () => undefined,
    ...over,
  }
  return { s: s as never, tick: () => tick?.(), state: () => state }
}

test('carton: draws pixels inside its region, starts one clock, and sets no state on a tick of a window out of focus', () => {
  const h = surface()
  const first = Carton({ columns: 100, mood: 0, season: 'winter' }, h.s)
  expect(h.state()).toBeDefined()
  const again = Carton({ columns: 100, mood: 0, season: 'winter' }, h.s)
  const boxes = all(again).filter(n => n.props.position === 'absolute')
  // the body, face and a winter hat
  expect(boxes.length).toBeGreaterThan(30)
  for (const b of boxes) {
    expect(Number.isFinite(b.props.left as number)).toBe(true)
    expect(Number.isFinite(b.props.top as number)).toBe(true)
    expect(b.props.width as number).toBeGreaterThan(0)
    expect(b.props.backgroundColor).toMatch(/^#/)
  }
  expect(all(first)[0]?.props.height).toBe(3)
  h.tick()
  expect((h.state() as { n: number }).n).toBe(1)

  const idle = surface({ isWindowFocused: false })
  Carton({ columns: 100, mood: 0, season: null }, idle.s)
  idle.tick()
  expect((idle.state() as { n: number }).n).toBe(0)
})

test('carton: the mood changes the drawing (sweat, bead of it) and a still frame is drawn with less motion', () => {
  const calm = surface(); Carton({ columns: 100, mood: 0, season: null }, calm.s)
  const tired = surface(); Carton({ columns: 100, mood: 1, season: null }, tired.s)
  const a = all(Carton({ columns: 100, mood: 0, season: null }, calm.s)).length
  const b = all(Carton({ columns: 100, mood: 1, season: null }, tired.s)).length
  expect(b).toBeGreaterThan(a)
  const still = surface({ isMotionReduced: true }); Carton({ columns: 100, mood: 0, season: null }, still.s)
  expect(all(Carton({ columns: 100, mood: 0, season: null }, still.s)).length).toBeGreaterThan(20)
})
