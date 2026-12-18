/**
 * dsh-auto-review-model — browser half.
 *
 * Adds a dedicated Settings section (「自动审查」/ "Auto review") where the
 * review model and its reasoning effort can be chosen. The page edits this
 * bundle's own Host settings namespace through the shared configuration form
 * (`ctx.configForms.get('auto-review-model')`), so every write is validated,
 * revision-fenced and persisted by the Host settings service.
 *
 * The options come from the live model catalog (`ctx.remote.models.catalog()`):
 * every provider group with its available models, and — once a model is
 * pinned — exactly the reasoning-effort levels that model declares.
 *
 * Ships as a prebuilt browser module (no build step): only `react` is
 * required from the loader; every element is built with
 * `React.createElement`.
 */

window.__ModuleLoader__.load({
  id: 'dsh-auto-review-model',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { useEffect, useId, useSyncExternalStore } = React

    /** Host loader entry id — also this page's settings namespace. */
    const PLUGIN_NS = 'auto-review-model'
    /** Locale dictionary namespace. */
    const LOCALE_NS = 'auto-review.model'

    /** Chinese copy; the source of truth for the key set. */
    const zh = {
      'nav': '自动审查',
      'title': '自动审查模型',
      'intro': '自动审查会在审查工具调用前向模型发起额外请求。默认跟随当前会话的模型；你可以在这里固定审查所用的模型与思考强度，只影响自动审查请求，不会改变会话本身的模型。',
      'model.label': '审查模型',
      'model.help': '“跟随会话模型”会随每个会话当前选择的模型变化；固定模型后，所有自动审查请求都会使用这里选择的模型。',
      'model.follow': '跟随会话模型（默认）',
      'model.loading': '正在读取模型列表…',
      'model.empty': '当前没有可选的模型。请先在「模型」设置中添加提供方和模型。',
      'model.unavailable': '（当前不在模型目录中）',
      'model.unavailableWarning': '已保存的审查模型当前不在可用模型目录中（提供方可能已移除，或模型暂时不可用）。自动审查请求仍会使用该配置，但可能失败。',
      'model.partialFailures': '以下提供方的模型列表暂时无法读取：',
      'effort.label': '思考强度',
      'effort.help': '决定审查模型推理时投入的思考强度。可选档位来自所选模型的能力声明。',
      'effort.default': '模型默认',
      'effort.notSupported': '该模型不支持设置思考强度',
      'effort.noOptions': '该模型没有可选的思考强度档位',
      'effort.needsModel': '先固定审查模型，才能选择思考强度',
      'effort.unavailableModel': '所选模型当前不可用，无法读取思考强度档位',
      'effort.invalid': '（不可用）',
      'effort.invalidWarning': '已保存的思考强度不在该模型支持的档位中，自动审查请求可能失败。请重新选择档位或恢复默认。',
      'state.loading': '正在读取设置…',
      'state.unavailable': '设置暂不可用。请确认 dsh-auto-review-model 插件已启用。',
      'state.readOnly': '当前配置层为只读，无法在此修改。',
      'state.summaryFollow': '当前生效：跟随会话模型与模型默认思考强度',
      'state.summaryFixed': '当前生效：固定模型',
      'state.summaryEffort': '思考强度',
      'state.summaryEffortDefault': '模型默认档位',
      'state.saving': '保存中…',
      'actions.reset': '恢复跟随会话',
      'actions.retry': '重新加载模型列表',
      'error.catalog': '模型列表加载失败',
      'error.saveRejected': '保存未被接受，已重新读取当前设置。请重试。',
      'error.saveFailed': '保存失败：',
      'footnote': '设置保存在当前配置档案中，切换后立即对新的自动审查请求生效，无需重启。',
    }

    /** English mirror — must contain every key of {@link zh}. */
    const en = {
      'nav': 'Auto review',
      'title': 'Auto review model',
      'intro': 'Auto review makes an extra model request before reviewing each tool call. By default it follows the current session’s model; you can pin the model and reasoning effort used for review here. This only affects Auto review requests and never changes the session’s own model.',
      'model.label': 'Review model',
      'model.help': '“Follow session model” tracks the model currently selected in each session. Pinning a model sends every Auto review request to the model chosen here.',
      'model.follow': 'Follow session model (default)',
      'model.loading': 'Loading models…',
      'model.empty': 'No models are available. Add a provider and model under Models first.',
      'model.unavailable': ' (not in the current model catalog)',
      'model.unavailableWarning': 'The saved review model is not in the available model catalog right now (its provider may have been removed, or the model is temporarily unavailable). Auto review requests still use this configuration and may fail.',
      'model.partialFailures': 'Model lists could not be loaded for: ',
      'effort.label': 'Reasoning effort',
      'effort.help': 'How much reasoning effort the review model spends. The available levels come from the selected model’s declared capabilities.',
      'effort.default': 'Model default',
      'effort.notSupported': 'This model does not support reasoning effort',
      'effort.noOptions': 'This model exposes no reasoning-effort levels',
      'effort.needsModel': 'Pin a review model first to choose a reasoning effort',
      'effort.unavailableModel': 'The pinned model is unavailable, so its reasoning efforts cannot be read',
      'effort.invalid': ' (unavailable)',
      'effort.invalidWarning': 'The saved reasoning effort is not supported by this model, so Auto review requests may fail. Pick a supported level or restore the default.',
      'state.loading': 'Loading settings…',
      'state.unavailable': 'Settings are unavailable. Check that the dsh-auto-review-model plugin is enabled.',
      'state.readOnly': 'This configuration layer is read-only, so it cannot be edited here.',
      'state.summaryFollow': 'Effective now: following the session model with its default reasoning effort',
      'state.summaryFixed': 'Effective now: pinned model',
      'state.summaryEffort': 'Reasoning effort',
      'state.summaryEffortDefault': 'Model default effort',
      'state.saving': 'Saving…',
      'actions.reset': 'Follow session again',
      'actions.retry': 'Reload model list',
      'error.catalog': 'Failed to load the model list',
      'error.saveRejected': 'The save was not accepted; the current settings were re-read. Please try again.',
      'error.saveFailed': 'Save failed: ',
      'footnote': 'Stored in the active profile. Changes apply to new Auto review requests immediately — no restart needed.',
    }

    const CSS = `
.arx_section { display: flex; flex-direction: column; gap: 24px; max-width: 720px; color: var(--dsw-alias-label-primary); }
.arx_title { margin: 0; font-size: 16px; line-height: 24px; font-weight: 500; color: var(--dsw-alias-label-primary); }
.arx_intro { margin: 0; font-size: 14px; line-height: 22px; color: var(--dsw-alias-label-tertiary); }
.arx_form { display: flex; flex-direction: column; gap: 20px; }
.arx_field { display: flex; flex-direction: column; gap: 6px; }
.arx_label { font-size: 14px; line-height: 22px; font-weight: 500; color: var(--dsw-alias-label-primary); }
.arx_help { margin: 0; font-size: 12px; line-height: 18px; color: var(--dsw-alias-label-tertiary); }
.arx_select { box-sizing: border-box; width: 100%; max-width: 440px; height: 36px; padding: 0 10px; border: 0.5px solid var(--dsw-alias-border-l2); border-radius: var(--dsw-radius-md); background: var(--dsw-alias-bg-module-platform); color: var(--dsw-alias-label-primary); font: inherit; font-size: 14px; line-height: 22px; cursor: pointer; }
.arx_select:hover:not(:disabled) { background: var(--dsw-alias-interactive-bg-hover); }
.arx_select:focus-visible { outline: 2px solid var(--dsw-alias-state-business-primary); outline-offset: 1px; }
.arx_select:disabled { cursor: default; opacity: 0.6; color: var(--dsw-alias-label-tertiary); }
.arx_select option, .arx_select optgroup { background: var(--dsw-alias-bg-module-platform); color: var(--dsw-alias-label-primary); }
.arx_summary { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 8px; padding: 10px 12px; border-radius: var(--dsw-radius-md); background: var(--dsw-alias-bg-module-platform); font-size: 12px; line-height: 18px; color: var(--dsw-alias-label-secondary); }
.arx_dot { flex: none; width: 7px; height: 7px; border-radius: 50%; background: var(--dsw-alias-state-business-primary); }
.arx_summaryText { flex: 1; min-width: 0; }
.arx_saving { flex: none; color: var(--dsw-alias-label-tertiary); }
.arx_note { margin: 0; font-size: 12px; line-height: 18px; color: var(--dsw-alias-label-tertiary); }
.arx_warning { margin: 0; font-size: 12px; line-height: 18px; color: var(--dsw-alias-state-warn-label); }
.arx_error { margin: 0; font-size: 12px; line-height: 18px; color: var(--dsw-alias-state-error-primary); }
.arx_errorRow { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 12px; }
.arx_errorRow .arx_error { flex: 1; min-width: 180px; }
.arx_actions { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
.arx_button { height: 32px; padding: 0 14px; border: 0.5px solid var(--dsw-alias-border-l2); border-radius: var(--dsw-radius-sm); background: var(--dsw-alias-bg-module-platform); color: var(--dsw-alias-label-primary); font: inherit; font-size: 13px; line-height: 20px; cursor: pointer; }
.arx_button:hover:not(:disabled) { background: var(--dsw-alias-interactive-bg-hover); }
.arx_button:focus-visible { outline: 2px solid var(--dsw-alias-state-business-primary); outline-offset: 1px; }
.arx_button:disabled { opacity: 0.5; cursor: default; }
.arx_footnote { margin: 0; padding-top: 4px; font-size: 12px; line-height: 18px; color: var(--dsw-alias-label-tertiary); }
`

    /** Inject the plugin stylesheet once. */
    function installStyle() {
      if (typeof document === 'undefined') return
      if (document.querySelector(`style[data-plugin-css="${LOCALE_NS}"]`) !== null) return
      const tag = document.createElement('style')
      tag.dataset.plugin = 'dsh-auto-review-model'
      tag.dataset.pluginCss = LOCALE_NS
      tag.textContent = CSS
      document.head.appendChild(tag)
    }

    /** @returns the string itself, or '' for any non-string. */
    function cleanText(value) {
      return typeof value === 'string' ? value : ''
    }

    /** Project the settings section onto the three override fields. */
    function normalizeValue(value) {
      if (value === null || typeof value !== 'object') {
        return { provider: '', model: '', reasoningEffort: '' }
      }
      return {
        provider: cleanText(value.provider),
        model: cleanText(value.model),
        reasoningEffort: cleanText(value.reasoningEffort),
      }
    }

    /** Stable option value for one catalog model (ids may contain any character). */
    function modelKey(provider, model) {
      return JSON.stringify([provider, model])
    }

    /** Look up one exact model route in the catalog. */
    function findModel(catalog, provider, model) {
      if (catalog === null || catalog === undefined) return undefined
      if (!Array.isArray(catalog.groups)) return undefined
      for (const group of catalog.groups) {
        if (group === null || group === undefined || group.id !== provider) continue
        if (!Array.isArray(group.models)) return undefined
        return group.models.find(item => item !== null && item !== undefined && item.id === model)
      }
      return undefined
    }

    /** Human-facing provider name, falling back to the raw provider id. */
    function providerLabel(catalog, provider) {
      if (catalog !== null && catalog !== undefined && Array.isArray(catalog.groups)) {
        const group = catalog.groups.find(item => item !== null && item !== undefined && item.id === provider)
        if (group !== undefined && typeof group.name === 'string' && group.name !== '') return group.name
      }
      return provider
    }

    /**
     * Page state owner: mirrors the Host config form, lazily loads the model
     * catalog, and serializes all writes through the shared form.
     * @param ctx - the client plugin context.
     */
    function createController(ctx) {
      const form = ctx.configForms.get(PLUGIN_NS)
      const listeners = new Set()
      let catalog = null
      let catalogStatus = 'idle'
      let catalogError = null
      let catalogPromise = null
      let saving = false
      let saveError = null
      let disposed = false
      let snapshot = null

      const build = () => {
        const formState = form.getSnapshot()
        return {
          settingsStatus: formState.status,
          writable: formState.writable === true,
          value: normalizeValue(formState.value),
          catalog,
          catalogStatus,
          catalogError,
          saving,
          saveError,
        }
      }

      const publish = () => {
        if (disposed) return
        snapshot = build()
        for (const listener of [...listeners]) {
          try {
            listener()
          } catch {
            // One broken consumer must not prevent the others from updating.
          }
        }
      }

      snapshot = build()
      const unsubscribeForm = form.subscribe(() => { publish() })

      /**
       * Read the live model catalog once. A forced reload keeps the previous
       * options visible until the new answer arrives.
       */
      const loadCatalog = (force) => {
        if (disposed) return Promise.resolve()
        if (catalogPromise !== null) return catalogPromise
        if (!force && catalogStatus === 'ready') return Promise.resolve()
        catalogStatus = 'loading'
        catalogError = null
        publish()
        catalogPromise = Promise.resolve()
          .then(() => {
            const models = ctx.remote?.models
            if (models === undefined || typeof models.catalog !== 'function') {
              throw new Error('the models namespace is unavailable')
            }
            return models.catalog()
          })
          .then((response) => {
            if (disposed) return
            if (response === null || response === undefined || response.ok !== true) {
              const failure = response?.error
              throw new Error(failure !== null && failure !== undefined && typeof failure.message === 'string' ? failure.message : 'model catalog unavailable')
            }
            catalog = response.value
            catalogStatus = 'ready'
            catalogError = null
          })
          .catch((error) => {
            if (disposed) return
            catalogStatus = 'error'
            catalogError = error instanceof Error ? error.message : String(error)
          })
          .finally(() => {
            catalogPromise = null
            publish()
          })
        return catalogPromise
      }

      /** Reload only after this page has loaded once (or after a failure). */
      const refreshCatalog = () => {
        if (disposed) return Promise.resolve()
        if (catalogStatus === 'idle') return Promise.resolve()
        return loadCatalog(true)
      }

      /** Apply one atomic namespace mutation through the shared form queue. */
      const commit = async (ops) => {
        if (disposed || saving) return
        saving = true
        saveError = null
        publish()
        try {
          const accepted = await form.mutate(ops)
          if (!accepted) saveError = { key: 'error.saveRejected' }
        } catch (error) {
          saveError = {
            key: 'error.saveFailed',
            detail: error instanceof Error ? error.message : String(error),
          }
        } finally {
          saving = false
          publish()
        }
      }

      /**
       * Pin a model, or return to follow-session mode with ('', '').
       * The previous effort is kept only when the newly chosen model
       * declares that exact level; otherwise it falls back to model default.
       */
      const selectModel = (provider, model) => {
        const current = normalizeValue(form.getSnapshot().value)
        const fixedNext = provider !== '' && model !== ''
        let effort = fixedNext ? current.reasoningEffort : ''
        if (fixedNext) {
          const info = findModel(catalog, provider, model)
          const efforts = Array.isArray(info?.reasoning?.efforts) ? info.reasoning.efforts : []
          if (!efforts.some(item => item !== null && item !== undefined && item.id === effort)) effort = ''
        }
        if (provider === current.provider && model === current.model && effort === current.reasoningEffort) {
          return Promise.resolve()
        }
        return commit([
          { op: 'set', path: ['provider'], value: provider },
          { op: 'set', path: ['model'], value: model },
          { op: 'set', path: ['reasoningEffort'], value: effort },
        ])
      }

      /** Choose one reasoning-effort level of the pinned model ('' = model default). */
      const selectEffort = (effort) => {
        const current = normalizeValue(form.getSnapshot().value)
        if (current.provider === '' || current.model === '') return Promise.resolve()
        if (effort === current.reasoningEffort) return Promise.resolve()
        return commit([{ op: 'set', path: ['reasoningEffort'], value: effort }])
      }

      /** Clear all overrides so review follows each session's model again. */
      const reset = () => {
        const current = normalizeValue(form.getSnapshot().value)
        if (current.provider === '' && current.model === '' && current.reasoningEffort === '') return Promise.resolve()
        return commit([
          { op: 'set', path: ['provider'], value: '' },
          { op: 'set', path: ['model'], value: '' },
          { op: 'set', path: ['reasoningEffort'], value: '' },
        ])
      }

      return {
        getSnapshot: () => snapshot,
        subscribe: (listener) => {
          listeners.add(listener)
          return () => { listeners.delete(listener) }
        },
        mount: () => { void loadCatalog(false) },
        loadCatalog,
        refreshCatalog,
        selectModel,
        selectEffort,
        reset,
        dispose: () => {
          disposed = true
          unsubscribeForm()
          listeners.clear()
        },
      }
    }

    /**
     * The Auto review settings section. Props are injected by the slot:
     * `controller` from this plugin and the locale-bound `t`.
     */
    function AutoReviewModelSection(props) {
      const controller = props.controller
      const t = typeof props.t === 'function' ? props.t : (key) => key
      const state = useSyncExternalStore(controller.subscribe, controller.getSnapshot)
      const titleId = useId()
      const modelId = useId()
      const effortId = useId()

      useEffect(() => { controller.mount() }, [controller])

      const value = state.value
      const catalog = state.catalog
      const fixed = value.provider !== '' && value.model !== ''
      const busy = state.saving
      const editable = state.writable && !busy && state.settingsStatus === 'ready'

      const model = fixed ? findModel(catalog, value.provider, value.model) : undefined
      const modelKnown = model !== undefined
      const reasoning = modelKnown ? model.reasoning : undefined
      const efforts = reasoning !== null && reasoning !== undefined && Array.isArray(reasoning.efforts)
        ? reasoning.efforts.filter(item => item !== null && item !== undefined)
        : []
      const effortInvalid = fixed && modelKnown
        && value.reasoningEffort !== ''
        && !efforts.some(item => item.id === value.reasoningEffort)

      const defaultEffort = reasoning?.defaultEffort !== undefined
        ? efforts.find(item => item.id === reasoning.defaultEffort)
        : undefined
      const defaultEffortLabel = defaultEffort !== undefined
        ? `${t('effort.default')} · ${defaultEffort.name}`
        : t('effort.default')
      const activeEffort = efforts.find(item => item.id === (value.reasoningEffort !== '' ? value.reasoningEffort : reasoning?.defaultEffort))
      const effortDescription = !effortInvalid && activeEffort !== undefined && typeof activeEffort.description === 'string' && activeEffort.description !== ''
        ? activeEffort.description
        : null

      const groups = catalog !== null && catalog !== undefined && Array.isArray(catalog.groups) ? catalog.groups : []
      const failures = catalog !== null && catalog !== undefined && Array.isArray(catalog.failures) ? catalog.failures : []
      const hasModels = groups.some(group => Array.isArray(group.models) && group.models.length > 0)
      const catalogLoading = state.catalogStatus === 'idle' || state.catalogStatus === 'loading'

      const onModelChange = (event) => {
        const raw = event.target.value
        if (raw === '') {
          void controller.selectModel('', '')
          return
        }
        try {
          const parsed = JSON.parse(raw)
          if (Array.isArray(parsed) && typeof parsed[0] === 'string' && typeof parsed[1] === 'string') {
            void controller.selectModel(parsed[0], parsed[1])
          }
        } catch {
          // Ignore a value that is not one of our encoded model options.
        }
      }
      const onEffortChange = (event) => { void controller.selectEffort(event.target.value) }
      const retryCatalog = () => { void controller.loadCatalog(true) }
      const resetSelection = () => { void controller.reset() }

      const children = [
        h('h2', { key: 'title', id: titleId, className: 'arx_title' }, t('title')),
        h('p', { key: 'intro', className: 'arx_intro' }, t('intro')),
      ]

      if (state.settingsStatus === 'unavailable') {
        children.push(h('p', { key: 'unavailable', className: 'arx_note', role: 'status' }, t('state.unavailable')))
        return h('section', { className: 'arx_section', 'aria-labelledby': titleId }, children)
      }
      if (state.settingsStatus !== 'ready') {
        children.push(h('p', { key: 'settings-loading', className: 'arx_note', role: 'status' }, t('state.loading')))
        return h('section', { className: 'arx_section', 'aria-labelledby': titleId }, children)
      }

      // ---- Effective summary ------------------------------------------------
      let summaryText
      if (!fixed) {
        summaryText = t('state.summaryFollow')
      } else {
        const shownModel = modelKnown ? model.name : value.model
        summaryText = `${t('state.summaryFixed')} ${providerLabel(catalog, value.provider)} / ${shownModel}`
        const chosen = efforts.find(item => item.id === value.reasoningEffort)
        if (value.reasoningEffort !== '') {
          const markInvalid = effortInvalid || (!modelKnown && efforts.length === 0)
          summaryText += ` · ${t('state.summaryEffort')} ${chosen !== undefined ? chosen.name : value.reasoningEffort}${markInvalid ? t('effort.invalid') : ''}`
        } else if (efforts.length > 0) {
          summaryText += ` · ${t('state.summaryEffort')} ${defaultEffort !== undefined ? defaultEffort.name : t('state.summaryEffortDefault')}`
        }
      }

      children.push(h('div', { key: 'summary', className: 'arx_summary', role: 'status', 'aria-live': 'polite' },
        h('span', { className: 'arx_dot', 'aria-hidden': 'true' }),
        h('span', { className: 'arx_summaryText' }, summaryText),
        busy ? h('span', { className: 'arx_saving' }, t('state.saving')) : null,
      ))

      if (!state.writable) {
        children.push(h('p', { key: 'readonly', className: 'arx_note', role: 'status' }, t('state.readOnly')))
      }

      // ---- Review model -----------------------------------------------------
      const modelSelectValue = fixed ? modelKey(value.provider, value.model) : ''
      const modelOptions = [
        h('option', { key: 'follow', value: '' }, t('model.follow')),
      ]
      if (fixed && !modelKnown) {
        modelOptions.push(h('option', { key: 'unavailable-model', value: modelSelectValue, disabled: true },
          `${value.provider} / ${value.model}${t('model.unavailable')}`))
      }
      for (const group of groups) {
        if (group === null || group === undefined) continue
        const models = Array.isArray(group.models) ? group.models.filter(item => item !== null && item !== undefined) : []
        if (models.length === 0) continue
        modelOptions.push(h('optgroup', { key: group.id, label: typeof group.name === 'string' && group.name !== '' ? group.name : group.id },
          models.map(item => h('option', {
            key: item.id,
            value: modelKey(group.id, item.id),
            title: typeof item.description === 'string' && item.description !== '' ? item.description : undefined,
          }, typeof item.name === 'string' && item.name !== '' ? item.name : item.id))))
      }

      const modelFieldChildren = [
        h('label', { key: 'label', className: 'arx_label', htmlFor: modelId }, t('model.label')),
        h('p', { key: 'help', id: `${modelId}-help`, className: 'arx_help' }, t('model.help')),
        h('select', {
          key: 'select',
          id: modelId,
          className: 'arx_select',
          value: modelSelectValue,
          onChange: onModelChange,
          disabled: !editable,
          'aria-describedby': `${modelId}-help`,
          'aria-busy': busy ? 'true' : undefined,
        }, modelOptions),
      ]

      if (state.catalogStatus === 'error') {
        const detail = typeof state.catalogError === 'string' && state.catalogError !== '' ? `: ${state.catalogError}` : ''
        modelFieldChildren.push(h('div', { key: 'catalog-error', className: 'arx_errorRow' },
          h('p', { className: 'arx_error', role: 'alert' }, `${t('error.catalog')}${detail}`),
          h('button', {
            type: 'button',
            className: 'arx_button',
            disabled: state.catalogStatus === 'loading',
            onClick: retryCatalog,
          }, t('actions.retry')),
        ))
      }
      if (catalog === null && catalogLoading) {
        modelFieldChildren.push(h('p', { key: 'catalog-loading', className: 'arx_note', role: 'status' }, t('model.loading')))
      }
      if (catalog !== null && catalog !== undefined && state.catalogStatus === 'ready' && !hasModels) {
        modelFieldChildren.push(h('p', { key: 'catalog-empty', className: 'arx_note' }, t('model.empty')))
      }
      if (failures.length > 0) {
        const names = failures.map(item => (item !== null && item !== undefined && typeof item.name === 'string' && item.name !== '' ? item.name : String(item?.id ?? ''))).filter(name => name !== '')
        if (names.length > 0) {
          modelFieldChildren.push(h('p', { key: 'catalog-failures', className: 'arx_warning' }, `${t('model.partialFailures')}${names.join(', ')}`))
        }
      }
      if (fixed && !modelKnown && catalog !== null && catalog !== undefined) {
        modelFieldChildren.push(h('p', { key: 'model-unavailable-warning', className: 'arx_warning', role: 'alert' }, t('model.unavailableWarning')))
      }

      children.push(h('div', { key: 'model-field', className: 'arx_field' }, modelFieldChildren))

      // ---- Reasoning effort -------------------------------------------------
      let effortDisabled = !editable
      let effortSelectValue = ''
      const effortOptions = []
      if (!fixed) {
        effortDisabled = true
        effortOptions.push(h('option', { key: 'needs-model', value: '' }, t('effort.needsModel')))
      } else if (!modelKnown) {
        effortDisabled = true
        effortOptions.push(h('option', { key: 'unavailable-model', value: '' }, t('effort.unavailableModel')))
      } else if (reasoning === null || reasoning === undefined) {
        effortDisabled = true
        effortOptions.push(h('option', { key: 'not-supported', value: '' }, t('effort.notSupported')))
      } else if (efforts.length === 0) {
        effortDisabled = true
        effortOptions.push(h('option', { key: 'no-options', value: '' }, t('effort.noOptions')))
      } else {
        effortSelectValue = value.reasoningEffort
        effortOptions.push(h('option', { key: 'default', value: '' }, defaultEffortLabel))
        if (value.reasoningEffort !== '' && !efforts.some(item => item.id === value.reasoningEffort)) {
          effortOptions.push(h('option', { key: 'invalid', value: value.reasoningEffort, disabled: true },
            `${value.reasoningEffort}${t('effort.invalid')}`))
        }
        for (const item of efforts) {
          effortOptions.push(h('option', {
            key: item.id,
            value: item.id,
            title: typeof item.description === 'string' && item.description !== '' ? item.description : undefined,
          }, typeof item.name === 'string' && item.name !== '' ? item.name : item.id))
        }
      }

      const effortDescribedBy = effortDescription !== null
        ? `${effortId}-help ${effortId}-desc`
        : `${effortId}-help`
      const effortFieldChildren = [
        h('label', { key: 'label', className: 'arx_label', htmlFor: effortId }, t('effort.label')),
        h('p', { key: 'help', id: `${effortId}-help`, className: 'arx_help' }, t('effort.help')),
        h('select', {
          key: 'select',
          id: effortId,
          className: 'arx_select',
          value: effortSelectValue,
          onChange: onEffortChange,
          disabled: effortDisabled,
          'aria-describedby': effortDescribedBy,
          'aria-busy': busy ? 'true' : undefined,
        }, effortOptions),
      ]
      if (effortInvalid) {
        effortFieldChildren.push(h('p', { key: 'effort-warning', className: 'arx_warning', role: 'alert' }, t('effort.invalidWarning')))
      } else if (effortDescription !== null) {
        effortFieldChildren.push(h('p', { key: 'effort-description', id: `${effortId}-desc`, className: 'arx_note' }, effortDescription))
      }
      children.push(h('div', { key: 'effort-field', className: 'arx_field' }, effortFieldChildren))

      // ---- Actions ----------------------------------------------------------
      const actionButtons = []
      if (fixed || value.reasoningEffort !== '') {
        actionButtons.push(h('button', {
          key: 'reset',
          type: 'button',
          className: 'arx_button',
          disabled: !editable,
          onClick: resetSelection,
        }, t('actions.reset')))
      }
      if (actionButtons.length > 0) {
        children.push(h('div', { key: 'actions', className: 'arx_actions' }, actionButtons))
      }

      if (state.saveError !== null) {
        const detail = typeof state.saveError.detail === 'string' && state.saveError.detail !== ''
          ? ` ${state.saveError.detail}`
          : ''
        children.push(h('p', { key: 'save-error', className: 'arx_error', role: 'alert' }, `${t(state.saveError.key)}${detail}`))
      }

      children.push(h('p', { key: 'footnote', className: 'arx_footnote' }, t('footnote')))

      return h('section', { className: 'arx_section', 'aria-labelledby': titleId }, children)
    }

    return {
      inject: ['slots', 'locale', 'remote', 'remote.models', 'configForms'],
      apply(ctx) {
        installStyle()
        ctx.effect(() => ctx.locale.register(LOCALE_NS, { zh, en }), 'auto-review-model: dictionaries')
        const t = ctx.locale.bind(LOCALE_NS)
        const controller = createController(ctx)

        ctx.effect(() => {
          const onSettingsUpdated = (ns) => {
            // Our own writes never change the provider/model catalog.
            if (ns === PLUGIN_NS) return
            void controller.refreshCatalog()
          }
          const refresh = () => { void controller.refreshCatalog() }
          const disposers = [
            ctx.remote.$on('settings/document-updated', onSettingsUpdated),
            ctx.remote.$on('credentials/record-updated', refresh),
            ctx.remote.$on('credentials/reference-updated', refresh),
            ctx.remote.$on('llm/adapters-updated', refresh),
            ctx.on('connection/reset', refresh),
          ]
          return () => {
            for (const dispose of disposers) {
              try { dispose() } catch { /* teardown is best effort */ }
            }
            controller.dispose()
          }
        }, 'auto-review-model: catalog invalidations')

        const injected = () => ({ controller, t })
        ctx.slots.inject('settings.section', () => ctx.slots.register({
          name: 'settings.section',
          id: 'auto-review-model',
          order: 15,
          label: () => t('nav'),
          locale: LOCALE_NS,
          inject: injected,
        }, AutoReviewModelSection))
      },
    }
  },
})
