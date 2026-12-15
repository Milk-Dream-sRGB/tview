// The side pane as a tree: the chat and its cache, what the next request costs, the limits, the short answers
// switch and the agents of this chat. Pure: the hooks in register.tsx read the state and pass it in, with what
// each press does. 0.59.0: cards, a price table, buttons, a compact form for the desktop's minimized pane.
// 0.60.0: Russian and English, switched by two buttons at the top (all words in PANE_WORDS).

import type { ClientElements, ElementConstructor, RenderChildren, SvgProps } from 'claude-code'

import { BAR_H, cacheBar, contextBar, limitBar } from './bars'
import { aboutShare, fmtShare, fmtUsd, priceOf, stepCost } from './cost'
import { fmt } from './layout'
import type { Lang, ShortMode } from './shared'
import { SEASON_MODES, seasonField } from './season'
import type { Season, SeasonMode } from './season'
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
  // The pane's language
  lang: Lang
  // The season drawn behind the pane (null: none) and the rows of its body, for the size of that drawing
  snow: Season | null
  // Whether the snow behind this pane is wanted: a switch of its own, because a frame in a scrolling pane may
  // make the app scroll on its own (the user, 0.63.2)
  paneSnow: boolean
  rows: number
  // The season setting (auto, off or a named season)
  season: SeasonMode
  // Where the surface seated the pane, and its width in cells
  placement: string
  columns: number
  agents: PaneAgent[]
}
type PaneActions = { setShort: (m: ShortMode) => void; refresh: () => void; openAgent: (id: string) => void; toggleHelp: () => void; setLang: (l: Lang) => void; setSeason: (m: SeasonMode) => void; setPaneSnow: (on: boolean) => void }

const MARK: Record<string, string> = { running: '●', pending: '○', waiting: '◐', idle: '○', completed: '✓', failed: '✕', killed: '✕' }
const ACTIVE = new Set(['pending', 'running', 'waiting'])

// Every word of the pane, one object per language. The type keeps the two in step.
type Words = {
  sizeUnknown: string
  tokens: (n: string) => string
  warm: (min: number) => string
  cold: string
  lives: Record<'5m' | '1h', string>
  lastMiss: (causes: string) => string
  chatCost: string
  next: string
  resend: string
  now: string
  coldNow: string
  ifCools: string
  five: string
  week: string
  usd: string
  how: string
  help: string
  limits: string
  refresh: string
  reset: (when: string) => string
  until: (d: number, h: number, m: number) => string
  short: string
  shortLabels: Record<ShortMode, string>
  shortNote: Record<ShortMode, string>
  seasons: string
  seasonLabels: Record<SeasonMode, string>
  seasonNote: string
  paneSnow: string
  onOff: [string, string]
  agents: string
  openHint: string
  none: string
  ctxAlt: string
  cacheAlt: string
  agentAlt: string
  widgetFive: (used: string, request: string | null) => string
  widgetRest: (cache: number | null, week: string | null) => string
  miss: Record<string, string>
}

const RU: Words = {
  sizeUnknown: 'размер ещё не известен',
  tokens: n => `${n} токенов`,
  warm: min => `Кеш тёплый, ещё ${min} мин`,
  cold: 'Кеш остыл',
  lives: { '1h': 'живёт час', '5m': 'живёт 5 минут' },
  lastMiss: c => `Последний промах: ${c}`,
  chatCost: 'Весь чат по ценам API',
  next: 'Следующий запрос',
  resend: 'повторная отправка чата',
  now: 'сейчас',
  coldNow: 'кеш остыл',
  ifCools: 'если остынет',
  five: '5 часов',
  week: 'Неделя',
  usd: 'По ценам API',
  how: 'Как это считается',
  help: 'Цена следующего запроса считается только за повторную отправку того, что уже есть в чате. Пока кеш тёплый, чат читается из кеша и стоит мало; если кеш остыл (час без запросов) или сменилась модель, весь чат записывается заново. Ответ модели, новый текст и следующие запросы хода добавятся сверху. Доли лимитов подогнаны под тариф Pro и могут ошибаться раза в полтора; доллары по ценам API, на подписке их не списывают.',
  limits: 'Лимиты',
  refresh: 'Обновить',
  reset: when => `сброс ${when}`,
  until: (d, h, m) => (d > 0 ? `через ${d} дн${h > 0 ? ` ${h} ч` : ''}` : h > 0 ? `через ${h} ч${m > 0 ? ` ${m} мин` : ''}` : `через ${m} мин`),
  short: 'Короткие ответы',
  seasons: 'Времена года',
  seasonLabels: { auto: 'По календарю', off: 'Выкл', winter: 'Зима', spring: 'Весна', summer: 'Лето', autumn: 'Осень' },
  seasonNote: 'Едва заметный рисунок под строкой: зимой снег (декабрь, январь, февраль), весной, летом и осенью по маленькому знаку. «По календарю» берёт сезон из даты; остальные кнопки показывают сезон заранее.',
  paneSnow: 'Снег в этой панели',
  onOff: ['Вкл', 'Выкл'],
  shortLabels: { off: 'Выкл', once: 'Один ответ', always: 'Всегда' },
  shortNote: {
    off: 'Ответы обычной длины.',
    once: 'Следующий ответ будет коротким, потом выключится само.',
    always: 'Все ответы во всех чатах короткие, пока не выключите.',
  },
  agents: 'Агенты',
  openHint: 'нажмите, чтобы открыть',
  none: 'В этом чате их сейчас нет.',
  ctxAlt: 'Контекст',
  cacheAlt: 'Кеш',
  agentAlt: 'Токены агента',
  widgetFive: (used, request) => `5 ч ${used}${request ? ` · запрос ${request}` : ''}`,
  widgetRest: (cache, week) => `${cache === null ? 'кеш остыл' : `кеш ${cache} мин`}${week === null ? '' : ` · неделя ${week}`}`,
  miss: {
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
  },
}

const EN: Words = {
  sizeUnknown: 'size not known yet',
  tokens: n => `${n} tokens`,
  warm: min => `Cache warm, ${min} min left`,
  cold: 'Cache cold',
  lives: { '1h': 'lives an hour', '5m': 'lives 5 minutes' },
  lastMiss: c => `Last miss: ${c}`,
  chatCost: 'The whole chat at API prices',
  next: 'Next request',
  resend: 'sending the chat again',
  now: 'now',
  coldNow: 'cache cold',
  ifCools: 'if it cools',
  five: '5 hours',
  week: 'Week',
  usd: 'At API prices',
  how: 'How it is counted',
  help: 'The price of the next request covers only sending again what the chat already holds. While the cache is warm the chat is read from it and costs little; once it has cooled (an hour without requests) or the model has changed, the whole chat is written again. The answer, new text and the turn\'s further requests come on top. The shares of the limits are fitted on a Pro plan and may be off by about one and a half times; dollars are at API prices, a subscription is not charged them.',
  limits: 'Limits',
  refresh: 'Refresh',
  reset: when => `resets ${when}`,
  until: (d, h, m) => (d > 0 ? `in ${d} d${h > 0 ? ` ${h} h` : ''}` : h > 0 ? `in ${h} h${m > 0 ? ` ${m} min` : ''}` : `in ${m} min`),
  short: 'Short answers',
  seasons: 'Seasons',
  seasonLabels: { auto: 'By calendar', off: 'Off', winter: 'Winter', spring: 'Spring', summer: 'Summer', autumn: 'Autumn' },
  seasonNote: 'A barely visible drawing under the row: snow in winter (December to February, in the band and behind this pane), one small sign in spring, summer and autumn. "By calendar" takes the season from the date; the other buttons preview a season.',
  paneSnow: 'Snow in this pane',
  onOff: ['On', 'Off'],
  shortLabels: { off: 'Off', once: 'One answer', always: 'Always' },
  shortNote: {
    off: 'Answers of the usual length.',
    once: 'The next answer will be short, then it turns itself off.',
    always: 'Every answer in every chat is short until you turn it off.',
  },
  agents: 'Agents',
  openHint: 'press one to open it',
  none: 'None in this chat right now.',
  ctxAlt: 'Context',
  cacheAlt: 'Cache',
  agentAlt: 'Agent tokens',
  widgetFive: (used, request) => `5h ${used}${request ? ` · request ${request}` : ''}`,
  widgetRest: (cache, week) => `${cache === null ? 'cache cold' : `cache ${cache} min`}${week === null ? '' : ` · week ${week}`}`,
  miss: {
    system_prompt_changed: 'the system prompt changed',
    tools_changed: 'the set of tools changed',
    model_changed: 'the model changed',
    fast_mode_changed: 'fast mode was switched',
    cache_scope_or_ttl_changed: 'the cache lifetime changed',
    betas_changed: 'request settings changed',
    effort_changed: 'the effort changed',
    thinking_mode_changed: 'the thinking mode changed',
    thinking_display_changed: 'the thinking display changed',
    auto_mode_changed: 'auto mode was switched',
    overage_changed: 'the over-limit mode changed',
    extra_body_changed: 'request parameters changed',
    defer_loading_changed: 'the deferred tools changed',
    messages_rewritten: 'the chat was rewritten (compact or a clear)',
    ttl_expired_5m: 'the cache expired (5 minutes)',
    ttl_expired_1h: 'the cache expired (an hour)',
    likely_server_side: 'likely on the server side',
    unknown: 'cause not clear',
  },
}

const PANE_WORDS: Record<Lang, Words> = { ru: RU, en: EN }

// The engine's causes of a cache miss (`PromptCacheMissCause`), in words; an unknown word stands as it is
export const missText = (causes: string[], lang: Lang = 'ru') => [...new Set(causes.map(c => PANE_WORDS[lang].miss[c] ?? c))].join(', ')

// Time to a reset in words: "через 2 ч 10 мин", "in 3 d 4 h", "через 7 мин"
export function untilText(ms: number, lang: Lang = 'ru') {
  const m = Math.max(0, Math.ceil(ms / 60_000))
  return PANE_WORDS[lang].until(Math.floor(m / 1440), Math.floor((m % 1440) / 60), m % 60)
}

const SHORT_ORDER: ShortMode[] = ['off', 'once', 'always']
const LANGS: Lang[] = ['ru', 'en']

// `Svg` exists on the desktop only; without it the numbers stand alone
type PaneUi = ClientElements & { Svg?: ElementConstructor<SvgProps> }

// A cell is about 7.5 px on the desktop; the bars fill a card's inside, within reason
const barWidth = (columns: number) => Math.max(200, Math.min(640, Math.round(columns * 7.5) - 48))

export function renderPane({ Box, Text, Button, Svg }: PaneUi, v: PaneInput, act: PaneActions) {
  const t = PANE_WORDS[v.lang]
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
        <Text bold>{v.five === null ? name : t.widgetFive(fmtShare(v.five), now ? aboutShare(now.five) : null)}</Text>
        <Text dimColor>{t.widgetRest(v.warmMinutes, v.week === null ? null : fmtShare(v.week))}</Text>
      </Box>
    )
  }

  // A card: a rounded frame, its title on the left and something small on the right
  const card = (key: string, title: string, right: RenderChildren, body: RenderChildren) => (
    <Box key={key} position={above} flexDirection="column" borderStyle="round" borderDimColor paddingX={1} rowGap={0}>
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
        {resetMs === null ? null : <Text dimColor>{t.reset(untilText(resetMs, v.lang))}</Text>}
      </Box>
      {bar(`${key}b`, limitBar(used, now?.[key] ?? 0, step?.cold[key] ?? 0, w), `${label}: ${fmtShare(used)}`)}
    </Box>
  )
  // With the snow behind the pane, every other child of the root is positioned too: the snow is an absolute
  // frame, a positioned thing paints over the ones that are not, and so it covered the cards and took the
  // presses and the wheel (0.63.0: the language and season buttons and the scrolling stopped). Positioned,
  // they paint in order, after it, and stand over it.
  const above = Svg && v.snow ? ('relative' as const) : undefined

  // The season's drawing behind the cards (0.62.0), first among the siblings so everything paints over it; a
  // frame that plays the fall (`isInteractive`), as in the band. Sized by the pane's columns and rows (a cell is
  // about 8 px wide and 20 px tall); a longer body than that shows no more of it.
  const snowLayer = (season: Season) => {
    if (!Svg) return null
    // A margin all round (2 columns, 3 rows): the box lies exactly on the body's size in the engine's cells, and
    // where a row is a pixel or two off, or the body has a little padding, its edge stuck out and the app grew a
    // scrollbar of its own over a body that needed none, which fought the engine's scroll (the user: it jumped
    // when everything fitted, and scrolled well when the pane was made small, 0.63.2)
    const cols = Math.max(1, v.columns - 2)
    const rows = Math.max(1, v.rows - 3)
    const f = seasonField(season, cols * 8, Math.max(100, Math.min(1400, rows * 20)))
    return (
      <Box key="season" position="absolute" top={0} left={0} width={cols} height={rows} overflow="hidden">
        <Svg source={f.svg} alt="" width={f.width} height={f.height} isInteractive />
      </Box>
    )
  }

  const active = v.agents.filter(a => ACTIVE.has(a.status))
  const shown = [...active, ...v.agents.filter(a => !ACTIVE.has(a.status))]
  const most = Math.max(1, ...v.agents.map(a => a.tokens))

  return (
    <Box flexDirection="column" rowGap={1}>
      {Svg && v.snow ? snowLayer(v.snow) : null}
      <Box key="lang" position={above} justifyContent="flex-end" columnGap={1}>
        {LANGS.map(l => (
          <Button key={`lang-${l}`} variant={v.lang === l ? 'primary' : 'secondary'} label={l.toUpperCase()} onPress={() => act.setLang(l)} />
        ))}
      </Box>

      {card('chat', name, <Text dimColor>{v.tokens === null ? t.sizeUnknown : t.tokens(fmt(v.tokens))}</Text>, [
        v.tokens === null ? null : bar('ctxb', contextBar(v.ctxPercent, v.tokens, w), t.ctxAlt),
        <Box key="cacheh" justifyContent="space-between" marginTop={1}>
          <Text>{v.warmMinutes !== null ? t.warm(v.warmMinutes) : t.cold}</Text>
          <Text dimColor>{t.lives[v.ttl]}</Text>
        </Box>,
        bar('cacheb', cacheBar(v.warmMinutes ?? 0, v.ttl, w), t.cacheAlt),
        v.miss && v.miss.length > 0 ? <Text key="miss" dimColor>{t.lastMiss(missText(v.miss, v.lang))}</Text> : null,
        v.spent === null ? null : (
          <Box key="spent" justifyContent="space-between" marginTop={1}>
            <Text dimColor>{t.chatCost}</Text>
            <Text>{fmtUsd(v.spent)}</Text>
          </Box>
        ),
      ])}

      {step && now ? card('next', t.next, <Text dimColor>{t.resend}</Text>, [
        row('th', '', warm ? t.now : t.coldNow, warm ? t.ifCools : '', true),
        v.five === null ? null : row('t5', t.five, aboutShare(now.five), warm ? aboutShare(step.cold.five) : ''),
        v.week === null ? null : row('tw', t.week, aboutShare(now.week), warm ? aboutShare(step.cold.week) : ''),
        row('tu', t.usd, fmtUsd(now.usd), warm ? fmtUsd(step.cold.usd) : ''),
        <Box key="helpb" marginTop={1}>
          <Button key="help" plain dimColor label={`${v.helpOpen ? '▾' : '▸'} ${t.how}`} onPress={act.toggleHelp} />
        </Box>,
        v.helpOpen ? <Text key="helpt" dimColor>{t.help}</Text> : null,
      ]) : null}

      {v.five === null && v.week === null ? null : card('limits', t.limits, <Button key="refresh" plain dimColor label={t.refresh} onPress={act.refresh} />, [
        v.five === null ? null : limit('five', t.five, v.five, v.fiveResetMs),
        v.week === null ? null : limit('week', t.week, v.week, v.weekResetMs),
      ])}

      {card('short', t.short, null, [
        <Box key="shortb" columnGap={1} marginTop={1}>
          {SHORT_ORDER.map(mode => (
            <Button key={`short-${mode}`} variant={v.short === mode ? 'primary' : 'secondary'} label={t.shortLabels[mode]} onPress={() => act.setShort(mode)} />
          ))}
        </Box>,
        <Text key="shortn" dimColor>{t.shortNote[v.short]}</Text>,
      ])}

      {card('seasons', t.seasons, null, [
        <Box key="seasonb" columnGap={1} marginTop={1} flexWrap="wrap">
          {SEASON_MODES.map(mode => (
            <Button key={`season-${mode}`} variant={v.season === mode ? 'primary' : 'secondary'} label={t.seasonLabels[mode]} onPress={() => act.setSeason(mode)} />
          ))}
        </Box>,
        <Box key="panesnow" columnGap={1}>
          <Text>{t.paneSnow}</Text>
          <Button key="panesnow-on" variant={v.paneSnow ? 'primary' : 'secondary'} label={t.onOff[0]} onPress={() => act.setPaneSnow(true)} />
          <Button key="panesnow-off" variant={v.paneSnow ? 'secondary' : 'primary'} label={t.onOff[1]} onPress={() => act.setPaneSnow(false)} />
        </Box>,
        <Text key="seasonn" dimColor>{t.seasonNote}</Text>,
      ])}

      {card('agents', active.length > 0 ? `${t.agents} · ${active.length}` : t.agents, shown.length > 0 ? <Text dimColor>{t.openHint}</Text> : null, [
        shown.length === 0 ? <Text key="none" dimColor>{t.none}</Text> : null,
        ...shown.map(a => (
          <Button key={`agent-${a.id}`} plain label={a.description} onPress={() => act.openAgent(a.id)}>
            <Box flexDirection="column" marginTop={1}>
              <Text>{`${MARK[a.status] ?? '○'} ${a.description}`}</Text>
              <Text dimColor>{[a.type, priceOf(a.model)?.name ?? a.model, t.tokens(fmt(a.tokens)), a.usd === undefined ? undefined : fmtUsd(a.usd)].filter(Boolean).join(' · ')}</Text>
              {bar(`agb-${a.id}`, contextBar((a.tokens / most) * 100, 0, w), t.agentAlt)}
            </Box>
          </Button>
        )),
      ])}
    </Box>
  )
}
