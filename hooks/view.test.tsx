import { test, expect } from 'claude-code/testing'

import { bandInfo, renderBand, renderMascot } from './view'
import type { BandInput } from './view'
import { PALE_ORANGE, PALE_RED, PALE_YELLOW, DOT_GREEN } from './shared'
import { all, button, buttons, fakeUi, shown, textOf } from './tree'

const T = 1_000_000_000_000
const HOUR = 3_600_000
const MIN = 60_000

const input = (over: Partial<BandInput> = {}): BandInput => ({
  bodyColumns: 120,
  now: T,
  five: { percent: 25, resetsAt: new Date(T + 2 * HOUR).toISOString() },
  week: { percent: 62 },
  ctx: { percent: 11, tokens: 106_000 },
  tokens: { read: 825_000, written: 10_000, fresh: 4, output: 5_000, at: T - 10 * MIN, steps: 17 },
  short: 'off',
  images: 19,
  turns: 68,
  agents: 0,
  renewDays: null,
  others: [],
  ...over,
})
const calls: string[] = []
const acts = { toggleShort: () => void calls.push('short'), open: (l: string) => void calls.push(`open ${l}`), refresh: () => void calls.push('refresh'), openPane: () => void calls.push('pane'), usage: () => void calls.push('usage') }
const draw = (over: Partial<BandInput> = {}) => renderBand(fakeUi, input(over), acts)

test('band: every item of a roomy band is drawn with its value', () => {
  const texts = shown(draw())
  for (const want of ['◔ 25%', '↺ 2', '○ 106k', '⋯ 17', '◉ 825k', '✎ 10k', '↓ 5k', '△ 50', '◑ 62%']) {
    expect(texts).toContain(want.replace(/ /g, ' '))
  }
  expect(buttons(draw()).map(b => b.props.key).sort()).toEqual(['ctx', 'five', 'short', 'week'])
  expect(texts).toContain('≡ 68/19')
})

test('band: new input shows only when it is unusually large, requests of the turn always show', () => {
  const plain = (s: string | undefined) => s?.replace(/ /g, ' ')
  const found = (prefix: string, over: Partial<BandInput> = {}) => plain(shown(draw(over)).find(t => t.startsWith(prefix)))
  const tk = (fresh: number, steps?: number) => ({ tokens: { read: 1, written: 1, fresh, output: 1, at: T - MIN, steps } })
  expect(found('↑')).toBeUndefined()
  expect(found('↑', tk(49, 3))).toBeUndefined()
  expect(found('↑', tk(50, 3))).toBe('↑ 50')
  expect(found('↑', tk(12_400, 3))).toBe('↑ 12k')
  // a record saved before the count existed shows a dash, not a wrong number
  expect(found('⋯', tk(4))).toBe('⋯ —')
  expect(found('⋯', tk(4, 1))).toBe('⋯ 1')
})

test('band: pressing the 5-hour limit refreshes the limits, the weekly one runs /usage', () => {
  calls.length = 0
  ;(button(draw(), 'five')?.props.onPress as () => void)()
  expect(calls).toEqual(['refresh'])
  ;(button(draw(), 'week')?.props.onPress as () => void)()
  expect(calls).toEqual(['refresh', 'usage'])
})

test('band: the context opens the pane, and the price of the next request stands beside it', () => {
  calls.length = 0
  ;(button(draw(), 'ctx')?.props.onPress as () => void)()
  expect(calls).toEqual(['pane'])
  expect(shown(draw({ model: 'claude-sonnet-5-5', cache: { expiresAt: T - MIN, ttl: '1h' } }))).toContain('≈2%')
  expect(shown(draw({ model: 'claude-sonnet-5-5', cache: { expiresAt: T + MIN, ttl: '1h' } }))).toContain('<0.1%')
  // the engine's own count of what a cold request writes wins over the context's size: 50k x $4/M = $0.20, about 1%
  expect(shown(draw({ model: 'claude-sonnet-5-5', cache: { expiresAt: T - MIN, ttl: '1h', recache: 50_000 } }))).toContain('≈0.9%')
  // after a restart the engine gives no end: the last turn (10 minutes ago) keeps the cache warm
  expect(shown(draw({ model: 'claude-sonnet-5-5', cache: { ttl: '1h' } }))).toContain('<0.1%')
  expect(shown(draw()).some(s => s.startsWith('≈'))).toBe(false)
  // the figure has a box of its own with room to spare, so it is never cut
  const cold = draw({ model: 'claude-sonnet-5-5', cache: { expiresAt: T - MIN, ttl: '1h' } })
  const box = all(cold).find(n => n.type === 'Box' && n.props.key === 'next')
  expect(box?.props.width).toBe(5)
  expect(box?.props.flexShrink).toBe(0)
})

test('band: the short button shows its state, and pressing runs the actions', () => {
  expect(button(draw(), 'short')?.props.label).toBe('✧ short')
  expect(button(draw({ short: 'once' }), 'short')?.props.label).toBe('✦ short')
  expect(button(draw({ short: 'always' }), 'short')?.props.label).toBe('✸ short')
  calls.length = 0
  ;(button(draw(), 'short')?.props.onPress as () => void)()
  expect(calls).toEqual(['short'])
})

test('band: images only show after the slash once there are any, an unknown count is a dash', () => {
  expect(shown(draw({ images: 0, turns: 7 }))).toContain('≡ 7')
  expect(shown(draw({ images: null, turns: null }))).toContain('≡ —')
})

test('band: the 5h percent is green up to 5, plain from 6 to 95, red from 96', () => {
  const colorOf = (p: number) => all(draw({ five: { percent: p } })).find(n => n.type === 'Text' && /^[○◔◑◕●]/.test(textOf(n)))?.props.color
  expect(colorOf(0)).toBe(DOT_GREEN)
  expect(colorOf(5)).toBe(DOT_GREEN)
  expect(colorOf(6)).toBeUndefined()
  expect(colorOf(95)).toBeUndefined()
  expect(colorOf(96)).toBe(PALE_RED)
})

test('band: a narrow band drops middle items whole, never cuts with an ellipsis, keeps both limits', () => {
  let previous = Infinity
  for (const columns of [120, 90, 70, 60, 50, 44, 36, 30, 24, 20]) {
    const texts = shown(draw({ bodyColumns: columns }))
    expect(texts.some(t => t.includes('…'))).toBe(false)
    expect(texts).toContain('◔ 25%')
    expect(texts).toContain('◑ 62%')
    expect(texts.length <= previous).toBe(true)
    previous = texts.length
  }
})

test('band: the cache timer counts down, shows <10 at the end and a dash when cold', () => {
  const at = (ago: number) => shown(draw({ tokens: { read: 1, written: 1, fresh: 1, output: 1, at: T - ago } })).find(t => t.startsWith('△'))
  expect(at(10 * MIN)).toBe('△ 50')
  expect(at(55 * MIN)).toBe('△ <10')
  expect(at(61 * MIN)).toBe('△ —')
  expect(shown(draw({ tokens: null })).find(t => t.startsWith('△'))).toBe('△ —')
})

test('band: the agents marker only while some run', () => {
  expect(shown(draw()).some(t => t.startsWith('◈'))).toBe(false)
  expect(shown(draw({ agents: 2 }))).toContain('◈ 2')
})

test('band: the weekly number is always shown, and the weekly icon keeps the plain ink near the reset', () => {
  const weekTexts = (week: BandInput['week']) => shown(draw({ week })).filter(t => t.startsWith('◑') || t.startsWith('◕') || t.startsWith('●'))
  expect(weekTexts({ percent: 79 })).toEqual(['◕\u00a079%'])
  expect(weekTexts({ percent: 80 })).toEqual(['◕\u00a080%'])
  const Svg = (props: Record<string, unknown>) => ({ type: 'Svg', props })
  const weekSvg = (resetsIn: number) => String(all(renderBand({ ...(fakeUi as object), Svg } as never, input({ week: { percent: 50, resetsAt: new Date(T + resetsIn).toISOString() } }), acts)).filter(n => n.type === 'Svg').find(n => /^Weekly/.test(String(n.props.alt)))?.props.source)
  expect(weekSvg(30 * HOUR)).toContain('currentColor')
  expect(weekSvg(23 * HOUR)).not.toContain(DOT_GREEN)
})

test('band: there are no drawn separators, gaps are empty boxes', () => {
  const Svg = (props: Record<string, unknown>) => ({ type: 'Svg', props })
  const svgs = all(renderBand({ ...(fakeUi as object), Svg } as never, input(), acts)).filter(n => n.type === 'Svg')
  expect(svgs.some(n => /M8 2v12/.test(String(n.props.source)))).toBe(false)
})

test('band: no weekly limit, no weekly item', () => {
  expect(shown(draw({ week: null })).some(t => t.startsWith('◑'))).toBe(false)
})

test('band: dots of other chats, warm ones only, coloured by the cache timer, each one a button that opens its chat', () => {
  const link = (n: string) => `claude://claude.ai/epitaxy/local_${n}`
  const tree = draw({ others: [
    { at: T - 5 * MIN, link: link('a') },
    { at: T - 50 * MIN, link: link('b') },
    { at: T - 58 * MIN, link: link('c') },
    { at: T - 61 * MIN, link: link('cold') },
  ] })
  const dots = all(tree).filter(n => n.type === 'Text' && textOf(n) === '●')
  expect(dots.map(d => d.props.color)).toEqual([DOT_GREEN, PALE_YELLOW, PALE_RED])
  expect(buttons(tree).filter(b => String(b.props.key).startsWith('go')).length).toBe(3)
  calls.length = 0
  ;(button(tree, 'go1')?.props.onPress as () => void)()
  expect(calls).toEqual([`open ${link('b')}`])
})

test('band: dots stand left of the weekly limit', () => {
  const texts = shown(draw({ others: [{ at: T - 5 * MIN, link: 'claude://x' }] }))
  expect(texts.indexOf('●')).toBeLessThan(texts.indexOf('◑ 62%'))
})

test('band: nothing known yet, dashes instead of numbers and nothing broken', () => {
  const texts = shown(draw({ five: null, week: null, ctx: null, tokens: null, images: null, turns: null, others: [] }))
  expect(texts).toContain('○ —')
  expect(texts.some(t => t.startsWith('◔'))).toBe(false)
})

test('band: a margin of two cells against a band narrower than it reports, and never narrower than 20', () => {
  const root = (columns: number) => draw({ bodyColumns: columns }) as unknown as { props: { width: number; marginLeft: number; height: number } }
  expect(root(120).props.width).toBe(118)
  expect(root(120).props.marginLeft).toBe(1)
  expect(root(120).props.height).toBe(1)
  expect(root(10).props.width).toBe(20)
})

// With the desktop's Svg the icons are vector, the value follows, and short stays a button over their icon
test('band: with Svg the icons are drawn as vectors and the presses are kept', () => {
  const Svg = (props: Record<string, unknown>) => ({ type: 'Svg', props })
  const tree = renderBand({ ...(fakeUi as object), Svg } as never, input({ bodyColumns: 130, five: { percent: 25, resetsAt: new Date(T + 2 * HOUR).toISOString() } }), acts)
  const svgs = all(tree).filter(n => n.type === 'Svg')
  expect(svgs.length).toBe(11)
  for (const s of svgs) {
    expect(String(s.props.source)).toContain('<svg')
    expect(String(s.props.alt).length > 0 || /M8 2v12/.test(String(s.props.source))).toBe(true)
  }
  // a pressed item is one Button around its icon and value (a card): nothing lies over the icon
  expect(shown(tree)).toContain('25%')
  // the 5-hour limit's Button holds its icon alone (0.59.1): the percent stands beside it
  const five = button(tree, 'five')
  expect(all(five).some(n => n.type === 'Svg')).toBe(true)
  expect(all(five).filter(n => n.type === 'Text').map(textOf)).toEqual([])
  expect(five?.props.label).toBe('◔')
  // the context's Button holds its icon alone (0.59.0): the number stands beside it, outside the press block
  expect(all(button(tree, 'ctx')).some(n => n.type === 'Svg')).toBe(true)
  expect(all(button(tree, 'ctx')).filter(n => n.type === 'Text').length).toBe(0)
  expect(shown(tree)).toContain('106k')
  // no empty Button laid over an icon any more: each one holds what it presses
  expect(buttons(tree).every(b => b.props.children !== undefined)).toBe(true)
  expect(shown(tree)).toContain('62%')
  // the countdown and the cache timer have no digits any more
  expect(shown(tree).some(t => /^[↺△]/.test(t))).toBe(false)
  expect(buttons(tree).map(b => b.props.key)).toEqual(['five', 'short', 'ctx', 'week'])
  calls.length = 0
  ;(button(tree, 'short')?.props.onPress as () => void)()
  expect(calls).toEqual(['short'])
})

test('band: the context icon turns pale orange from 200k and red from 400k, the number stays plain', () => {
  const Svg = (props: Record<string, unknown>) => ({ type: 'Svg', props })
  const ctxSvg = (tokens: number) => String(all(renderBand({ ...(fakeUi as object), Svg } as never, input({ ctx: { percent: 20, tokens } }), acts)).filter(n => n.type === 'Svg').find(n => n.props.alt === 'Context')?.props.source)
  expect(ctxSvg(150_000)).toContain('currentColor')
  expect(ctxSvg(200_000)).toContain(PALE_ORANGE)
  expect(ctxSvg(399_000)).toContain(PALE_ORANGE)
  expect(ctxSvg(400_000)).toContain(PALE_RED)
})

test('band: the snowflake is not a button, and without Svg the cache stays a plain glyph', () => {
  expect(buttons(draw()).map(b => b.props.key)).toEqual(['five', 'short', 'ctx', 'week'])
})

test('band: the token icons do not come and go with the digits of the numbers', () => {
  // the same band width, token numbers of different lengths: the same items stay
  const keys = (read: number, fresh: number) => {
    const b = bandInfo(input({ bodyColumns: 100, tokens: { read, written: 10_000, fresh, output: 5_000, at: T - 10 * MIN } }), true)
    return [...b.left, ...b.middle, ...b.right].map(it => it.key).join()
  }
  for (const columns of [90, 100, 110, 120, 130, 140]) {
    const at = (read: number, fresh: number) => {
      const b = bandInfo(input({ bodyColumns: columns, tokens: { read, written: 10_000, fresh, output: 5_000, at: T - 10 * MIN } }), true)
      return [...b.left, ...b.middle, ...b.right].map(it => it.key).join()
    }
    expect(at(4, 4)).toBe(at(825_000, 49))
    expect(at(99_000, 1)).toBe(at(1_200_000, 48))
  }
  expect(keys(1, 1)).toBe(keys(999_000, 49))
})

test('band: token numbers are drawn as long as they are, no blanks after them (even gaps)', () => {
  const Svg = (props: Record<string, unknown>) => ({ type: 'Svg', props })
  const tree = renderBand({ ...(fakeUi as object), Svg } as never, input({ bodyColumns: 140, tokens: { read: 142_000, written: 8_000, fresh: 4, output: 3_000, at: T - 10 * MIN, steps: 2 } }), acts)
  const texts = all(tree).filter(n => n.type === 'Text').map(textOf)
  for (const want of ['142k', '8k', '2', '3k']) expect(texts).toContain(want)
})


test('band: once the cache has cooled the numbers of the last turn show a dash', () => {
  const dash = (tokens: BandInput['tokens']) => shown(draw({ tokens })).filter(t => /^[◉✎⋯↓]/.test(t)).map(t => t.replace(/ /g, ' '))
  expect(dash({ read: 825_000, written: 10_000, fresh: 4, output: 5_000, at: T - 61 * MIN, steps: 17 })).toEqual(['◉ —', '✎ —', '⋯ —', '↓ —'])
  expect(dash({ read: 825_000, written: 10_000, fresh: 4, output: 5_000, at: T - 10 * MIN, steps: 17 })).toEqual(['◉ 825k', '✎ 10k', '⋯ 17', '↓ 5k'])
})

const withSvg = { ...(fakeUi as object), Svg: (props: Record<string, unknown>) => ({ type: 'Svg', props }) } as never
const seasonImages = (tree: unknown) => all(tree).filter(n => n.type === 'Svg' && n.props.alt === '')

test('band: the season lies under the row, first among the siblings, drawn in a frame that plays the fall, and none of it is a button', () => {
  const tree = renderBand(withSvg, input({ season: 'winter' }), acts)
  // winter: the snow field and, with some context, the drift; spring: the field, the grass and a sign at each end
  expect(seasonImages(tree).length).toBe(2)
  expect(seasonImages(tree)[0]?.props.isInteractive).toBe(true)
  expect(seasonImages(tree)[1]?.props.isInteractive).toBeUndefined()
  expect(seasonImages(renderBand(withSvg, input({ season: 'winter', ctx: null }), acts)).length).toBe(1)
  expect(seasonImages(renderBand(withSvg, input({ season: 'spring' }), acts)).length).toBe(4)
  const first = all(tree).find(n => n.props.key === 'season')
  expect(first?.props.position).toBe('absolute')
  expect(first?.props.overflow).toBe('hidden')
  expect(first?.props.top).toBe(-1)
  expect(first?.props.height).toBe(3)
  expect(buttons(tree).map(b => b.props.key)).toEqual(['five', 'short', 'ctx', 'week'])
  // no season, no images; without Svg (the terminal) nothing is drawn either
  expect(seasonImages(renderBand(withSvg, input(), acts)).length).toBe(0)
  expect(all(renderBand(fakeUi, input({ season: 'winter' }), acts)).some(n => n.props.key === 'season')).toBe(false)
})

test('band: a very small window keeps the two limits and every pressable item stays unshrunk', () => {
  const dots = [{ at: T - MIN, link: 'claude://a' }, { at: T - 2 * MIN, link: 'claude://b' }]
  const info = bandInfo(input({ bodyColumns: 22, others: dots }), true)
  const kept = [...info.left, ...info.middle, ...info.right].map(i => i.key)
  expect(kept).toContain('five')
  expect(kept).toContain('week')
  expect(kept).not.toContain('0')
  const tree = renderBand(withSvg, input({ bodyColumns: 22, others: dots }), acts)
  for (const b of buttons(tree)) {
    const holder = all(tree).find(n => all(n).slice(1).includes(b) && n.type === 'Box' && n.props.flexShrink === 0)
    expect(holder).toBeDefined()
  }
})

test('band: on the home page of a new chat no picture sits inside a Button, and every press still works', () => {
  const Svg = (p: object) => ({ type: 'Svg', props: p, children: [] })
  const tree = renderBand({ ...(fakeUi as object), Svg } as never, input({ isDraft: true }), acts)
  const pressable = buttons(tree)
  expect(pressable.map(b => b.props.key).sort()).toEqual(['ctx', 'five', 'short', 'week'])
  for (const b of pressable) {
    expect(all(b).filter(n => n.type === 'Svg').length).toBe(0)
    expect(b.props.label).toBe('\u2800')
  }
  const alts = all(tree).filter(n => n.type === 'Svg').map(n => String(n.props.alt))
  for (const alt of ['5-hour limit', 'Context', 'Short answer: off', 'Weekly limit']) expect(alts).toContain(alt)
  calls.length = 0
  for (const key of ['five', 'week', 'ctx', 'short']) (button(tree, key)?.props.onPress as () => void)()
  expect(calls).toEqual(['refresh', 'usage', 'pane', 'short'])
})

test('mascot strip: its own rows above the band, one frame that plays, nothing pressable; none without Svg or on a tiny band', () => {
  const strip = renderMascot(withSvg, 120)
  const box = all(strip).find(n => n.props.key === 'mascot')
  expect(box?.props.height).toBe(2)
  expect(box?.props.overflow).toBe('hidden')
  const img = all(strip).find(n => n.type === 'Svg')
  expect(img?.props.isInteractive).toBe(true)
  expect(buttons(strip).length).toBe(0)
  expect(renderMascot(fakeUi, 120)).toBeNull()
  expect(renderMascot(withSvg, 20)).toBeNull()
})
