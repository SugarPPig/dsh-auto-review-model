import test from 'node:test'
import assert from 'node:assert/strict'
import * as plugin from '../index.js'

/** Minimal Cordis stand-in: waterfall events, optional settings service, fake LLM runtime. */
function harness(initial = {}) {
  const values = { provider: '', model: '', reasoningEffort: '', ...initial }
  const config = {}
  for (const key of ['provider', 'model', 'reasoningEffort']) {
    Object.defineProperty(config, key, {
      enumerable: true,
      get: () => ({ get: () => values[key] }),
    })
  }
  const handlers = new Map()
  const terminal = []
  const configured = []
  const injectedDeps = []

  const ctx = {
    fiber: { name: 'fake-fiber' },
    on(event, callback) {
      const list = handlers.get(event) ?? []
      list.push(callback)
      handlers.set(event, list)
      return () => {
        const current = handlers.get(event) ?? []
        handlers.set(event, current.filter(item => item !== callback))
      }
    },
    inject(deps, callback) {
      injectedDeps.push([...deps])
      callback({
        effect: (fn) => fn(),
        settings: {
          configure: (presentation, owner) => {
            configured.push([presentation, owner])
            return () => {}
          },
        },
      })
    },
  }

  const run = (options) => {
    const hooks = [...(handlers.get('llm/stream') ?? [])]
    const dispatch = (index, current) => {
      if (index >= hooks.length) {
        terminal.push(current)
        return { terminal: current }
      }
      let nextCalled = false
      const next = () => {
        assert.equal(nextCalled, false, 'next() must only be called once')
        nextCalled = true
        return dispatch(index + 1, current)
      }
      return hooks[index](current, next)
    }
    return dispatch(0, options)
  }
  ctx.llm = { stream: run }

  plugin.apply(ctx, config)
  return {
    ctx,
    values,
    terminal,
    configured,
    injectedDeps,
    run,
    set(patch) { Object.assign(values, patch) },
    options(overrides = {}) {
      return {
        provider: 'session-provider',
        model: 'session-model',
        reasoningEffort: 'high',
        system: 'policy',
        messages: [{ role: 'user', content: 'check this call' }],
        temperature: 0,
        sessionId: 'session-1',
        purpose: 'auto-review',
        ...overrides,
      }
    },
  }
}

test('registration: waits for llm, configures the settings page policy as off', () => {
  const h = harness()
  assert.deepEqual(plugin.inject, ['llm'])
  assert.deepEqual(h.injectedDeps, [['settings']])
  assert.equal(h.configured.length, 1)
  assert.deepEqual(h.configured[0][0], { auto: false })
  assert.equal(h.configured[0][1], h.ctx.fiber, 'page policy belongs to this plugin fiber')
})

test('inactive with default config: auto-review follows the session model', () => {
  const h = harness()
  const options = h.options()
  const result = h.run(options)
  assert.equal(result.terminal, options)
  assert.equal(h.terminal.length, 1)
})

test('partially configured override is ignored (provider or model missing)', () => {
  const h = harness({ provider: 'fixed-provider', model: '', reasoningEffort: 'low' })
  const options = h.options()
  assert.equal(h.run(options).terminal, options)
  h.set({ provider: '', model: 'fixed-model', reasoningEffort: 'low' })
  assert.equal(h.run(options).terminal, options)
  assert.equal(h.terminal.length, 2)
})

test('pinned provider, model and reasoning effort rewrite the auto-review request', () => {
  const h = harness({ provider: 'fixed-provider', model: 'fixed-model', reasoningEffort: 'xhigh' })
  const options = h.options()
  const result = h.run(options)

  assert.equal(h.terminal.length, 1, 'the rewritten call must reach the adapter exactly once')
  const sent = result.terminal
  assert.notEqual(sent, options)
  assert.equal(sent.provider, 'fixed-provider')
  assert.equal(sent.model, 'fixed-model')
  assert.equal(sent.reasoningEffort, 'xhigh')
  // Everything else is carried over untouched and frozen-tagged input is not mutated.
  assert.equal(sent.purpose, 'auto-review')
  assert.equal(sent.system, 'policy')
  assert.equal(sent.messages, options.messages)
  assert.equal(sent.temperature, 0)
  assert.equal(sent.sessionId, 'session-1')
  assert.equal(options.provider, 'session-provider')
  assert.equal(options.model, 'session-model')
  assert.equal(options.reasoningEffort, 'high')
})

test('an empty reasoning effort clears the session effort so the pinned model default applies', () => {
  const h = harness({ provider: 'fixed-provider', model: 'fixed-model', reasoningEffort: '' })
  const options = h.options()
  const sent = h.run(options).terminal
  assert.equal(sent.provider, 'fixed-provider')
  assert.equal(sent.model, 'fixed-model')
  assert.equal(Object.hasOwn(sent, 'reasoningEffort'), false)
  assert.equal(options.reasoningEffort, 'high')
})

test('non-auto-review requests are never rewritten even when an override is pinned', () => {
  const h = harness({ provider: 'fixed-provider', model: 'fixed-model', reasoningEffort: 'low' })
  for (const purpose of ['conversation', 'title', 'compaction', undefined]) {
    const options = h.options({ purpose })
    assert.equal(h.run(options).terminal, options)
  }
  assert.equal(h.terminal.length, 4)
})

test('live config values are read on every request and apply to new auto-review calls', () => {
  const h = harness({ provider: 'p1', model: 'm1', reasoningEffort: 'low' })
  const first = h.run(h.options()).terminal
  assert.deepEqual([first.provider, first.model, first.reasoningEffort], ['p1', 'm1', 'low'])

  h.set({ provider: 'p2', model: 'm2', reasoningEffort: '' })
  const second = h.run(h.options()).terminal
  assert.deepEqual([second.provider, second.model, Object.hasOwn(second, 'reasoningEffort')], ['p2', 'm2', false])

  h.set({ provider: '', model: '', reasoningEffort: '' })
  const options = h.options()
  assert.equal(h.run(options).terminal, options)
})
