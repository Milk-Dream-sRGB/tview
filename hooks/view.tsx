import type { ClientElements, ElementConstructor, SvgProps } from 'claude-code'

import type { Limit, Tokens } from '../types'
import { aboutShare, aboutUsd, cacheMsLeft, isWarm, resendTokens, stepCost } from './cost'
import type { CacheState } from './cost'
import { CACHE_TTL_MS, DOT_GREEN, PALE_ORANGE, PALE_RED, PALE_YELLOW, renewBadge } from './shared'
import type { ShortMode } from './shared'
import { agentsIcon, writeIcon, cacheIcon, chatIcon, ctxIcon, fiveIcon, inputIcon, outputIcon, readIcon, resetIcon, shortIcon, stepsIcon, turnsIcon, weekIcon } from './icons'
import { PANEL_ROWS, groundFill, seasonLayers } from './season'
import type { Season } from './season'
import { MASCOT_MIN_CELLS, MASCOT_ROWS, mascotSize, mascotSvg } from './mascot'
import { NB, GAP, SEP_W, isSep, cacheLeft as cacheText, fitRow, fmt, chatCounts, pie, resetLeft, slot } from './layout'

// The band above the prompt as a tree: pure, it takes plain data and the three things a press does.
// Nothing here touches the engine; the hooks in register.tsx read the state and pass it in.

export type BandInput = {
  bodyColumns: number
  now: number
  five: Limit | null
  week: Limit | null
  ctx: { percent: number; tokens?: number } | null
  tokens: Tokens | null
  short: ShortMode
  images: number | null
  turns: number | null
  agents: number
  // Days to the subscription renewal, null while the day is not set
  renewDays: number | null
  others: { at: number; link: string }[]
  // The current model and what the engine says of the prompt cache, for the price of the next request
  model?: string | null
  cache?: CacheState | null
  // The seasonal drawing under the row (0.61.0); null or absent: none
  season?: Season | null
  // The band is drawn on the home page of a new chat (0.64.5), where a Button keeps its label and loses its picture
  isDraft?: boolean
}
// `Svg` exists on the desktop only; without it the glyph in `text` is drawn
type BandUi = ClientElements & { Svg?: ElementConstructor<SvgProps> }
type BandActions = { toggleShort: () => void; open: (link: string) => void; refresh: () => void; openPane: () => void; usage: () => void }

// 5-hour limit: green up to 5% (a fresh window), the usual colour from 6 to 95, red from 96
const alert = (p: number) => (Math.round(p) >= 96 ? PALE_RED : Math.round(p) <= 5 ? DOT_GREEN : undefined)

// The context icon turns pale orange from 200k tokens and red from 400k
const CTX_ORANGE = 200_000
const CTX_RED = 400_000
const ctxColor = (tokens: number | undefined) => (tokens === undefined ? undefined : tokens >= CTX_RED ? PALE_RED : tokens >= CTX_ORANGE ? PALE_ORANGE : undefined)

// Same borders as the cache timer's: green above 15 minutes, yellow from 5 to 15, red under 5
const dotColor = (leftMs: number) => (leftMs < 5 * 60_000 ? PALE_RED : leftMs < 15 * 60_000 ? PALE_YELLOW : DOT_GREEN)

// The token numbers take a fixed width (up to 4 cells: 999, 12k, 999k, 1.2M), so a digit more or less does not
// change the width of the right group and does not tip the fit: otherwise these icons, the first to be dropped
// on a tight band, came and went with every turn
const TOKEN_W = 4

// New input (tokens outside the cache) is normally 1-3 per request, up to a few dozen a turn; it shows only from
// this many in a turn (the user's choice: 50 is already odd behaviour). Raise it if it turns up too often.
const FRESH_SHOWN_FROM = 50

// `≈` is drawn wider than a cell on the desktop: without spare cells the figure was cut to `≈...` (0.55.0)
const NEXT_SPARE = 2

// The home page of a new chat (app 19.39161): the app strips every picture inside a Button and draws the label in its
// place, so the pressable icons came out as the old glyphs. There the icon is drawn beside the Button instead, and the
// Button lies over it with a label that shows nothing (U+2800: a plain or non-breaking space would be trimmed).
export const DRAFT_BAND = 'above-prompt-draft'
const BLANK = '\u2800'

// Margin against a band that is narrower than it reports
const MARGIN = 2


// The short button's glyph without Svg, and what it is called
const SHORT_GLYPH: Record<ShortMode, string> = { off: '✧', once: '✦', always: '✸' }
const SHORT_ALT: Record<ShortMode, string> = { off: 'Short answer: off', once: 'Short answer: next message', always: 'Short answer: every message' }

// Items that are shown quieter: a mid grey that reads on the light and the dark panel alike
const DIM_TEXT = '#8e8e8e'
const dimmed = (svg: string) => svg.replace('<svg ', '<svg opacity=".45" ')

// The weekly number shows from this fill (0: always, the user watches the week closely, 0.49.2)
const WEEK_NUMBER_FROM = 0

// A band item. `svg` is the vector icon (desktop), `text` the glyph row drawn when there is no `Svg`.
// With an icon the item is `value` after an icon box of ICON cells; both widths are counted in cells.
type Item = { key: string; text: string; color?: string; svg?: string; value?: string; alt?: string; link?: string; dim?: boolean; pad?: boolean; trail?: number; glyph?: string }
const DOT_SLOTS = 2
// 0.54.24: 3 cells for every icon (4 before, 0.54.10): the numbers stood too far from their icons, the limits had it right since 0.54.13
const ICON = 3
// The Button's label is one glyph (0.64.2): a surface that paints no card (the home page of a new chat) draws the label
// alone in the icon's place, and "5-hour limit" ran over its neighbours. The name stays on the Svg's alt.
// 0.54.25: a value is followed by one more blank than the plain gap, so a number reads with its own icon and not the next one
// (a dash between two icons belonged to neither). The two limits keep the plain gap.
const TRAIL = 1
const trailOf = (key: string, value: string | undefined) => (value && key !== 'five' && key !== 'week' ? TRAIL : 0)
const withIcon = (key: string, glyphText: string, svg: string, value: string | undefined, alt: string, on: boolean, color?: string, dim?: boolean): Item =>
  on
    ? { key, text: `${NB.repeat(ICON)}${value ?? ''}${NB.repeat(trailOf(key, value))}`, color, svg: dim ? dimmed(svg) : svg, value, alt, dim, trail: trailOf(key, value), glyph: [...glyphText][0] }
    : { key, text: glyphText, color, dim }
// A token item: the number is drawn as long as it is (even gaps), but the item's `text` keeps TOKEN_W cells
// in reserve, so the fit does not change with the digits (0.54.8: the padding used to be drawn, and the gaps
// between the numbers came out uneven)
const tokenItem = (key: string, glyphText: string, svg: string, n: number | undefined, alt: string, on: boolean): Item => {
  const value = n === undefined ? '—' : fmt(n)
  const it = withIcon(key, glyphText, svg, value, alt, on)
  return on ? { ...it, text: it.text + NB.repeat(Math.max(0, TOKEN_W - [...value].length)) } : it
}
// An empty gap between groups (the user dropped the drawn lines)
const sep = (key: string): Item => ({ key, text: NB.repeat(SEP_W) })

// Everything the band decides before drawing: what is on each side and what of it fits.
// `svg` tells whether the surface draws vector icons; without them the glyphs are kept.
export function bandInfo(v: BandInput, svg = false) {
  const t = v.now
  const f = v.five
  const width = Math.max(20, v.bodyColumns - MARGIN)
  const fiveText = f ? `${Math.round(f.percent)}%` : undefined
  const resetMs = f?.resetsAt ? Date.parse(f.resetsAt) - t : null
  const w = v.week
  const weekPct = w ? Math.round(w.percent) : 0
  // The number comes only when the week is nearly spent
  const weekValue = w && weekPct >= WEEK_NUMBER_FROM ? `${weekPct}%` : undefined

  // Cache and context
  const c = v.ctx
  const tk = v.tokens
  const ctxValue = c === null ? undefined : c.tokens !== undefined ? fmt(c.tokens) : `${c.percent}%`
  const cacheMs = cacheMsLeft(v.cache, tk?.at, t)
  // What the next request takes: a share of the 5-hour limit, dollars off a subscription
  const resend = resendTokens(v.cache, c?.tokens)
  const step = resend !== undefined ? stepCost(v.model, resend, v.cache?.ttl) : null
  const nextCost = step ? (isWarm(cacheMs, v.model, tk?.model) ? step.warm : step.cold) : null
  const nextText = nextCost === null ? null : f ? aboutShare(nextCost.five) : aboutUsd(nextCost.usd)
  // The last turn's numbers describe a cache that has cooled: they show a dash until the next turn
  const lt = tk && !(cacheMs !== null && cacheMs <= 0) ? tk : null
  const dots = v.others.filter(o => CACHE_TTL_MS - (t - o.at) > 0)

  // Left: the 5-hour limit and its reset, a gap, the short button
  const left: Item[] = [
    ...(f && fiveText ? [withIcon('five', `${pie(f.percent)}${NB}${fiveText}`, fiveIcon(f.percent, alert(f.percent)), fiveText, '5-hour limit', svg, alert(f.percent))] : []),
    ...(resetMs !== null ? [withIcon('reset', `↺${NB}${resetLeft(resetMs)}`, resetIcon(resetMs), undefined, 'Time to the 5-hour reset', svg)] : []),
    sep('sep1'),
    withIcon('short', `${SHORT_GLYPH[v.short]}${NB}short`, shortIcon(v.short), undefined, SHORT_ALT[v.short], svg),
  ]

  // Middle, in the true centre: context, turns, the share of the limit of an expensive turn, the cache timer, agents
  const ctxItem = withIcon('ctx', slot(c === null ? '○' : pie(c.percent), ctxValue ?? null), ctxIcon(c === null ? null : c.percent, ctxColor(c?.tokens)), ctxValue ?? '—', 'Context', svg)
  const mid: Item[] = [
    // The price stands right beside the context it belongs to, so the context gives up its trailing blank
    nextText && ctxItem.trail ? { ...ctxItem, trail: 0, text: ctxItem.text.slice(0, -ctxItem.trail) } : ctxItem,
    ...(nextText ? [{ key: 'next', text: `${nextText}${NB.repeat(NEXT_SPARE)}`, value: nextText, dim: true }] : []),
    withIcon('turns', slot('≡', chatCounts(v.turns, v.images)), turnsIcon(), chatCounts(v.turns, v.images) ?? undefined, 'Turns and images', svg),
    withIcon('cache', slot('△', cacheMs === null ? null : cacheText(cacheMs)), cacheIcon(cacheMs, cacheMs !== null && cacheMs > 0 ? (cacheMs < 5 * 60_000 ? PALE_RED : cacheMs < 15 * 60_000 ? PALE_YELLOW : undefined) : undefined), undefined, 'Time until the cache cools', svg),
    ...(v.agents > 0 ? [withIcon('agents', slot('◈', String(v.agents)), agentsIcon(v.agents), String(v.agents), 'Running subagents', svg)] : []),
  ]

  // Right: the last turn's tokens, a gap, the other chats' dots (two places always kept), a gap, the weekly limit
  const right: Item[] = [
    tokenItem('read', slot('◉', lt ? fmt(lt.read) : null), readIcon(), lt?.read, 'Tokens read from the cache', svg),
    tokenItem('written', slot('✎', lt ? fmt(lt.written) : null), writeIcon(), lt?.written, 'Tokens written to the cache', svg),
    tokenItem('steps', slot('⋯', lt?.steps === undefined ? null : fmt(lt.steps)), stepsIcon(), lt?.steps, 'Requests in the last turn', svg),
    // New input is a few tokens a request, so only an unusually large one is worth a place (the cache missed)
    ...(lt && lt.fresh >= FRESH_SHOWN_FROM ? [tokenItem('fresh', slot('↑', fmt(lt.fresh)), inputIcon(), lt.fresh, 'New input tokens', svg)] : []),
    tokenItem('output', slot('↓', lt ? fmt(lt.output) : null), outputIcon(), lt?.output, 'Generated tokens', svg),
    sep('sep2'),
    // Room for two dots is always kept, so the rest does not jump when a chat's dot comes or goes
    ...Array.from({ length: Math.max(DOT_SLOTS, dots.length) }, (_, i): Item => {
      const o = dots[i]
      if (!o) return { key: `pad${i}`, text: NB.repeat(svg ? SEP_W : 1), pad: true }
      const color = dotColor(CACHE_TTL_MS - (t - o.at))
      return { ...withIcon(`${i}`, '●', chatIcon(color), undefined, 'Another chat', svg, color), link: o.link }
    }),
    sep('sep3'),
    ...(w ? [withIcon('week', `${pie(w.percent)}${weekValue ? NB + weekValue : ''}`, weekIcon(w.percent, renewBadge(v.renewDays)), weekValue, v.renewDays === null ? 'Weekly limit' : `Weekly limit; the subscription renews in ${v.renewDays} days`, svg)] : []),
  ]
  const row = fitRow(left, mid, right, width, true)

  return { width, left: row.left, middle: row.mid, right: row.right, fits: row.fits, sideL: row.sideL, sideR: row.sideR }
}

export function renderBand({ Box, Text, Button, Svg }: BandUi, v: BandInput, act: BandActions) {
  const { width, left, middle, right, fits, sideL, sideR } = bandInfo(v, Svg !== undefined)

  // The icon's own box, the icon in its centre (0.60.0): the app centres the block of a pressed Button on the box,
  // and an icon left at the box's top left corner stood off that block (the user's screenshots of 0.59.1)
  const iconBox = (it: Item) => (
    // overflow hidden (0.64.1): where the picture is not drawn (the home page of a new chat) the app shows its alt
    // text, "5-hour limit", "Context", ..., far wider than 3 cells; it ran over the neighbours. Now it is clipped to the box.
    <Box width={ICON} height={1} flexShrink={0} justifyContent="center" alignItems="center" overflow="hidden">
      {Svg && it.svg ? <Svg source={it.svg} alt={it.alt ?? ''} width={16} height={16} /> : null}
    </Box>
  )
  // The icon in a box of its own; with a value the text follows in the same row
  const icon = (it: Item) => (
    <Box key={it.key} columnGap={0} flexShrink={0}>
      {iconBox(it)}
      {it.value ? <Text wrap="truncate" color={it.dim ? DIM_TEXT : it.color}>{it.value}</Text> : null}
      {it.trail ? <Box width={it.trail} height={1} flexShrink={0} /> : null}
    </Box>
  )
  const plain = (it: Item) => (it.svg && Svg ? icon(it) : <Text key={it.key} wrap="truncate" color={it.dim ? DIM_TEXT : it.color}>{it.text}</Text>)
  // A pressable item (5h, context, short, the other chats' marks) is one Button around the item as it is drawn
  // (0.57.0). With the icon it is a card (engine 2.1.345): the app grows its own press zone around the card, so
  // icon and value are pressed and lit together, and nothing lies over the icon. Without `Svg` the glyph text is
  // the Button's one child and is drawn in its place, colour kept. The label names the control.
  const over = (key: string, onPress: () => void) => (
    <Box position="absolute" top={0} left={0} width={ICON} height={1} justifyContent="center">
      <Button key={key} plain label={BLANK} onPress={onPress} />
    </Box>
  )
  const draftPress = (it: Item, key: string, onPress: () => void) => (
    <Box key={`${key}-box`} flexShrink={0}>
      {icon({ ...it, key: `${key}c` })}
      {over(key, onPress)}
    </Box>
  )
  const press = (it: Item, key: string, onPress: () => void) => v.isDraft && Svg && it.svg ? draftPress(it, key, onPress) : (
    <Box key={`${key}-box`} flexShrink={0}>
      <Button key={key} plain label={Svg && it.svg ? (it.glyph ?? it.key) : it.text} onPress={onPress}>
        {Svg && it.svg ? icon({ ...it, key: `${key}c` }) : <Text color={it.dim ? DIM_TEXT : it.color}>{it.text}</Text>}
      </Button>
    </Box>
  )
  // The 5-hour limit and the context: only the icon is the Button, the number stands after it as plain text
  // (0.59.0 the context, 0.59.1 the 5-hour limit too). The card around icon and number looked bad (the user's
  // screenshots): the app's block took in the number. The icon alone gets the same small block as `short`.
  const pressIcon = (it: Item, key: string, onPress: () => void) =>
    Svg && it.svg && !v.isDraft ? (
      <Box key={it.key} columnGap={0} flexShrink={0}>
        <Button key={key} plain label={it.glyph ?? it.key} onPress={onPress}>
          {iconBox(it)}
        </Button>
        {it.value ? <Text wrap="truncate" color={it.dim ? DIM_TEXT : it.color}>{it.value}</Text> : null}
        {it.trail ? <Box width={it.trail} height={1} flexShrink={0} /> : null}
      </Box>
    ) : press(it, key, onPress)
  // Gaps and the free places for dots are empty boxes: spaces in a text could be trimmed
  const node = (it: Item) =>
    isSep(it) || it.pad ? <Box key={it.key} width={[...it.text].length} height={1} />
    : it.key === 'short' ? press(it, 'short', act.toggleShort)
    : it.key === 'five' ? pressIcon(it, 'five', act.refresh)
    : it.key === 'week' ? pressIcon(it, 'week', act.usage)
    : it.key === 'ctx' ? pressIcon(it, 'ctx', act.openPane)
    : it.link ? press(it, `go${it.key}`, () => act.open(it.link as string))
    : it.key === 'next' ? (
      <Box key="next" width={[...it.text].length} height={1} flexShrink={0}>
        <Text color={DIM_TEXT}>{it.value}</Text>
      </Box>
    )
    : plain(it)

  // The season's drawing lies under the row, first among its siblings so everything else paints over it: the
  // field (fringe, particles) over the whole width and a sign at each end pinned to the edge, so the ends do not
  // depend on the measured cell width. Nothing in it is pressable.
  const seasonLayer = (season: Season) => {
    if (!Svg) return null
    const l = seasonLayers(season, width, v.ctx ? groundFill(v.ctx) : null)
    // The box starts a row above the band's row and spans PANEL_ROWS rows, so the snow reaches the panel's
    // padding above and below the row; the app clips what goes past the panel. The corner signs stand at the row.
    return (
      <Box key="season" position="absolute" top={-1} left={0} width={width} height={PANEL_ROWS} overflow="hidden">
        {/* isInteractive: the image is drawn in a sandboxed frame where the falling (SMIL) plays; drawn as a plain image it stood still (the user, 2026-12-16) */}
        <Box position="absolute" top={0} left={0}><Svg source={l.field} alt="" width={l.fieldWidth} height={l.fieldHeight} isInteractive /></Box>
        {l.ground ? <Box position="absolute" bottom={0} left={0}><Svg source={l.ground.svg} alt="" width={l.ground.width} height={l.ground.height} /></Box> : null}
        {l.left ? <Box position="absolute" top={1} left={0}><Svg source={l.left} alt="" width={l.cornerWidth} height={l.height} /></Box> : null}
        {l.right ? <Box position="absolute" top={1} right={0}><Svg source={l.right} alt="" width={l.cornerWidth} height={l.height} /></Box> : null}
      </Box>
    )
  }

  return (
    <Box width={width} height={1} marginLeft={MARGIN / 2}>
      {v.season ? seasonLayer(v.season) : null}
      <Box position="absolute" top={0} left={0} width={width} height={1}>
        <Box width={sideL} justifyContent="flex-start" columnGap={GAP}>
          {left.map(node)}
        </Box>
        <Box width={width - sideL - sideR} justifyContent="center" columnGap={GAP}>
          {fits && middle.map(node)}
        </Box>
        <Box width={sideR} justifyContent="flex-end" columnGap={GAP}>
          {right.map(node)}
        </Box>
      </Box>
    </Box>
  )
}

// The milk carton's strip (beta): its own rows ABOVE the band, so it never lies over a number. The height is
// constant, so the foot of the chat does not move. Needs `Svg` (the desktop); nothing on the terminal or on a narrow band.
export function renderMascot({ Box, Svg }: BandUi, bodyColumns: number) {
  const width = Math.max(20, bodyColumns - MARGIN)
  if (!Svg || width < MASCOT_MIN_CELLS) return null
  const size = mascotSize(width)
  return (
    <Box key="mascot" width={width} height={MASCOT_ROWS} marginLeft={MARGIN / 2} flexShrink={0} overflow="hidden">
      {/* isInteractive: the frame plays the animation (SMIL), as it plays the snow; nothing in it takes a press */}
      <Svg source={mascotSvg(width)} alt="" width={size.width} height={size.height} isInteractive />
    </Box>
  )
}
