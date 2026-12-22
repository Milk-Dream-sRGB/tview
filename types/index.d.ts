export type Limit = { percent: number; resetsAt?: string }
export type Saved = { tokens?: Tokens | null; images?: number | null; turns?: number | null; ctx?: { percent: number; tokens?: number } | null }
// `steps`: how many requests the turn made (absent in records saved before 0.53.0)
export type Tokens = { read: number; written: number; fresh: number; output: number; at: number; steps?: number; model?: string }

declare module 'claude-code' {
  interface PluginState {
    tview: {
      five: Limit | null
      week: Limit | null
      ctx: { percent: number; tokens?: number } | null
      tokens: Tokens | null
      cache: { expiresAt?: number; ttl: '5m' | '1h'; recache?: number; miss?: string[] } | null; now: number; shortMode: 'off' | 'once' | 'always'; spent: number | null; paneHelp: boolean; paneLang: 'ru' | 'en'; seasonMode: 'auto' | 'off' | 'winter' | 'spring' | 'summer' | 'autumn'; mascotMode: 'on' | 'quiet' | 'off'; bodyCols: number; doing: 'read' | 'run' | 'web' | null; oops: number; squeezes: number; renewDay: number | null; images: number | null; turns: number | null; agents: string[]; others: { at: number; link: string }[]; watched: { five?: { id: string; pct: number }; week?: { id: string; pct: number } } | null; trouble: { others?: string; stats?: string; open?: string }
    }
  }
}
