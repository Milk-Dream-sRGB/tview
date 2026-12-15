import { test, expect } from 'claude-code/testing'

import { cacheMsLeft, fmtShare, isWarm, priceOf, resendTokens, stepCost } from './cost'
import { cacheBar, limitBar } from './bars'
import { missText, renderPane, untilText } from './pane'
import { all, button, fakeUi, shown } from './tree'

test('cost: a model is told by the longest id it starts with', () => {
  expect(priceOf('claude-sonnet-5-5[1m]')?.name).toBe('Sonnet 5.5')
  expect(priceOf('claude-sonnet-5')?.name).toBe('Sonnet 5')
  expect(priceOf('some-other-model')).toBeNull()
})

test('cost: a cold cache is far dearer than a warm one', () => {
  const s = stepCost('claude-sonnet-5-5', 300_000)
  expect(s?.warm.usd.toFixed(2)).toBe('0.03')
  expect(s?.cold.usd.toFixed(2)).toBe('1.20')
  expect(fmtShare(s?.cold.five ?? 0)).toBe('5%')
  expect(fmtShare(s?.warm.five ?? 0)).toBe('0%')
})

test('cost: the engine says when the cache ends, else an hour from the last turn; a model switch cools it', () => {
  expect(cacheMsLeft({ expiresAt: 5_000, ttl: '5m' }, 0, 1_000)).toBe(4_000)
  // a record with no end (an app restart, no request yet) is no word on it: the last turn decides, not 'cold'
  expect(cacheMsLeft({ ttl: '1h' }, 0, 1_000)).toBe(3_599_000)
  expect(cacheMsLeft({ ttl: '1h' }, undefined, 1_000)).toBeNull()
  expect(cacheMsLeft(null, 1_000, 61_000)).toBe(3_540_000)
  expect(cacheMsLeft(null, undefined, 1_000)).toBeNull()
  expect(isWarm(60_000, 'claude-opus-5-5', 'claude-sonnet-5-5')).toBe(false)
  expect(isWarm(60_000, 'claude-opus-5-5[1m]', 'claude-opus-5-5')).toBe(true)
})

test('cost: the next request sends what the engine counted, else the context', () => {
  expect(resendTokens({ ttl: '1h', recache: 250_000 }, 280_000)).toBe(250_000)
  expect(resendTokens({ ttl: '1h' }, 280_000)).toBe(280_000)
  expect(resendTokens({ ttl: '1h', recache: 0 }, 280_000)).toBe(280_000)
  expect(resendTokens(null, undefined)).toBeUndefined()
})

test('pane: the causes of a cache miss read as words, each once, an unknown one as it is', () => {
  expect(missText(['model_changed', 'ttl_expired_1h'])).toBe('сменилась модель, кеш истёк (час)')
  expect(missText(['unknown', 'unknown'])).toBe('причина не ясна')
  expect(missText(['something_new'])).toBe('something_new')
})

test('bars: used, then what the request adds; the cache goes out segment by segment', () => {
  expect(limitBar(4, 0, 5)).toContain('width="27.0"')
  expect(cacheBar(60, '1h').match(/opacity="0.9"/g)?.length).toBe(6)
  expect(cacheBar(0, '1h')).not.toContain('opacity="0.9"')
})

const PANE_IN = {
  model: 'claude-sonnet-5-5', tokens: 320_000, resend: 300_000, miss: ['model_changed'], spent: 4.2, ttl: '1h' as const, warmMinutes: 42, ctxPercent: 30,
  five: 4, week: 56, fiveResetMs: 130 * 60_000, weekResetMs: (3 * 24 + 4) * 3_600_000, short: 'off' as const, helpOpen: false, lang: 'ru' as const, season: 'auto' as const, snow: null, paneSnow: true, rows: 40, placement: 'dock', columns: 80,
  agents: [
    { id: 'a1', description: 'Поиск', type: 'Explore', status: 'running', model: 'claude-haiku-5-5', tokens: 42_000, usd: 0.012 },
    { id: 'a0', description: 'Старый', type: 'Explore', status: 'completed', tokens: 1_000 },
  ],
}
const paneCalls: string[] = []
const paneActs = {
  setShort: (m: string) => void paneCalls.push(`short ${m}`),
  refresh: () => void paneCalls.push('refresh'),
  openAgent: (id: string) => void paneCalls.push(`agent ${id}`),
  toggleHelp: () => void paneCalls.push('help'),
  setLang: (l: string) => void paneCalls.push(`lang ${l}`),
  setSeason: (m: string) => void paneCalls.push(`season ${m}`),
  setPaneSnow: (on: boolean) => void paneCalls.push(`panesnow ${on}`),
}

test('pane: cards for the chat, the next request as a table, the limits with their resets, short, the agents', () => {
  const tree = renderPane(fakeUi, PANE_IN, paneActs)
  const texts = shown(tree).join('\n')
  for (const want of ['Sonnet 5.5', '320k токенов', 'Кеш тёплый, ещё 42 мин', 'Последний промах: сменилась модель', 'Весь чат по ценам API', '$4.20',
    'Следующий запрос', 'если остынет', '≈5%', '5 часов 4%', 'сброс через 2 ч 10 мин', 'Неделя 56%', 'сброс через 3 дн 4 ч',
    'Ответы обычной длины.', 'Агенты · 1', '● Поиск', 'Explore · Haiku 5.5 · 42k токенов · $0.01', '✓ Старый']) expect(texts).toContain(want)
  // the running agent comes first, the ended one after it
  expect(texts.indexOf('● Поиск')).toBeLessThan(texts.indexOf('✓ Старый'))
  // how it is counted stays folded until pressed
  expect(texts.includes('Цена следующего запроса считается')).toBe(false)
  expect(shown(renderPane(fakeUi, { ...PANE_IN, helpOpen: true }, paneActs)).join('\n')).toContain('Цена следующего запроса считается')
})

test('pane: every button does its own thing', () => {
  const tree = renderPane(fakeUi, PANE_IN, paneActs)
  paneCalls.length = 0
  for (const key of ['help', 'refresh', 'short-once', 'short-always', 'short-off', 'agent-a1', 'lang-en', 'lang-ru']) (button(tree, key)?.props.onPress as () => void)()
  expect(paneCalls).toEqual(['help', 'refresh', 'short once', 'short always', 'short off', 'agent a1', 'lang en', 'lang ru'])
  // the current mode is the primary button
  expect(button(renderPane(fakeUi, { ...PANE_IN, short: 'always' }, paneActs), 'short-always')?.props.variant).toBe('primary')
})

test('pane: the minimized form reads at a glance and has no buttons', () => {
  const tree = renderPane(fakeUi, { ...PANE_IN, placement: 'widget' }, paneActs)
  expect(shown(tree)).toEqual(['5 ч 4% · запрос <0.1%', 'кеш 42 мин · неделя 56%'])
  expect(all(tree).some(n => n.type === 'Button')).toBe(false)
})

test('pane: in English every word is English, the same cards in the same order', () => {
  const texts = shown(renderPane(fakeUi, { ...PANE_IN, lang: 'en', helpOpen: true }, paneActs)).join('\n')
  for (const want of ['320k tokens', 'Cache warm, 42 min left', 'lives an hour', 'Last miss: the model changed', 'The whole chat at API prices',
    'Next request', 'sending the chat again', 'if it cools', '5 hours 4%', 'resets in 2 h 10 min', 'Week 56%', 'resets in 3 d 4 h',
    'Answers of the usual length.', 'Agents · 1', 'press one to open it', 'The price of the next request covers']) expect(texts).toContain(want)
  // nothing Russian is left, model and agent names aside (the test agent is called in Russian)
  expect(/[а-яё]/i.test(texts.replace(/Поиск|Старый/g, ''))).toBe(false)
  expect(shown(renderPane(fakeUi, { ...PANE_IN, lang: 'en', placement: 'widget' }, paneActs))).toEqual(['5h 4% · request <0.1%', 'cache 42 min · week 56%'])
  expect(button(renderPane(fakeUi, { ...PANE_IN, lang: 'en' }, paneActs), 'lang-en')?.props.variant).toBe('primary')
})

test('pane: a reset reads in days, hours or minutes', () => {
  expect([untilText(7 * 60_000, 'en'), untilText(26 * 3_600_000, 'en')]).toEqual(['in 7 min', 'in 1 d 2 h'])
  expect([untilText(7 * 60_000), untilText(60 * 60_000), untilText(26 * 3_600_000)]).toEqual(['через 7 мин', 'через 1 ч', 'через 1 дн 2 ч'])
})

test('pane: in a season the snow lies behind the cards, first, in a frame that plays; the widget and the terminal draw none', () => {
  const withSvg = { ...(fakeUi as object), Svg: (props: Record<string, unknown>) => ({ type: 'Svg', props }) } as never
  const images = (tree: unknown) => all(tree).filter(n => n.type === 'Svg' && n.props.alt === '')
  expect(images(renderPane(withSvg, { ...PANE_IN, snow: 'winter' }, paneActs)).length).toBe(1)
  expect(images(renderPane(withSvg, { ...PANE_IN, snow: 'winter' }, paneActs))[0]?.props.isInteractive).toBe(true)
  expect(images(renderPane(withSvg, PANE_IN, paneActs)).length).toBe(0)
  expect(images(renderPane(withSvg, { ...PANE_IN, snow: 'winter', placement: 'widget' }, paneActs)).length).toBe(0)
  expect(all(renderPane(fakeUi, { ...PANE_IN, snow: 'winter' }, paneActs)).some(n => n.props.key === 'season')).toBe(false)
})

test('pane: with the snow every card and the language row are positioned, so they stand over the snow frame and take the presses', () => {
  const withSvg = { ...(fakeUi as object), Svg: (props: Record<string, unknown>) => ({ type: 'Svg', props }) } as never
  type Kid = { props: { key?: string; position?: string } }
  const kidsOf = (tree: unknown): Kid[] => ((tree as { props: { children: unknown } }).props.children as unknown[]).flat(Infinity).filter(Boolean) as Kid[]
  const rest = kidsOf(renderPane(withSvg, { ...PANE_IN, snow: 'winter' }, paneActs)).filter(k => k.props.key !== 'season')
  expect(rest.length).toBeGreaterThan(3)
  for (const k of rest) expect(k.props.position).toBe('relative')
  // no snow, nothing is positioned: the pane draws as before
  for (const k of kidsOf(renderPane(withSvg, PANE_IN, paneActs))) expect(k.props.position).toBeUndefined()
})

test('pane: the snow is clipped inside the body with a margin, so it cannot make the app scroll on its own', () => {
  const withSvg = { ...(fakeUi as object), Svg: (props: Record<string, unknown>) => ({ type: 'Svg', props }) } as never
  const box = all(renderPane(withSvg, { ...PANE_IN, snow: 'winter', columns: 70, rows: 31 }, paneActs)).find(n => n.props.key === 'season')
  expect(box?.props.overflow).toBe('hidden')
  // a margin of two columns and three rows all round, so the box can never stick out of the body
  expect(box?.props.width).toBe(68)
  expect(box?.props.height).toBe(28)
})

test('pane: the snow in the pane has a switch of its own, two buttons that press', () => {
  paneCalls.length = 0
  const tree = renderPane(fakeUi, { ...PANE_IN, paneSnow: true }, paneActs)
  expect(button(tree, 'panesnow-on')?.props.variant).toBe('primary')
  expect(button(tree, 'panesnow-off')?.props.variant).toBe('secondary')
  ;(button(tree, 'panesnow-off')?.props.onPress as () => void)()
  expect(paneCalls).toEqual(['panesnow false'])
  expect(button(renderPane(fakeUi, { ...PANE_IN, paneSnow: false }, paneActs), 'panesnow-off')?.props.variant).toBe('primary')
})
