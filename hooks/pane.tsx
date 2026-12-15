// The side pane as a tree: what the next request costs, and the agents of this chat. Pure.

import type { ClientElements, ElementConstructor, SvgProps } from 'claude-code'

import { BAR_H, BAR_W, cacheBar, contextBar, limitBar } from './bars'
import { aboutShare, aboutUsd, fmtShare, fmtUsd, priceOf, stepCost } from './cost'
import { fmt } from './layout'
import { PALE_ORANGE } from './shared'

type PaneAgent = { description: string; type: string; status: string; model?: string; tokens: number; usd?: number }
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
  agents: PaneAgent[]
}

const MARK: Record<string, string> = { running: '●', completed: '✓', failed: '✕', killed: '✕' }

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

// `Svg` exists on the desktop only; without it the numbers stand alone
type PaneUi = ClientElements & { Svg?: ElementConstructor<SvgProps> }

export function renderPane({ Box, Text, Svg }: PaneUi, v: PaneInput) {
  const step = v.resend === null ? null : stepCost(v.model, v.resend, v.ttl)
  const name = priceOf(v.model)?.name ?? v.model ?? '—'
  const warm = v.warmMinutes !== null
  const now = step ? (warm ? step.warm : step.cold) : null

  const bar = (source: string, alt: string) => (Svg ? <Svg source={source} alt={alt} width={BAR_W} height={BAR_H} /> : null)
  // One limit: how full it is, and what the request adds now and would add on a cooled cache
  const limit = (key: 'five' | 'week', label: string, used: number) => (
    <Box key={key} flexDirection="column">
      <Box columnGap={1}>
        <Text>{`${label} ${fmtShare(used)}`}</Text>
        {now ? <Text dimColor>{`запрос ${aboutShare(now[key])}`}</Text> : null}
        {step && warm ? <Text color={PALE_ORANGE}>{`остывший ${aboutShare(step.cold[key])}`}</Text> : null}
      </Box>
      {bar(limitBar(used, now?.[key] ?? 0, step?.cold[key] ?? 0), `${label}: ${fmtShare(used)}`)}
    </Box>
  )
  const most = Math.max(1, ...v.agents.map(a => a.tokens))

  return (
    <Box flexDirection="column" rowGap={1}>
      <Box key="chat" flexDirection="column">
        <Text bold>{`${name} · ${v.tokens === null ? 'размер чата ещё не известен' : `${fmt(v.tokens)} токенов`}`}</Text>
        {v.tokens === null ? null : bar(contextBar(v.ctxPercent, v.tokens), 'Контекст')}
      </Box>
      <Box key="cache" flexDirection="column">
        <Text>{warm ? `Кеш тёплый, ещё ${v.warmMinutes} мин` : 'Кеш остыл'}</Text>
        {bar(cacheBar(v.warmMinutes ?? 0, v.ttl), 'Кеш')}
        {v.miss && v.miss.length > 0 ? <Text dimColor>{`Последний промах: ${missText(v.miss)}`}</Text> : null}
      </Box>
      {v.five === null ? null : limit('five', '5 часов', v.five)}
      {v.week === null ? null : limit('week', 'Неделя', v.week)}
      {step && now ? (
        <Text key="usd" dimColor>
          {warm ? `По ценам API: ${fmtUsd(now.usd)}, остывший ${fmtUsd(step.cold.usd)}` : `По ценам API: ${aboutUsd(now.usd)}`}
        </Text>
      ) : null}
      {v.spent === null ? null : <Text key="spent" dimColor>{`Весь чат по ценам API: ${fmtUsd(v.spent)}`}</Text>}
      <Text key="note" dimColor>Это только повторная отправка чата: ответ, новый текст и следующие запросы хода сверху.</Text>
      <Box key="agents" flexDirection="column">
        <Text bold>Агенты</Text>
        {v.agents.length === 0 ? <Text dimColor>В этом чате их сейчас нет.</Text> : null}
        {v.agents.map((a, i) => (
          <Box key={`a${i}`} flexDirection="column">
            <Text>{`${MARK[a.status] ?? '○'} ${a.description}`}</Text>
            <Text dimColor>
              {`  ${[a.type, priceOf(a.model)?.name ?? a.model, `${fmt(a.tokens)} токенов`, a.usd === undefined ? undefined : fmtUsd(a.usd)].filter(Boolean).join(' · ')}`}
            </Text>
            {bar(contextBar((a.tokens / most) * 100, 0), 'Токены агента')}
          </Box>
        ))}
      </Box>
    </Box>
  )
}
