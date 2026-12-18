import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

/** Load the prebuilt browser module through a fake module loader and React. */
async function loadClient() {
  let loaded = null
  globalThis.window = {
    __ModuleLoader__: {
      load(spec) { loaded = spec },
    },
  }
  await import(`../client.js?test=${Date.now()}-${Math.random()}`)
  assert.ok(loaded, 'client bundle must call window.__ModuleLoader__.load')
  const fakeReact = {
    createElement: () => null,
    useEffect: () => {},
    useId: () => 'id',
    useSyncExternalStore: () => ({}),
  }
  const plugin = loaded.factory((name) => {
    assert.equal(name, 'react')
    return fakeReact
  })
  return { loaded, plugin }
}

/** Apply a settings-path operation list to a plain object (the Host's set/unset semantics). */
function applyOps(target, ops) {
  const next = structuredClone(target)
  for (const op of ops) {
    assert.ok(Array.isArray(op.path) && op.path.length > 0)
    const key = op.path[0]
    if (op.op === 'set') next[key] = structuredClone(op.value)
    else if (op.op === 'unset') delete next[key]
    else assert.fail(`unknown op ${op.op}`)
  }
  return next
}

/** In-memory stand-in for ConfigFormController. */
function fakeForm(initial, options = {}) {
  let snapshot = {
    status: options.status ?? 'ready',
    value: structuredClone(initial),
    base: undefined,
    user: undefined,
    revision: 1,
    writable: options.writable ?? true,
  }
  const listeners = new Set()
  const writes = []
  const form = {
    pending: null,
    writes,
    getSnapshot: () => snapshot,
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    mutate(ops) {
      writes.push(structuredClone(ops))
      const run = () => {
        if (options.refuse?.(ops)) {
          snapshot = { ...snapshot, revision: snapshot.revision + 1 }
          for (const listener of [...listeners]) listener()
          return false
        }
        snapshot = { ...snapshot, value: applyOps(snapshot.value, ops), revision: snapshot.revision + 1 }
        for (const listener of [...listeners]) listener()
        return true
      }
      if (form.pending !== null) {
        const chained = form.pending.then(run)
        form.pending = chained
        return chained
      }
      const result = Promise.resolve().then(run)
      form.pending = result.finally(() => { form.pending = null })
      return result
    },
  }
  return form
}

function clientHarness({ form = fakeForm({ provider: '', model: '', reasoningEffort: '' }), catalog } = {}) {
  const { plugin, loaded } = { plugin: clientPlugin, loaded: clientLoaded }
  const zh = {}
  const en = {}
  const slotRegistrations = []
  const remoteEvents = []
  const localEvents = []
  const effects = []
  const ctx = {
    effect(fn, label) {
      const dispose = fn()
      effects.push({ label, dispose })
      return () => {}
    },
    locale: {
      register(ns, dicts) {
        Object.assign(zh, dicts.zh)
        Object.assign(en, dicts.en)
        return () => {}
      },
      bind(ns) {
        return (key) => `${ns}:${key}`
      },
    },
    configForms: { get(ns) { assert.equal(ns, 'auto-review-model'); return form } },
    remote: {
      $on(event, callback) {
        remoteEvents.push(event)
        return () => {}
      },
      models: {
        catalog() { return typeof catalog === 'function' ? catalog() : Promise.resolve(catalog) },
      },
    },
    on(event, callback) {
      localEvents.push(event)
      return () => {}
    },
    slots: {
      inject(slotName, callback) { assert.equal(slotName, 'settings.section'); callback() },
      register(opts, component) { slotRegistrations.push({ opts, component }); return () => {} },
    },
  }
  plugin.apply(ctx)
  return { ctx, zh, en, slotRegistrations, remoteEvents, localEvents, form, effects }
}

const CATALOG = {
  default: { provider: 'p1', model: 'm1' },
  routableProviders: ['p1', 'p2'],
  failures: [],
  groups: [
    { id: 'p1', name: 'Provider One', models: [
      { id: 'm1', name: 'Model 1', reasoning: { efforts: [{ id: 'low', name: 'Low' }, { id: 'high', name: 'High' }], defaultEffort: 'high' } },
      { id: 'm1b', name: 'Model 1B' },
    ] },
    { id: 'p2', name: 'Provider Two', models: [
      { id: 'm2', name: 'Model 2', reasoning: { efforts: [{ id: 'minimal', name: 'Minimal' }, { id: 'high', name: 'High' }], defaultEffort: 'minimal' } },
    ] },
  ],
}

let clientPlugin
let clientLoaded
test.before(async () => {
  const result = await loadClient()
  clientPlugin = result.plugin
  clientLoaded = result.loaded
})

test('bundle registers a prebuilt client module exporting a Cordis plugin', () => {
  assert.equal(clientLoaded.id, 'dsh-auto-review-model')
  assert.equal(typeof clientPlugin.apply, 'function')
  assert.deepEqual(clientPlugin.inject, ['slots', 'locale', 'remote', 'remote.models', 'configForms'])
})

test('registration: settings section order 15, label thunk, both dictionaries complete', () => {
  const h = clientHarness({ catalog: CATALOG })
  assert.equal(h.slotRegistrations.length, 1)
  const { opts, component } = h.slotRegistrations[0]
  assert.equal(opts.name, 'settings.section')
  assert.equal(opts.id, 'auto-review-model')
  assert.equal(opts.order, 15)
  assert.equal(opts.locale, 'auto-review.model')
  assert.equal(typeof component, 'function')
  assert.equal(opts.label(), 'auto-review.model:nav')
  // Both baseline dictionaries carry the same complete key set.
  const zhKeys = Object.keys(h.zh).sort()
  const enKeys = Object.keys(h.en).sort()
  assert.deepEqual(enKeys, zhKeys)
  for (const required of ['nav', 'title', 'model.label', 'model.follow', 'effort.label', 'effort.default', 'actions.reset', 'error.saveRejected', 'state.summaryFollow']) {
    assert.ok(zhKeys.includes(required), `missing dictionary key ${required}`)
  }
  for (const value of Object.values(h.zh)) assert.ok(typeof value === 'string' && value.length > 0)
  for (const value of Object.values(h.en)) assert.ok(typeof value === 'string' && value.length > 0)
})

test('invalidations subscribed: settings, credentials, adapters, connection reset', () => {
  const h = clientHarness({ catalog: CATALOG })
  assert.deepEqual(h.remoteEvents, ['settings/document-updated', 'credentials/record-updated', 'credentials/reference-updated', 'llm/adapters-updated'])
  assert.deepEqual(h.localEvents, ['connection/reset'])
})

test('mount loads the catalog once and writes go through atomic, live-updating mutations', async () => {
  const form = fakeForm({ provider: '', model: '', reasoningEffort: '' })
  let calls = 0
  const h = clientHarness({ form, catalog: () => { calls += 1; return Promise.resolve({ ok: true, value: CATALOG }) } })
  const { controller } = h.slotRegistrations[0].opts.inject()
  const notifications = []
  const unsubscribe = controller.subscribe(() => notifications.push(controller.getSnapshot()))

  controller.mount()
  controller.mount()
  await new Promise(resolve => setTimeout(resolve, 0))
  assert.equal(calls, 1)
  assert.equal(controller.getSnapshot().catalogStatus, 'ready')
  assert.equal(controller.getSnapshot().catalog.groups.length, 2)
  assert.ok(notifications.length >= 2)

  // Pin a model with reasoning support: provider + model set, effort stays model default.
  await controller.selectModel('p1', 'm1')
  assert.deepEqual(controller.getSnapshot().value, { provider: 'p1', model: 'm1', reasoningEffort: '' })
  assert.equal(controller.getSnapshot().saving, false)

  // Choose a reasoning level; the write is scoped to the effort field.
  await controller.selectEffort('high')
  assert.deepEqual(controller.getSnapshot().value, { provider: 'p1', model: 'm1', reasoningEffort: 'high' })

  // Re-selecting the same model is a no-op.
  const writesBefore = form.writes.length
  await controller.selectModel('p1', 'm1')
  assert.equal(form.writes.length, writesBefore)

  // Switching to a model without reasoning clears the effort atomically.
  await controller.selectModel('p1', 'm1b')
  assert.deepEqual(controller.getSnapshot().value, { provider: 'p1', model: 'm1b', reasoningEffort: '' })
  assert.deepEqual(form.writes.at(-1), [
    { op: 'set', path: ['provider'], value: 'p1' },
    { op: 'set', path: ['model'], value: 'm1b' },
    { op: 'set', path: ['reasoningEffort'], value: '' },
  ])

  // Switching to another model that supports the same level keeps it.
  await controller.selectModel('p1', 'm1')
  await controller.selectEffort('high')
  await controller.selectModel('p2', 'm2')
  assert.deepEqual(controller.getSnapshot().value, { provider: 'p2', model: 'm2', reasoningEffort: 'high' })
  await controller.selectModel('p1', 'm1')
  assert.deepEqual(controller.getSnapshot().value, { provider: 'p1', model: 'm1', reasoningEffort: 'high' })

  // Back to follow-session clears all three fields.
  await controller.reset()
  assert.deepEqual(controller.getSnapshot().value, { provider: '', model: '', reasoningEffort: '' })
  assert.deepEqual(form.writes.at(-1), [
    { op: 'set', path: ['provider'], value: '' },
    { op: 'set', path: ['model'], value: '' },
    { op: 'set', path: ['reasoningEffort'], value: '' },
  ])
  unsubscribe()
})

test('effort selection is refused while following the session model', async () => {
  const form = fakeForm({ provider: '', model: '', reasoningEffort: '' })
  const h = clientHarness({ form, catalog: CATALOG })
  const { controller } = h.slotRegistrations[0].opts.inject()
  controller.mount()
  await controller.selectEffort('high')
  assert.equal(form.writes.length, 0)
  assert.equal(controller.getSnapshot().value.reasoningEffort, '')
})

test('catalog failure is reported without breaking the form and can be retried', async () => {
  const form = fakeForm({ provider: '', model: '', reasoningEffort: '' })
  let mode = 'fail'
  const h = clientHarness({
    form,
    catalog: () => Promise.resolve(mode === 'fail'
      ? { ok: false, error: { code: 'E', message: 'provider registry unavailable' } }
      : { ok: true, value: CATALOG }),
  })
  const { controller } = h.slotRegistrations[0].opts.inject()
  controller.mount()
  await new Promise(resolve => setTimeout(resolve, 0))
  assert.equal(controller.getSnapshot().catalogStatus, 'error')
  assert.equal(controller.getSnapshot().catalogError, 'provider registry unavailable')
  assert.equal(controller.getSnapshot().catalog, null)
  assert.equal(controller.getSnapshot().settingsStatus, 'ready')

  mode = 'ok'
  await controller.loadCatalog(true)
  assert.equal(controller.getSnapshot().catalogStatus, 'ready')
  assert.equal(controller.getSnapshot().catalogError, null)
  assert.equal(controller.getSnapshot().catalog.groups.length, 2)

  // Non-force reload once ready is a no-op; forced reload keeps working.
  let calls = 0
  const original = h.ctx.remote.models.catalog
  h.ctx.remote.models.catalog = () => { calls += 1; return original() }
  await controller.loadCatalog(false)
  assert.equal(calls, 0)
  await controller.loadCatalog(true)
  assert.equal(calls, 1)
  assert.equal(controller.getSnapshot().catalogStatus, 'ready')
})

test('a refused save surfaces an error and the form stays at the Host-accepted value', async () => {
  let refusal = true
  const form = fakeForm({ provider: '', model: '', reasoningEffort: '' }, { refuse: () => refusal })
  const h = clientHarness({ form, catalog: CATALOG })
  const { controller } = h.slotRegistrations[0].opts.inject()
  controller.mount()
  await new Promise(resolve => setTimeout(resolve, 0))

  await controller.selectModel('p1', 'm1')
  assert.equal(controller.getSnapshot().saveError.key, 'error.saveRejected')
  assert.equal(controller.getSnapshot().saving, false)
  assert.equal(controller.getSnapshot().value.provider, '')

  refusal = false
  await controller.selectModel('p1', 'm1')
  assert.equal(controller.getSnapshot().saveError, null)
  assert.equal(controller.getSnapshot().value.model, 'm1')
})

test('catalog is not fetched before the page mounts and invalidations refresh it after mount', async () => {
  let calls = 0
  const h = clientHarness({ catalog: () => { calls += 1; return Promise.resolve({ ok: true, value: CATALOG }) } })
  const { controller } = h.slotRegistrations[0].opts.inject()
  await controller.refreshCatalog()
  assert.equal(calls, 0, 'never-loaded page ignores invalidations')
  controller.mount()
  await new Promise(resolve => setTimeout(resolve, 0))
  assert.equal(calls, 1)
  assert.equal(controller.getSnapshot().catalogStatus, 'ready')
})

test('client bundle has no build-time imports (ships as a prebuilt browser module)', async () => {
  const source = await readFile(new URL('../client.js', import.meta.url), 'utf8')
  assert.ok(source.includes('window.__ModuleLoader__.load'))
  assert.equal(/\bimport\s+[^('"]/.test(source), false)
  assert.equal(/\brequire\((?![^)]*'react'[^)]*\))/.test(source), false)
})
