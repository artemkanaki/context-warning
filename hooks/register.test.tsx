import { expect, test } from 'claude-code/testing'

const setup = ($: any, on: any) => {
  const seen = { tokens: 0, toasts: [] as string[] }
  on('session.usage', () => ({
    value: {
      startedAt: 0,
      context: { window: 1_000_000, tokens: seen.tokens },
      rateLimits: [],
    },
  }))
  on('turn.complete', () => ({ text: '' }))
  on('ui.toast', (_$: any, e: any) => {
    seen.toasts.push(e.text)
    return { value: undefined }
  })
  return seen
}

test('toasts once per crossing, re-arms after compact', async ($, on) => {
  const seen = setup($, on)

  seen.tokens = 100_000
  await $.turn.complete({ reason: 'answer', answer: '', durationMs: 0, isAborted: false, turnId: 't' } as never)
  expect(seen.toasts.length).toBe(0)

  seen.tokens = 160_000
  await $.turn.complete({ reason: 'answer', answer: '', durationMs: 0, isAborted: false, turnId: 't' } as never)
  await $.turn.complete({ reason: 'answer', answer: '', durationMs: 0, isAborted: false, turnId: 't' } as never)
  expect(seen.toasts.length).toBe(1)
  expect(seen.toasts[0]).toContain('~160k')

  seen.tokens = 260_000
  await $.turn.complete({ reason: 'answer', answer: '', durationMs: 0, isAborted: false, turnId: 't' } as never)
  expect(seen.toasts.length).toBe(2)
  expect(seen.toasts[1]).toContain('Quality will degrade')

  seen.tokens = 0
  await $.turn.complete({ reason: 'answer', answer: '', durationMs: 0, isAborted: false, turnId: 't' } as never)
  seen.tokens = 155_000
  await $.turn.complete({ reason: 'answer', answer: '', durationMs: 0, isAborted: false, turnId: 't' } as never)
  expect(seen.toasts.length).toBe(3)
})

const band = ($: any) =>
  $.ui.mount({
    plugin: 'context-warning',
    surface: 'terminal',
    component: 'AbovePrompt',
    props: { hasSurvey: false },
  })

test('band clears on compact even while usage is stale', async ($, on) => {
  const seen = setup($, on)
  const summary = [{ role: 'user', text: 'summary', toolUses: [] }]
  on('session.compact', () => ({ messages: summary, tokensAfter: 12_000 }))
  on('ui.render', ($: any, e: any) => {
    const { Text } = $.ui.resolve(e)
    return <Text>engine</Text>
  })

  seen.tokens = 160_000
  await $.turn.complete({ reason: 'answer', answer: '', durationMs: 0, isAborted: false, turnId: 't' } as never)
  let ui = await band($)
  expect((await ui.find({ type: 'Text', text: /~160k/ }))?.text).toContain('Consider running')
  await ui.unmount()

  // usage() keeps reporting the pre-compact 160k until the next response
  await $.session.compact({ trigger: 'manual', messages: summary } as never)
  ui = await band($)
  expect(await ui.find({ type: 'Text', text: /Context at/ })).toBeUndefined()
  await ui.unmount()
})
