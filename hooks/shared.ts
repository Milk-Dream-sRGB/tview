// What the band's view, the card and the hooks all use: pure values and functions, no `$`.

// The two languages of /tview help and of the statistics card
export type Lang = 'ru' | 'en'

// 1h on a Claude subscription within limits; set to 5 * 60 * 1000 for an API key
export const CACHE_TTL_MS = 60 * 60 * 1000

// Attached to a prompt as hidden context while `short` is on: to the next one (`once`) or to every one (`always`).
// It rides in the person's message, not the system prompt, so the cache is kept; about 110 tokens a use.
// To remove the feature, delete BRIEF_PROMPT, the `shortMode` atom, its part of prompt.submit and the button.
export const BRIEF_PROMPT = [
  'Reply as briefly as the task allows.',
  'Start with the answer or the result itself: no preamble, no restating the question, no narration of steps.',
  'Plain sentences; a list only for three or more parallel items.',
  'For a task, do the work as usual, then report in one to three sentences what changed and what is left.',
  'Keep in full what the person must act on: a risk, a decision, a command.',
  'Skip background, alternatives and caveats nobody asked for.',
  "Notes the person's own instructions require stay, in one line each.",
].join(' ')

// The short button goes round: off, the next message only, every message
export type ShortMode = 'off' | 'once' | 'always'
export const nextShort = (m: ShortMode): ShortMode => (m === 'off' ? 'once' : m === 'once' ? 'always' : 'off')

// An agent still at work: about to start, running a turn, or waiting on work of its own (0.58.0: a waiting one
// used to be dropped). Ended ones and teammates between turns are not counted.
const ACTIVE = new Set(['pending', 'running', 'waiting'])
export const keepActive = (ids: string[], list: { id: string; status: string }[]) => {
  const live = new Set(list.filter(a => ACTIVE.has(a.status)).map(a => a.id))
  return ids.filter(id => live.has(id))
}
export const withId = (ids: string[], id: string) => (ids.includes(id) ? ids : [...ids, id])

export const PALE_YELLOW = '#e6d98a'
export const PALE_ORANGE = '#e8b88a'
export const PALE_RED = '#e89a9a'
// Pale on purpose: the dots are a reminder, not an alarm
export const DOT_GREEN = '#a9c9ae'

// Subscription renewal. A monthly plan: the day of the month (`/tview renew 7`). A yearly plan: day.month
// (`/tview renew 22.10`). Kept as one number: 7 is the 7th of every month, 1022 the 22nd of October every year.
// A dot on the weekly icon: pale green by default, yellow a week before, red in the last two days.
const RENEW_WARN_DAYS = 7
const RENEW_RED_DAYS = 2
// While the feature is being tuned the green dot is always there; set to false to show it only in the last week
const RENEW_ALWAYS = true

// The text after `/tview renew`: "7" (monthly) or "22.10" (yearly, also 22/10 and 22-10); null when it is no date
export function parseRenew(text: string): number | null {
  const m = /^(\d{1,2})(?:[./-](\d{1,2}))?$/.exec(text.trim())
  if (!m) return null
  const day = Number(m[1])
  const month = m[2] === undefined ? 0 : Number(m[2])
  if (day < 1 || day > 31 || (m[2] !== undefined && (month < 1 || month > 12))) return null
  return month * 100 + day
}

// How a code reads back to the person
export const renewText = (code: number) => (code >= 100 ? `${code % 100}.${String(Math.floor(code / 100)).padStart(2, '0')}` : `${code}`)

// Whole calendar days to the next renewal (0 on the day itself); a day that a month lacks falls on its last day
export function renewDaysLeft(code: number, nowMs: number): number {
  const n = new Date(nowMs)
  const today = new Date(n.getFullYear(), n.getMonth(), n.getDate())
  const day = code % 100
  const month = Math.floor(code / 100)
  const on = (y: number, m: number) => new Date(y, m, Math.min(day, new Date(y, m + 1, 0).getDate()))
  let next = month === 0 ? on(n.getFullYear(), n.getMonth()) : on(n.getFullYear(), month - 1)
  if (next < today) {
    next = month === 0
      ? (after => on(after.getFullYear(), after.getMonth()))(new Date(n.getFullYear(), n.getMonth() + 1, 1))
      : on(n.getFullYear() + 1, month - 1)
  }
  return Math.round((next.getTime() - today.getTime()) / 86_400_000)
}

// What the weekly icon's dot looks like for the days left (null: nothing to draw)
export function renewBadge(days: number | null): { color: string } | null {
  if (days === null) return null
  if (days <= RENEW_RED_DAYS) return { color: PALE_RED }
  if (days <= RENEW_WARN_DAYS) return { color: PALE_YELLOW }
  return RENEW_ALWAYS ? { color: DOT_GREEN } : null
}

// A help row's label that starts with `● colour` is drawn with that colour
export const swatchOf = (label: string) =>
  label.startsWith('● ') ? ({ зелёный: DOT_GREEN, жёлтый: PALE_YELLOW, красный: PALE_RED, green: DOT_GREEN, yellow: PALE_YELLOW, red: PALE_RED } as Record<string, string>)[label.slice(2)]
  : undefined

// The command that presses the app's own shortcut for its permission mode menu (Ctrl+Shift+M, Cmd+Shift+M on
// macOS): a mod has no way to open that menu itself. It only opens the menu, the person picks the mode.
// Windows: virtual key codes (Ctrl 17, Shift 16, M 77), so the keyboard layout does not matter, each with its scan
// code (29, 42, 50): the app reads the key's `code` from the scan code and ignored a press without one (0.67.1).
const WIN_MENU_KEYS = [
  `$k = Add-Type -Name Keys -Namespace Tview -PassThru -MemberDefinition '[DllImport("user32.dll")] public static extern void keybd_event(byte k, byte s, uint f, System.UIntPtr e);'`,
  'foreach ($v in @(17, 29), @(16, 42), @(77, 50)) { $k::keybd_event($v[0], $v[1], 0, [UIntPtr]::Zero) }',
  'foreach ($v in @(77, 50), @(16, 42), @(17, 29)) { $k::keybd_event($v[0], $v[1], 2, [UIntPtr]::Zero) }',
].join('; ')
export const modeMenuCommand = (isWindows: boolean): string[] =>
  isWindows
    ? ['powershell', '-NoProfile', '-NonInteractive', '-Command', WIN_MENU_KEYS]
    : ['osascript', '-e', 'tell application "System Events" to key code 46 using {command down, shift down}']

// The command that opens a chat's link in the app: only `claude://` links, `open` on macOS, `cmd /c start`
// on Windows (its empty first argument is the window title `start` would otherwise take the link for)
export const openCommand = (link: string, isWindows: boolean): string[] | null =>
  !link.startsWith('claude://') ? null : isWindows ? ['cmd', '/c', 'start', '', link] : ['open', link]
