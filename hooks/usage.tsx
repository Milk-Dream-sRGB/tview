// The answer of the app's own /usage as a card (0.65.0): each limit with its percent, a bar and the reset, the rest
// in one quiet line. Pure, and made of the printed text alone, so an old answer in the transcript keeps the figures
// it was given. A text it does not recognise gives null, and the app then draws its own row.

import type { ClientElements, ElementConstructor, SvgProps } from 'claude-code'

import { BAR_H, limitBar } from './bars'
import { PALE_RED } from './shared'
import type { Lang } from './shared'

type UsageLimit = { label: string; percent: number; details: string[] }
export type Usage = { limits: UsageLimit[]; notes: string[] }

// `Current week (all models): 72% used · day 7 of 7 · resets Dec 19, 2pm (Europe/Moscow)`
const LIMIT = /^(.+?): (\d+(?:\.\d+)?)% used(?: · (.*))?$/
// The line that only says a subscription is in use
const INTRO = /^You are currently using your subscription/

export function parseUsage(text: string): Usage | null {
  const limits: UsageLimit[] = []
  const notes: string[] = []
  for (const line of text.split('\n').map(l => l.trim()).filter(Boolean)) {
    const m = LIMIT.exec(line)
    if (m) limits.push({ label: m[1] as string, percent: Number(m[2]), details: m[3] ? m[3].split(' · ') : [] })
    else if (!INTRO.test(line)) notes.push(line)
  }
  return limits.length > 0 ? { limits, notes } : null
}

const MONTHS: Record<string, string> = { Jan: 'янв', Feb: 'фев', Mar: 'мар', Apr: 'апр', May: 'мая', Jun: 'июн', Jul: 'июл', Aug: 'авг', Sep: 'сен', Oct: 'окт', Nov: 'ноя', Dec: 'дек' }
const clock = (h: string, m: string | undefined, half: string) => `${(Number(h) % 12) + (half === 'pm' ? 12 : 0)}:${m ?? '00'}`
const units = (s: string) => s.replace(/(\d+)d/g, '$1 дн').replace(/(\d+)h/g, '$1 ч').replace(/(\d+)m/g, '$1 мин')

// The zone is the reader's own, so it is left out in both languages. A wording that is not known stays as it came.
function detail(text: string, lang: Lang): string {
  const s = text.replace(/ \([A-Za-z_]+(?:\/[A-Za-z_/+-]+)?\)$/, '')
  if (lang === 'en') return s
  const day = /^day (\d+) of (\d+)$/.exec(s)
  if (day) return `день ${day[1]} из ${day[2]}`
  const gone = /^((?:\d+[dhm] ?)+) of ((?:\d+[dhm] ?)+)$/.exec(s)
  if (gone) return `прошло ${units(gone[1] as string)} из ${units(gone[2] as string)}`
  const reset = /^resets (?:([A-Z][a-z]{2}) (\d+), )?(\d+)(?::(\d+))?(am|pm)$/.exec(s)
  if (reset) {
    const [, month, date, h, m, half] = reset
    if (month && !MONTHS[month]) return s
    return `сброс ${month ? `${date} ${MONTHS[month]}, ` : 'в '}${clock(h as string, m, half as string)}`
  }
  return s
}

function label(text: string, lang: Lang): string {
  if (text === 'Current session') return lang === 'ru' ? '5 часов' : '5 hours'
  const week = /^Current week(?: \((.+)\))?$/.exec(text)
  if (!week) return text
  const which = week[1] && week[1] !== 'all models' ? ` · ${week[1]}` : ''
  return `${lang === 'ru' ? 'Неделя' : 'Week'}${which}`
}

const note = (text: string, lang: Lang) => {
  const s = text.replace(/^breakdown · /, '')
  return lang === 'ru' ? s.replace('cache hit:', 'из кеша:') : s
}

type UsageUi = ClientElements & { Svg?: ElementConstructor<SvgProps> }
const BAR_W = 420

export function renderUsage({ Box, Text, Svg }: UsageUi, u: Usage, lang: Lang) {
  return (
    <Box flexDirection="column" borderStyle="round" borderDimColor paddingX={2} paddingY={1} marginY={1} rowGap={1}>
      <Text bold>{lang === 'ru' ? 'Лимиты' : 'Limits'}</Text>
      {u.limits.map((l, i) => (
        <Box key={`u${i}`} flexDirection="column">
          <Box columnGap={2}>
            <Text>{label(l.label, lang)}</Text>
            <Text bold color={l.percent >= 96 ? PALE_RED : undefined}>{`${l.percent}%`}</Text>
          </Box>
          {Svg ? <Svg source={limitBar(l.percent, 0, 0, BAR_W)} alt={`${label(l.label, lang)}: ${l.percent}%`} width={BAR_W} height={BAR_H} /> : null}
          {l.details.length > 0 ? <Text dimColor>{l.details.map(d => detail(d, lang)).join(' · ')}</Text> : null}
        </Box>
      ))}
      {u.notes.map((n, i) => <Text key={`n${i}`} dimColor>{note(n, lang)}</Text>)}
    </Box>
  )
}
