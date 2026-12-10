import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { Level } from '../types'

const WARNING_TOKENS = 150_000
const ERROR_TOKENS = 250_000

const tokens = atom({ plugin: 'context-warning', key: 'tokens' } as const, 0)
const level = atom({ plugin: 'context-warning', key: 'level' } as const, 'ok' as Level)
const notified = atom({ plugin: 'context-warning', key: 'notified' } as const, 'ok' as Level)

const RANK: Record<Level, number> = { ok: 0, warning: 1, error: 2 }

const levelOf = (n: number): Level =>
  n >= ERROR_TOKENS ? 'error' : n >= WARNING_TOKENS ? 'warning' : 'ok'

const k = (n: number) => `${Math.round(n / 1000)}k`

const MESSAGES: Record<Exclude<Level, 'ok'>, (n: number) => string> = {
  warning: n => `Context at ~${k(n)} tokens. Consider running /compact or starting a new chat.`,
  error: n => `Context at ~${k(n)} tokens. Quality will degrade. Run /compact or start a new chat now.`,
}

async function refresh($: EngineInterface) {
  const { context } = await $.session.usage()
  await apply($, context.tokens ?? 0)
}

async function apply($: EngineInterface, n: number) {
  const current = levelOf(n)

  await update($, tokens, () => n)
  await update($, level, () => current)

  // Toast once per upward crossing; re-arm when usage falls below a threshold.
  const previous = await read($, notified)
  if (RANK[current] > RANK[previous]) {
    $.ui.toast(MESSAGES[current as Exclude<Level, 'ok'>](n))
  }
  if (current !== previous) {
    await update($, notified, () => current)
  }
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await refresh($)
    return next(e)
  })

  on('turn.complete', async ($, e, next) => {
    const result = await next(e)
    await refresh($)
    return result
  })

  // usage() still reports the last response's pre-compact size until the next
  // reply, so take the size from the compaction itself.
  on('session.compact', async ($, e, next) => {
    const result = await next(e)
    if (result.messages && !e.agentId && e.trigger !== 'precompute') {
      await apply($, result.tokensAfter ?? 0)
    }
    return result
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    const current = await read($, level)
    if (current === 'ok' || e.props.hasSurvey) {
      return next(e)
    }

    const { Box, Text } = $.ui.resolve(e)
    const n = await read($, tokens)

    return (
      <Box>
        <Text color={current === 'error' ? 'error' : 'warning'}>
          {MESSAGES[current](n)}
        </Text>
      </Box>
    )
  })
}
