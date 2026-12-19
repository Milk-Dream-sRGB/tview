import { expect, test } from 'claude-code/testing'

import { all, fakeUi, shown } from './tree'
import { parseUsage, renderUsage } from './usage'
import type { Usage } from './usage'

// What the app printed on 2026-12-19, word for word
const TEXT = [
  'You are currently using your subscription to power your Claude Code usage',
  '',
  'Current session: 17% used · 56m of 5h · resets Dec 19, 4:10pm (Europe/Moscow)',
  'Current week (all models): 72% used · day 7 of 7 · resets Dec 19, 2pm (Europe/Moscow)',
  '',
  'breakdown · opus: 100% · cache hit: 96%',
].join('\n')
const Svg = (props: object) => ({ type: 'Svg', props })
const draw = (text: string, lang: 'ru' | 'en') => renderUsage({ ...(fakeUi as object), Svg } as never, parseUsage(text) as Usage, lang)

test('usage: the limits, their resets and the breakdown in Russian', () => {
  expect(shown(draw(TEXT, 'ru'))).toEqual([
    'Лимиты',
    '5 часов', '17%', 'прошло 56 мин из 5 ч · сброс 19 дек, 16:10',
    'Неделя', '72%', 'день 7 из 7 · сброс 19 дек, 14:00',
    'opus: 100% · из кеша: 96%',
  ])
  expect(all(draw(TEXT, 'ru')).filter(n => n.type === 'Svg').length).toBe(2)
})

test('usage: English keeps the app\'s words without the time zone', () => {
  const texts = shown(draw(TEXT, 'en'))
  expect(texts).toContain('56m of 5h · resets Dec 19, 4:10pm')
  expect(texts).toContain('Week')
})

test('usage: midnight, noon, a reset without a date, a week of one model', () => {
  const line = (s: string) => shown(draw(s, 'ru'))
  expect(line('Current session: 3% used · resets 12am (Europe/Moscow)')).toContain('сброс в 0:00')
  expect(line('Current session: 3% used · resets 12:30pm (Europe/Moscow)')).toContain('сброс в 12:30')
  expect(line('Current week (Sonnet only): 5% used')).toContain('Неделя · Sonnet only')
})

test('usage: an unknown wording stays as it is, an unknown text is left to the app', () => {
  expect(shown(draw('Current session: 3% used · something new\nAnother line', 'ru'))).toEqual(['Лимиты', '5 часов', '3%', 'something new', 'Another line'])
  expect(parseUsage('Total cost: $0.42')).toBeNull()
})
