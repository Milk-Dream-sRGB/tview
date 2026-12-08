// The side pane as a tree: what the next request costs, and the agents of this chat. Pure.

import type { ClientElements } from 'claude-code'

import { aboutShare, aboutUsd, fmtUsd, priceOf, stepCost } from './cost'
import type { Cost } from './cost'
import { fmt } from './layout'

export type PaneAgent = { description: string; type: string; status: string; model?: string; tokens: number; usd?: number }
export type PaneInput = {
  model: string | null
  tokens: number | null
  ttl: '5m' | '1h'
  // Minutes left to the cache, null when the next request has to write it anew
  warmMinutes: number | null
  // Off a subscription there are no limits to take a share of
  hasLimits: boolean
  agents: PaneAgent[]
}

const price = (c: Cost, hasLimits: boolean) =>
  hasLimits ? `${aboutShare(c.five)} от 5 часов · ${aboutShare(c.week)} недели · ${fmtUsd(c.usd)}` : aboutUsd(c.usd)

const MARK: Record<string, string> = { running: '●', completed: '✓', failed: '✕', killed: '✕' }

export function renderPane({ Box, Text }: ClientElements, v: PaneInput) {
  const step = v.tokens === null ? null : stepCost(v.model, v.tokens, v.ttl)
  const name = priceOf(v.model)?.name ?? v.model ?? '—'
  const warm = v.warmMinutes !== null

  return (
    <Box flexDirection="column" rowGap={1}>
      <Box key="step" flexDirection="column">
        <Text bold>Следующий запрос</Text>
        <Text dimColor>{`${name} · ${v.tokens === null ? 'размер чата ещё не известен' : `${fmt(v.tokens)} токенов`}`}</Text>
        <Text>{warm ? `Кеш тёплый, ещё ${v.warmMinutes} мин` : 'Кеш остыл'}</Text>
        {step ? <Text>{price(warm ? step.warm : step.cold, v.hasLimits)}</Text> : null}
        {step && warm ? <Text dimColor>{`Если остынет: ${price(step.cold, v.hasLimits)}`}</Text> : null}
        <Text dimColor>Это только повторная отправка чата: ответ, новый текст и следующие запросы хода сверху.</Text>
      </Box>
      <Box key="agents" flexDirection="column">
        <Text bold>Агенты</Text>
        {v.agents.length === 0 ? <Text dimColor>В этом чате их сейчас нет.</Text> : null}
        {v.agents.map((a, i) => (
          <Box key={`a${i}`} flexDirection="column">
            <Text>{`${MARK[a.status] ?? '○'} ${a.description}`}</Text>
            <Text dimColor>
              {`  ${[a.type, priceOf(a.model)?.name ?? a.model, `${fmt(a.tokens)} токенов`, a.usd === undefined ? undefined : fmtUsd(a.usd)].filter(Boolean).join(' · ')}`}
            </Text>
          </Box>
        ))}
      </Box>
    </Box>
  )
}
