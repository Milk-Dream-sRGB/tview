// The side pane as a tree: the chat and its cache, what the next request costs, the limits, the short answers
// switch and the agents of this chat. Pure: the hooks in register.tsx read the state and pass it in, with what
// each press does. 0.59.0: cards, a price table, buttons, a compact form for the desktop's minimized pane.

import type { ClientElements, ElementConstructor, RenderChildren, SvgProps } from 'claude-code'

import { BAR_H, cacheBar, contextBar, limitBar } from './bars'
import { aboutShare, fmtShare, fmtUsd, priceOf, stepCost } from './cost'
import { fmt } from './layout'
import type { ShortMode } from './shared'
import { PALE_ORANGE } from './shared'

type PaneAgent = { id: string; description: string; type: string; status: string; model?: string; tokens: number; usd?: number }
type PaneInput = {
  model: string | null
  // The context's size, and what the next request sends again (the engine's count where it gave one)
  tokens: number | null
  resend: number | null
  // Why the latest cache miss happened, in the engine's words; null before any miss
  miss: string[] | null
  ttl: '5m' | '1h'
  // Minutes left to the cache, null when the next request has to write it anew
  warmMinutes: number | null
  // The context's share of the window
  ctxPercent: number
  // What the session has cost so far at API prices, as the engine sums it; null where it keeps no ledger
  spent: number | null
  // Percent used of each limit; null off a subscription, where there are none to take a share of
  five: number | null
  week: number | null
  // Milliseconds to each limit's reset, null when not known
  fiveResetMs: number | null
  weekResetMs: number | null
  short: ShortMode
  // Whether "how it is counted" is open
  helpOpen: boolean
  // Where the surface seated the pane, and its width in cells
  placement: string
  columns: number
  agents: PaneAgent[]
}
type PaneActions = { setShort: (m: ShortMode) => void; refresh: () => void; openAgent: (id: string) => void; toggleHelp: () => void }

const MARK: Record<string, string> = { running: '●', pending: '○', waiting: '◐', idle: '○', completed: '✓', failed: '✕', killed: '✕' }
const ACTIVE = new Set(['pending', 'running', 'waiting'])

// The engine's causes of a cache miss (`PromptCacheMissCause`), as the pane says them; an unknown word stands as it is
const MISS: Record<string, string> = {
  system_prompt_changed: 'изменился системный промпт',
  tools_changed: 'изменился набор инструментов',
  model_changed: 'сменилась модель',
  fast_mode_changed: 'переключён быстрый режим',
  cache_scope_or_ttl_changed: 'изменился срок жизни кеша',
  betas_changed: 'изменились настройки запроса',
  effort_changed: 'изменилось усилие (effort)',
  thinking_mode_changed: 'изменился режим размышлений',
  thinking_display_changed: 'изменился показ размышлений',
  auto_mode_changed: 'переключён auto mode',
  overage_changed: 'изменился режим сверх лимита',
  extra_body_changed: 'изменились параметры запроса',
  defer_loading_changed: 'изменился список отложенных инструментов',
  messages_rewritten: 'чат переписан (compact или очистка)',
  ttl_expired_5m: 'кеш истёк (5 минут)',
  ttl_expired_1h: 'кеш истёк (час)',
  likely_server_side: 'похоже, на стороне сервера',
  unknown: 'причина не ясна',
}
export const missText = (causes: string[]) => [...new Set(causes.map(c => MISS[c] ?? c))].join(', ')

// Time to a reset in words: "через 2 ч 10 мин", "через 3 дн 4 ч", "через 7 мин"
export function untilText(ms: number) {
  const m = Math.max(0, Math.ceil(ms / 60_000))
  const d = Math.floor(m / 1440)
  const h = Math.floor((m % 1440) / 60)
  const min = m % 60
  if (d > 0) return `через ${d} дн${h > 0 ? ` ${h} ч` : ''}`
  if (h > 0) return `через ${h} ч${min > 0 ? ` ${min} мин` : ''}`
  return `через ${min} мин`
}

const SHORT: [ShortMode, string][] = [['off', 'Выкл'], ['once', 'Один ответ'], ['always', 'Всегда']]
const SHORT_NOTE: Record<ShortMode, string> = {
  off: 'Ответы обычной длины.',
  once: 'Следующий ответ будет коротким, потом выключится само.',
  always: 'Все ответы во всех чатах короткие, пока не выключите.',
}

const HELP = 'Цена следующего запроса считается только за повторную отправку того, что уже есть в чате. Пока кеш тёплый, чат читается из кеша и стоит мало; если кеш остыл (час без запросов) или сменилась модель, весь чат записывается заново. Ответ модели, новый текст и следующие запросы хода добавятся сверху. Доли лимитов подогнаны под тариф Pro и могут ошибаться раза в полтора; доллары по ценам API, на подписке их не списывают.'

// `Svg` exists on the desktop only; without it the numbers stand alone
type PaneUi = ClientElements & { Svg?: ElementConstructor<SvgProps> }

// A cell is about 7.5 px on the desktop; the bars fill a card's inside, within reason
const barWidth = (columns: number) => Math.max(200, Math.min(640, Math.round(columns * 7.5) - 48))

export function renderPane({ Box, Text, Button, Svg }: PaneUi, v: PaneInput, act: PaneActions) {
  const step = v.resend === null ? null : stepCost(v.model, v.resend, v.ttl)
  const name = priceOf(v.model)?.name ?? v.model ?? '—'
  const warm = v.warmMinutes !== null
  const now = step ? (warm ? step.warm : step.cold) : null
  const w = barWidth(v.columns)
  const bar = (key: string, source: string, alt: string) => (Svg ? <Svg key={key} source={source} alt={alt} width={w} height={BAR_H} /> : null)

  // The minimized pane on the desktop: what reads at a glance, no presses (clicks may not reach it)
  if (v.placement === 'widget') {
    return (
      <Box flexDirection="column">
        <Text bold>{v.five === null ? name : `5 ч ${fmtShare(v.five)}${now ? ` · запрос ${aboutShare(now.five)}` : ''}`}</Text>
        <Text dimColor>{`${warm ? `кеш ${v.warmMinutes} мин` : 'кеш остыл'}${v.week === null ? '' : ` · неделя ${fmtShare(v.week)}`}`}</Text>
      </Box>
    )
  }

  // A card: a rounded frame, its title on the left and something small on the right
  const card = (key: string, title: string, right: RenderChildren, body: RenderChildren) => (
    <Box key={key} flexDirection="column" borderStyle="round" borderDimColor paddingX={1} rowGap={0}>
      <Box key={`${key}h`} justifyContent="space-between">
        <Text bold>{title}</Text>
        {right ?? null}
      </Box>
      {body}
    </Box>
  )

  // The price table: a row per unit, now and if the cache cools
  const COL = 14
  const row = (key: string, label: string, nowText: string, coldText: string, head = false) => (
    <Box key={key}>
      <Box width={16} flexShrink={0}><Text dimColor={head}>{label}</Text></Box>
      <Box width={COL} flexShrink={0}><Text dimColor={head} bold={!head}>{nowText}</Text></Box>
      <Box width={COL} flexShrink={0}><Text dimColor={head} color={head ? undefined : PALE_ORANGE}>{coldText}</Text></Box>
    </Box>
  )

  // One limit: its fill and reset, and what the request adds now and on a cooled cache
  const limit = (key: 'five' | 'week', label: string, used: number, resetMs: number | null) => (
    <Box key={key} flexDirection="column">
      <Box justifyContent="space-between">
        <Text>{`${label} ${fmtShare(used)}`}</Text>
        {resetMs === null ? null : <Text dimColor>{`сброс ${untilText(resetMs)}`}</Text>}
      </Box>
      {bar(`${key}b`, limitBar(used, now?.[key] ?? 0, step?.cold[key] ?? 0, w), `${label}: ${fmtShare(used)}`)}
    </Box>
  )

  const active = v.agents.filter(a => ACTIVE.has(a.status))
  const shown = [...active, ...v.agents.filter(a => !ACTIVE.has(a.status))]
  const most = Math.max(1, ...v.agents.map(a => a.tokens))

  return (
    <Box flexDirection="column" rowGap={1}>
      {card('chat', name, <Text dimColor>{v.tokens === null ? 'размер ещё не известен' : `${fmt(v.tokens)} токенов`}</Text>, [
        v.tokens === null ? null : bar('ctxb', contextBar(v.ctxPercent, v.tokens, w), 'Контекст'),
        <Box key="cacheh" justifyContent="space-between" marginTop={1}>
          <Text>{warm ? `Кеш тёплый, ещё ${v.warmMinutes} мин` : 'Кеш остыл'}</Text>
          <Text dimColor>{v.ttl === '1h' ? 'живёт час' : 'живёт 5 минут'}</Text>
        </Box>,
        bar('cacheb', cacheBar(v.warmMinutes ?? 0, v.ttl, w), 'Кеш'),
        v.miss && v.miss.length > 0 ? <Text key="miss" dimColor>{`Последний промах: ${missText(v.miss)}`}</Text> : null,
        v.spent === null ? null : (
          <Box key="spent" justifyContent="space-between" marginTop={1}>
            <Text dimColor>Весь чат по ценам API</Text>
            <Text>{fmtUsd(v.spent)}</Text>
          </Box>
        ),
      ])}

      {step && now ? card('next', 'Следующий запрос', <Text dimColor>повторная отправка чата</Text>, [
        row('th', '', warm ? 'сейчас' : 'кеш остыл', warm ? 'если остынет' : '', true),
        v.five === null ? null : row('t5', '5 часов', aboutShare(now.five), warm ? aboutShare(step.cold.five) : ''),
        v.week === null ? null : row('tw', 'Неделя', aboutShare(now.week), warm ? aboutShare(step.cold.week) : ''),
        row('tu', 'По ценам API', fmtUsd(now.usd), warm ? fmtUsd(step.cold.usd) : ''),
        <Box key="helpb" marginTop={1}>
          <Button key="help" plain dimColor label={v.helpOpen ? '▾ Как это считается' : '▸ Как это считается'} onPress={act.toggleHelp} />
        </Box>,
        v.helpOpen ? <Text key="helpt" dimColor>{HELP}</Text> : null,
      ]) : null}

      {v.five === null && v.week === null ? null : card('limits', 'Лимиты', <Button key="refresh" plain dimColor label="Обновить" onPress={act.refresh} />, [
        v.five === null ? null : limit('five', '5 часов', v.five, v.fiveResetMs),
        v.week === null ? null : limit('week', 'Неделя', v.week, v.weekResetMs),
      ])}

      {card('short', 'Короткие ответы', null, [
        <Box key="shortb" columnGap={1} marginTop={1}>
          {SHORT.map(([mode, label]) => (
            <Button key={`short-${mode}`} variant={v.short === mode ? 'primary' : 'secondary'} label={label} onPress={() => act.setShort(mode)} />
          ))}
        </Box>,
        <Text key="shortn" dimColor>{SHORT_NOTE[v.short]}</Text>,
      ])}

      {card('agents', active.length > 0 ? `Агенты · ${active.length}` : 'Агенты', shown.length > 0 ? <Text dimColor>нажмите, чтобы открыть</Text> : null, [
        shown.length === 0 ? <Text key="none" dimColor>В этом чате их сейчас нет.</Text> : null,
        ...shown.map(a => (
          <Button key={`agent-${a.id}`} plain label={a.description} onPress={() => act.openAgent(a.id)}>
            <Box flexDirection="column" marginTop={1}>
              <Text>{`${MARK[a.status] ?? '○'} ${a.description}`}</Text>
              <Text dimColor>{[a.type, priceOf(a.model)?.name ?? a.model, `${fmt(a.tokens)} токенов`, a.usd === undefined ? undefined : fmtUsd(a.usd)].filter(Boolean).join(' · ')}</Text>
              {bar(`agb-${a.id}`, contextBar((a.tokens / most) * 100, 0, w), 'Токены агента')}
            </Box>
          </Button>
        )),
      ])}
    </Box>
  )
}
