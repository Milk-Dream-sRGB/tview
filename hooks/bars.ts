// The side pane's bars, as SVG markup strings: pure. One family with the band's icons: rounded ends, the empty
// part faint, ink from the system scheme, colour only where it warns. Each bar is drawn at the width it is given
// in pixels (0.59.0: the bars follow the pane's width), BAR_W when none is given.

import { PALE_ORANGE, PALE_RED, PALE_YELLOW } from './shared'

const BAR_W = 300
export const BAR_H = 8

const STYLE = '<style>svg{color:#2a2a2a}@media (prefers-color-scheme:dark){svg{color:#e8e8e8}}</style>'
const wrap = (w: number, body: string) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${BAR_H}" width="${w}" height="${BAR_H}">${STYLE}${body}</svg>`
const rect = (x: number, w: number, fill = 'currentColor', opacity = 1) =>
  `<rect x="${x.toFixed(1)}" y="0" width="${w.toFixed(1)}" height="${BAR_H}" rx="${Math.min(BAR_H / 2, w / 2).toFixed(1)}" fill="${fill}" opacity="${opacity}"/>`
const track = (w: number) => rect(0, w, 'currentColor', 0.14)
// A share of the bar in pixels; anything above zero stays visible
const share = (percent: number, w: number) => (percent <= 0 ? 0 : Math.max(3, (Math.min(100, percent) / 100) * w))

// A limit: what is used (grey), and past it what the next request adds. `ifCold` is the longer orange tail, the
// price of a cooled cache; `now` is the bright part on top of it, what is added as things stand.
export function limitBar(used: number, now: number, ifCold: number, w = BAR_W) {
  const base = share(used, w)
  const tail = share(used + ifCold, w)
  const add = share(used + now, w)
  return wrap(w,
    track(w)
    + (tail > base ? rect(0, tail, PALE_ORANGE) : '')
    + (add > base ? rect(0, add) : '')
    + (base > 0 ? `<rect x="0" y="0" width="${base.toFixed(1)}" height="${BAR_H}" rx="${BAR_H / 2}" fill="#8e8e8e"/>` : ''),
  )
}

// The context's share of the window, coloured like the band's gauge
export function contextBar(percent: number, tokens: number, w = BAR_W) {
  const color = tokens >= 400_000 ? PALE_RED : tokens >= 200_000 ? PALE_ORANGE : 'currentColor'
  return wrap(w, track(w) + (percent > 0 ? rect(0, share(percent, w), color, 0.9) : ''))
}

// The cache's life: ten-minute segments (one-minute ones for the 5-minute cache), going out from the right
export function cacheBar(minutes: number, ttl: '5m' | '1h', w = BAR_W) {
  const [count, each] = ttl === '1h' ? [6, 10] : [5, 1]
  const gap = 3
  const seg = (w - gap * (count - 1)) / count
  const color = minutes < 5 && ttl === '1h' ? PALE_RED : minutes < 15 && ttl === '1h' ? PALE_YELLOW : 'currentColor'
  return wrap(w,
    Array.from({ length: count }, (_, i) => {
      const x = i * (seg + gap)
      const part = Math.max(0, Math.min(1, (minutes - i * each) / each))
      return rect(x, seg, 'currentColor', 0.14) + (part > 0 ? rect(x, Math.max(3, seg * part), color, 0.9) : '')
    }).join(''),
  )
}
