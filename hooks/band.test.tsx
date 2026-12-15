import { expect, test } from 'claude-code/testing'

// The band drawn by the engine's own surfaces: their element tables check the tree, so a pressable item made
// as a card (a Button around the icon and its value, engine 2.1.345) is refused here if a surface cannot draw it.
// The other tests use stand-in elements and cannot see that.
const BAND = {
  plugin: 'tview',
  component: 'AbovePrompt',
  props: {
    hasSurvey: false,
    isCollapsed: false,
    isWorking: false,
    maxRows: 4,
    bodyColumns: 140,
    scroll: { offset: 0, bodyRows: 20 },
    view: {},
  },
} as const

// What the band reads, as if a turn had been measured; every other value keeps its default
const SEEDED: Record<string, unknown> = {
  five: { percent: 25 },
  week: { percent: 62 },
  ctx: { percent: 30, tokens: 280_000 },
  others: [{ at: Date.now(), link: 'claude://claude.ai/epitaxy/local_test' }],
}

test('the band draws on the desktop and the terminal, and its buttons press', async ($, on) => {
  // Nothing sits beneath the plugin: these hooks stand for the engine
  // What the engine draws in the place by itself: nothing here, an empty row
  on('ui.render', ($, e) => {
    const { Box } = $.ui.resolve(e)
    return <Box />
  })
  // The plugin's state, kept here as the engine keeps it: a value and a version per key
  const kept = new Map<string, { value: unknown; version: number }>(Object.entries(SEEDED).map(([k, value]) => [k, { value, version: 1 }]))
  on('state.get', (_, e) => ({ value: kept.get((e as { key: string }).key) ?? { value: undefined, version: 0 } }))
  on('state.set', (_, e) => {
    const { key, value } = e as { key: string; value: unknown }
    const version = (kept.get(key)?.version ?? 0) + 1
    kept.set(key, { value, version })
    return { value: { isSet: true, version } }
  })
  on('session.model', () => ({ value: 'claude-sonnet-5-5' }))
  on('ui.open', () => ({ value: { isPlaced: true } }))

  for (const surface of ['desktop', 'terminal'] as const) {
    const ui = await $.ui.mount({ ...BAND, surface })
    expect(await ui.drawn()).toBeDefined()
    const keys = (await ui.findAll({ type: 'Button' })).map(b => b.key)
    expect(keys).toEqual(['five', 'short', 'ctx', 'go0'])
    // on the desktop the pressed items are cards: the vector icon lies inside the Button
    if (surface === 'desktop') expect((await ui.findAll({ type: 'Svg' })).length).toBeGreaterThan(5)
    // a press lands on the Button that holds the icon and its value
    expect(await ui.press({ key: 'short' })).toBeDefined()
    expect(await ui.press({ key: 'ctx' })).toBeDefined()
    expect(await ui.press({ key: 'five' })).toBeDefined()
    await ui.unmount()
  }
})
