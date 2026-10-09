export type Environment = 'live' | 'sandbox'

/** Where each environment's API lives. A key only works in its own. */
export const BASE_URLS: Record<Environment, string> = {
  live: 'https://api.lekkin.app',
  sandbox: 'https://api.sandbox.lekkin.app',
}

/** `lk_live_…` is a live key, `lk_test_…` a sandbox key. */
export function environmentForKey(apiKey: string): Environment | undefined {
  if (apiKey.startsWith('lk_live_')) return 'live'
  if (apiKey.startsWith('lk_test_')) return 'sandbox'
  return undefined
}

export interface LekkinOptions {
  /** One of the club's API keys: `lk_live_…` or `lk_test_…`. */
  apiKey: string
  /**
   * Which API to call. Defaults to the one the key belongs to; naming the
   * other is an error, because the API would refuse the key there.
   */
  environment?: Environment
  /** Overrides the environment's URL entirely, e.g. a local API or a test stub. */
  baseUrl?: string
  /** A `fetch` to use instead of the global one. */
  fetch?: typeof fetch
}

/** Decides the base URL once, from the options. */
export function resolveBaseUrl(options: LekkinOptions): string {
  if (!options.apiKey) throw new TypeError('LEKKIN: an apiKey is required')
  if (options.baseUrl) return options.baseUrl.replace(/\/+$/, '')
  const fromKey = environmentForKey(options.apiKey)
  if (options.environment && fromKey && options.environment !== fromKey) {
    throw new TypeError(
      `LEKKIN: this is a ${fromKey} key (${fromKey === 'live' ? 'lk_live_' : 'lk_test_'}…), so it cannot be used in ${options.environment}`,
    )
  }
  const environment = options.environment ?? fromKey
  if (!environment) {
    throw new TypeError('LEKKIN: the key is neither lk_live_… nor lk_test_…; pass `environment` or `baseUrl`')
  }
  return BASE_URLS[environment]
}
