/**
 * dsh-auto-review-model — Host half.
 *
 * Lets the Auto review requests use a fixed provider / model / reasoning
 * effort chosen under Settings → Auto review. When provider and model are
 * both empty the feature is inactive and review requests keep using the
 * session's own model, exactly like stock Auto review.
 *
 * Implementation: an `llm/stream` waterfall listener. Only requests with
 * `purpose === 'auto-review'` are rewritten; every other model call passes
 * through untouched. The rewritten options object re-enters `llm.stream()`,
 * so the listener sees it again — a WeakSet marks our own rewrite so the
 * second visit simply continues down the waterfall to the adapter.
 *
 * @module dsh-auto-review-model
 */
import z from '@deepseek-ai/schemastery'

const AUTO_REVIEW_PURPOSE = 'auto-review'

export const name = 'auto-review-model'

/** Wait for the LLM runtime so the waterfall listener is installed before use. */
export const inject = ['llm']

/**
 * Live preferences written through Settings → Auto review.
 * Empty strings mean "follow the session" (provider/model) or "model default"
 * (reasoningEffort).
 */
export const Config = z.object({
  provider: z.string().default('').volatile(),
  model: z.string().default('').volatile(),
  reasoningEffort: z.string().default('').volatile(),
})

/** Read one volatile Config field, tolerating both the live getter and a plain value. */
function readText(field) {
  const value = typeof field?.get === 'function' ? field.get() : field
  return typeof value === 'string' ? value.trim() : ''
}

/**
 * Install the Auto review model override.
 * @param ctx - the plugin context (carries `llm` and the waterfall events).
 * @param config - the parsed Config whose volatile fields are live getters.
 */
export function apply(ctx, config) {
  // The browser half owns the settings page; do not let Settings auto-generate
  // a second page for this namespace.
  ctx.inject(['settings'], (child) => {
    child.effect(() => child.settings.configure({ auto: false }, ctx.fiber))
  })

  // Options produced by this plugin that are currently re-entering the stream
  // entry. llm/stream waterfall listeners receive the rewritten call again.
  const ownRewrite = new WeakSet()

  ctx.on('llm/stream', (options, next) => {
    if (options?.purpose !== AUTO_REVIEW_PURPOSE) return next()

    if (ownRewrite.has(options)) {
      ownRewrite.delete(options)
      return next()
    }

    const provider = readText(config?.provider)
    const model = readText(config?.model)
    // Not fully configured: follow the session model (stock behavior).
    if (provider === '' || model === '') return next()

    const reasoningEffort = readText(config?.reasoningEffort)
    const rewritten = { ...options, provider, model }
    if (reasoningEffort === '') delete rewritten.reasoningEffort
    else rewritten.reasoningEffort = reasoningEffort

    ownRewrite.add(rewritten)
    try {
      // Re-enter the public stream entry so adapter selection, capability
      // validation, retry policy and all other middleware see the final route.
      return ctx.llm.stream(rewritten)
    } catch (error) {
      ownRewrite.delete(rewritten)
      throw error
    }
  })
}
