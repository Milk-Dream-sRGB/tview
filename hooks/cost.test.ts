import { test, expect } from 'claude-code/testing'

import { cacheMsLeft, fmtShare, isWarm, priceOf, stepCost } from './cost'
import { cacheBar, limitBar } from './bars'
import { renderPane } from './pane'
import { fakeUi, shown } from './tree'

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
  expect(cacheMsLeft({ ttl: '1h' }, 0, 1_000)).toBe(0)
  expect(cacheMsLeft(null, 1_000, 61_000)).toBe(3_540_000)
  expect(cacheMsLeft(null, undefined, 1_000)).toBeNull()
  expect(isWarm(60_000, 'claude-opus-5-5', 'claude-sonnet-5-5')).toBe(false)
  expect(isWarm(60_000, 'claude-opus-5-5[1m]', 'claude-opus-5-5')).toBe(true)
})

test('bars: used, then what the request adds; the cache goes out segment by segment', () => {
  expect(limitBar(4, 0, 5)).toContain('width="27.0"')
  expect(cacheBar(60, '1h').match(/opacity="0.9"/g)?.length).toBe(6)
  expect(cacheBar(0, '1h')).not.toContain('opacity="0.9"')
})

test('pane: the price of the next request and the agents', () => {
  const texts = shown(renderPane(fakeUi, {
    model: 'claude-sonnet-5-5', tokens: 300_000, ttl: '1h', warmMinutes: 42, ctxPercent: 30, five: 4, week: 56,
    agents: [{ description: 'Поиск', type: 'Explore', status: 'running', model: 'claude-haiku-5-5', tokens: 42_000, usd: 0.012 }],
  })).join('\n')
  for (const want of ['Кеш тёплый, ещё 42 мин', '5 часов 4%', 'остывший ≈5%', 'Неделя 56%', '● Поиск', 'Explore · Haiku 5.5 · 42k токенов · $0.01']) expect(texts).toContain(want)
})
