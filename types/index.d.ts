export type Level = 'ok' | 'warning' | 'error'

declare module 'claude-code' {
  interface PluginState {
    'context-warning': { tokens: number; level: Level; notified: Level }
  }
}
