// What the next request costs before anything new is said: the chat's context sent once more. Pure.
// An estimate: the answer, the new text and every further request of the turn come on top.

import { CACHE_TTL_MS } from './shared'

// What the engine says of the prompt cache (`promptCache`): when it ends, how long it lives, how many tokens a cold
// request writes anew (`recache`, the engine's `recacheTokens`) and why the latest miss happened (`miss`)
export type CacheState = { expiresAt?: number; ttl: '5m' | '1h'; recache?: number; miss?: string[] }

// US dollars per million tokens of input and of cache reads, by model id (API list prices, December 2026)
type Price = { name: string; input: number; read: number }
const PRICES: Record<string, Price> = {
  'claude-fable-5-2': { name: 'Fable 5.2', input: 8, read: 0.2 },
  'claude-fable-5-1': { name: 'Fable 5.1', input: 10, read: 0.25 },
  'claude-fable-5': { name: 'Fable 5', input: 10, read: 1 },
  'claude-opus-5-6': { name: 'Opus 5.6', input: 4, read: 0.2 },
  'claude-opus-5-5': { name: 'Opus 5.5', input: 4, read: 0.2 },
  'claude-opus-5': { name: 'Opus 5', input: 5, read: 0.5 },
  'claude-opus-4': { name: 'Opus 4', input: 5, read: 0.5 },
  'claude-sonnet-5-6': { name: 'Sonnet 5.6', input: 2, read: 0.1 },
  'claude-sonnet-5-5': { name: 'Sonnet 5.5', input: 2, read: 0.1 },
  'claude-sonnet-5': { name: 'Sonnet 5', input: 2, read: 0.2 },
  'claude-sonnet-4': { name: 'Sonnet 4', input: 3, read: 0.3 },
  'claude-haiku-5-5': { name: 'Haiku 5.5', input: 0.1, read: 0.01 },
  'claude-haiku-4': { name: 'Haiku 4', input: 1, read: 0.1 },
}
// Haiku 5.5 is dearer for a prompt over 100k tokens
const HAIKU_LONG = { name: 'Haiku 5.5', input: 0.5, read: 0.05 }

// The longest known id the model starts with, so a suffix (`[1m]`, a date) does not lose it
export function priceOf(model: string | null | undefined, tokens = 0): Price | null {
  const key = Object.keys(PRICES).filter(k => model?.startsWith(k)).sort((a, b) => b.length - a.length)[0]
  if (key === undefined) return null
  return key === 'claude-haiku-5-5' && tokens > 100_000 ? HAIKU_LONG : (PRICES[key] ?? null)
}

// Anthropic does not publish how the plan's limits count tokens. These were fitted on a Pro plan (95 five-hour
// windows of local transcripts against the percent the app showed): a percent of the 5-hour window is worth
// about $0.23 of API spend with cache reads counted at 0.3 of their price, a percent of the week about 7 times
// that. Good to about one and a half times either way; another plan has other sizes.
const USD_PER_FIVE_PERCENT = 0.23
const WEEK_TO_FIVE = 7
const READ_WEIGHT = 0.3

// `five` and `week` in percent of the limit, `usd` at API prices
type Cost = { usd: number; five: number; week: number }

const cost = (usd: number, weighted: number): Cost => ({ usd, five: weighted / USD_PER_FIVE_PERCENT, week: weighted / USD_PER_FIVE_PERCENT / WEEK_TO_FIVE })

// The tokens the next request sends again: the engine's own count where it gave one, else the context's size.
// The engine drops its count from a compaction to the next response, and so does the band (`session.compact`).
export const resendTokens = (cache: CacheState | null | undefined, ctxTokens: number | undefined) =>
  cache?.recache !== undefined && cache.recache > 0 ? cache.recache : ctxTokens

// Both prices of the next request: read from a warm cache, or written anew into a cold one
export function stepCost(model: string | null | undefined, tokens: number, ttl: '5m' | '1h' = '1h'): { warm: Cost; cold: Cost } | null {
  const p = priceOf(model, tokens)
  if (!p) return null
  const read = (tokens * p.read) / 1e6
  const write = (tokens * p.input * (ttl === '1h' ? 2 : 1.25)) / 1e6
  return { warm: cost(read, read * READ_WEIGHT), cold: cost(write, write) }
}

// Time left to the cache: when the engine says it ends, else an hour from the last turn. A record with no end
// is no word on it: after an app restart the engine has made no request yet and gives none, and reading
// that as cold showed a warm cache as cooled (0.57.0). Null when there is neither.
export function cacheMsLeft(cache: CacheState | null | undefined, lastTurnAt: number | undefined, now: number): number | null {
  if (cache?.expiresAt !== undefined) return cache.expiresAt - now
  return lastTurnAt === undefined ? null : CACHE_TTL_MS - (now - lastTurnAt)
}

// A cache belongs to the model that wrote it: after a switch the next request writes it anew
export const isWarm = (msLeft: number | null, model: string | null | undefined, lastModel: string | undefined) =>
  msLeft !== null && msLeft > 0 && (!lastModel || !model || priceOf(model)?.name === priceOf(lastModel)?.name)

// A share of a limit: whole from 1, a tenth below, 0 for less than a twentieth
export const fmtShare = (p: number) => `${p >= 1 ? Math.round(p) : Math.round(p * 10) / 10}%`
export const fmtUsd = (usd: number) => (usd > 0 && usd < 0.01 ? '<$0.01' : `$${usd.toFixed(2)}`)
// An estimate as it is shown: `≈5%`; too small for a tenth reads `<0.1%`, since `≈0%` looked broken
export const aboutShare = (p: number) => (p < 0.05 ? '<0.1%' : `≈${fmtShare(p)}`)
export const aboutUsd = (usd: number) => (usd > 0 && usd < 0.01 ? fmtUsd(usd) : `≈${fmtUsd(usd)}`)
