import { expect, test } from 'claude-code/testing'
import type { TestBody } from 'claude-code/testing'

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

type On = Parameters<TestBody>[1]

// Nothing sits beneath the plugin: these hooks stand for the engine. The plugin's state is kept here as the
// engine keeps it, a value and a version per key (the test `$` has no `state` of its own to seed).
function engine(on: On) {
  const kept = new Map<string, { value: unknown; version: number }>(Object.entries(SEEDED).map(([k, value]) => [k, { value, version: 1 }]))
  on('state.get', (_, e) => ({ value: kept.get((e as { key: string }).key) ?? { value: undefined, version: 0 } }))
  on('state.set', (_, e) => {
    const { key, value } = e as { key: string; value: unknown }
    const version = (kept.get(key)?.version ?? 0) + 1
    kept.set(key, { value, version })
    return { value: { isSet: true, version } }
  })
  // What the engine draws in the place by itself: nothing here, an empty row
  on('ui.render', ($, e) => {
    const { Box } = $.ui.resolve(e)
    return <Box />
  })
  on('session.model', () => ({ value: 'claude-sonnet-5-5' }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('turn.start', (_, e) => ({ turnId: e.turnId }))
  return kept
}

test('the band draws on the desktop and the terminal, and its buttons press', async ($, on) => {
  engine(on)
  for (const surface of ['desktop', 'terminal'] as const) {
    const ui = await $.ui.mount({ ...BAND, surface })
    expect(await ui.drawn()).toBeDefined()
    const keys = (await ui.findAll({ type: 'Button' })).map(b => b.key)
    expect(keys).toEqual(['five', 'short', 'mode', 'ctx', 'go0', 'week'])
    // on the desktop the pressed items are cards: the vector icon lies inside the Button
    if (surface === 'desktop') expect((await ui.findAll({ type: 'Svg' })).length).toBeGreaterThan(5)
    // a press lands on the Button that holds the icon and its value
    expect(await ui.press({ key: 'ctx' })).toBeDefined()
    expect(await ui.press({ key: 'five' })).toBeDefined()
    await ui.unmount()
  }
})

test('the home page of a new chat: the engine names the place, the pictures stand outside the Buttons', async ($, on) => {
  const kept = engine(on)
  const ui = await $.ui.mount({ ...BAND, requestId: 'above-prompt-draft', surface: 'desktop' })
  const buttons = await ui.findAll({ type: 'Button' })
  expect(buttons.map(b => b.key)).toEqual(['five', 'short', 'mode', 'ctx', 'go0', 'week'])
  for (const b of buttons) expect(b.props.label).toBe('\u2800')
  await ui.press({ key: 'short' })
  expect(kept.get('shortMode')?.value).toBe('once')
  await ui.unmount()
})

test('the /usage answer is drawn as a card, an unknown text is left to the app', async ($, on) => {
  engine(on)
  const mount = (text: string) => $.ui.mount({ plugin: 'tview', component: 'CommandOutput', props: { command: 'usage', args: '', text, isErrored: false }, surface: 'desktop' })
  const card = await mount('Current session: 17% used · 56m of 5h · resets Dec 19, 4:10pm (Europe/Moscow)')
  expect((await card.findAll({ type: 'Svg' })).length).toBe(1)
  await card.unmount()
  const plain = await mount('Total cost: $0.42')
  expect((await plain.findAll({ type: 'Svg' })).length).toBe(0)
  await plain.unmount()
})

test('short goes round: the next message, every message, off', async ($, on) => {
  const kept = engine(on)
  const ui = await $.ui.mount({ ...BAND, surface: 'terminal' })
  const label = async () => String((await ui.find({ key: 'short' }))?.props.label)
  expect(await label()).toBe('✧')
  await ui.press({ key: 'short' })
  // the stand-in state above does not redraw the band, so the state is read, not the label
  expect(kept.get('shortMode')?.value).toBe('once')
  await ui.press({ key: 'short' })
  expect(kept.get('shortMode')?.value).toBe('always')
  await ui.press({ key: 'short' })
  expect(kept.get('shortMode')?.value).toBe('off')
  await ui.unmount()
})

test('an agent counts from the start of each of its turns, a woken one too', async ($, on) => {
  const kept = engine(on)
  // a turn of an agent that no spawn announced (a message woke it): it is counted all the same, once
  await $.turn.start({ text: '', turnId: 't1', agentId: 'a1' })
  await $.turn.start({ text: '', turnId: 't2', agentId: 'a1' })
  await $.turn.start({ text: '', turnId: 't3', agentId: 'a2' })
  // the main loop's own turn is no agent
  await $.turn.start({ text: 'hi', turnId: 't4' })
  expect(kept.get('agents')?.value).toEqual(['a1', 'a2'])
  const ui = await $.ui.mount({ ...BAND, surface: 'terminal' })
  // the orbit's value: nothing else on this band reads 2
  expect((await ui.findAll({ type: 'Text' })).map(t => t.text)).toContain('2')
  await ui.unmount()
})

// The side pane drawn by the engine's own surfaces: the cards' frames, the price table, the buttons
test('the pane draws on the desktop and the terminal, folded and open, and its buttons press', async ($, on) => {
  const kept = engine(on)
  on('agent.list', () => ({ value: [{ id: 'a1', description: 'Search', type: 'Explore', status: 'running', kind: 'local_agent', tokenCount: 42_000 }] as never }))
  for (const surface of ['desktop', 'terminal'] as const) {
    const props = { title: 'tview', isFocused: false, bodyColumns: 70, placement: 'dock', scroll: { offset: 0, bodyRows: 40 }, view: {} } as const
    const ui = await $.ui.mount({ plugin: 'tview', component: 'Pane', requestId: 'tview', props, surface })
    const keys = (await ui.findAll({ type: 'Button' })).map(b => b.key)
    for (const key of ['help', 'refresh', 'short-off', 'short-once', 'short-always', 'agent-a1', 'lang-ru', 'lang-en']) expect(keys).toContain(key)
    await ui.press({ key: 'help' })
    expect(kept.get('paneHelp')?.value).toBe(true)
    await ui.press({ key: 'short-always' })
    expect(kept.get('shortMode')?.value).toBe('always')
    await ui.press({ key: 'short-off' })
    await ui.press({ key: 'help' })
    await ui.press({ key: 'lang-en' })
    expect(kept.get('paneLang')?.value).toBe('en')
    await ui.press({ key: 'lang-ru' })
    await ui.unmount()
    // the minimized pane on the desktop
    if (surface === 'desktop') {
      const small = await $.ui.mount({ plugin: 'tview', component: 'Pane', requestId: 'tview', props: { ...props, placement: 'widget' }, surface })
      expect((await small.findAll({ type: 'Button' })).length).toBe(0)
      await small.unmount()
    }
  }
})

test('the band keeps no focus ring after a press, a pane keeps its own', async ($, on) => {
  engine(on)
  on('ui.focus', { plugin: '*' }, () => ({}))
  const band = await $.ui.focus({ component: 'AbovePrompt', requestId: 'band', plugin: 'tview', element: 'ctx', origin: { kind: 'person' } })
  expect(band.deny).toBeDefined()
  const pane = await $.ui.focus({ component: 'Pane', requestId: 'tview', plugin: 'tview', element: 'help', origin: { kind: 'person' } })
  expect(pane.deny).toBeUndefined()
})

// The user's report of 0.63.2: the language and season buttons of the pane did nothing (a snow frame lay over
// them; the pane's snow is gone since 0.64.0). The engine's own surfaces check the tree and run the presses.
test('the pane: the language and season buttons press', async ($, on) => {
  const kept = engine(on)
  for (const surface of ['desktop', 'terminal'] as const) {
    const props = { title: 'tview', isFocused: false, bodyColumns: 70, placement: 'dock', scroll: { offset: 0, bodyRows: 40 }, view: {} } as const
    const ui = await $.ui.mount({ plugin: 'tview', component: 'Pane', requestId: 'tview', props, surface })
    const keys = (await ui.findAll({ type: 'Button' })).map(b => b.key)
    for (const key of ['lang-ru', 'lang-en', 'season-auto', 'season-off', 'season-winter', 'season-spring', 'season-summer', 'season-autumn']) expect(keys).toContain(key)
    // nothing in the pane lies over the buttons: no snow frame, no absolute box
    expect((await ui.find({ key: 'season' })) === undefined).toBe(true)
    await ui.press({ key: 'lang-en' })
    expect(kept.get('paneLang')?.value).toBe('en')
    await ui.press({ key: 'lang-ru' })
    expect(kept.get('paneLang')?.value).toBe('ru')
    await ui.press({ key: 'season-spring' })
    expect(kept.get('seasonMode')?.value).toBe('spring')
    await ui.press({ key: 'season-auto' })
    expect(kept.get('seasonMode')?.value).toBe('auto')
    await ui.unmount()
  }
})
