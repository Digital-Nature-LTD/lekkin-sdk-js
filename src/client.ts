import { resolveBaseUrl, type LekkinOptions } from './config.js'
import { LekkinError } from './errors.js'
import { OPERATIONS, type OperationId, type OperationMethods } from './generated/operations.js'
import type { OperationArgs, OperationResult } from './types.js'

/**
 * A client for the LEKKIN public API. Every /v1 operation is a method named by
 * its operationId (`getClub`, `listFixtures`, `bookFacility`, …), and every one of
 * them goes through `call`, the only place a request is built.
 *
 * ```ts
 * const lekkin = new Lekkin({ apiKey: process.env.LEKKIN_API_KEY! })
 * const { items } = await lekkin.listTeams({ clubId })
 * ```
 */
export class Lekkin {
  readonly baseUrl: string
  readonly #apiKey: string
  readonly #fetch: typeof fetch

  constructor(options: LekkinOptions) {
    this.baseUrl = resolveBaseUrl(options)
    this.#apiKey = options.apiKey
    this.#fetch = options.fetch ?? globalThis.fetch
    for (const id of Object.keys(OPERATIONS) as OperationId[]) {
      Object.defineProperty(this, id, {
        value: (args: OperationArgs<typeof id>) => this.call(id, args),
        enumerable: false,
      })
    }
  }

  /** Calls one operation by its operationId. The generated methods are this. */
  async call<K extends OperationId>(operationId: K, args: OperationArgs<K>): Promise<OperationResult<K>> {
    const { method, path } = OPERATIONS[operationId]
    const { body, ...params } = (args ?? {}) as Record<string, unknown> & { body?: unknown }

    const url = new URL(
      this.baseUrl +
        path.replace(/\{([^}]+)\}/g, (_, name: string) => {
          const value = params[name]
          if (value === undefined || value === null || value === '') {
            throw new TypeError(`LEKKIN: ${operationId} needs ${name}`)
          }
          delete params[name]
          return encodeURIComponent(String(value))
        }),
    )
    for (const [name, value] of Object.entries(params)) {
      if (value !== undefined && value !== null) url.searchParams.set(name, String(value))
    }

    const headers: Record<string, string> = {
      Authorization: `Bearer ${this.#apiKey}`,
      Accept: 'application/json',
    }
    if (body !== undefined) headers['Content-Type'] = 'application/json'

    const response = await this.#fetch(url, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    })

    const text = await response.text()
    let parsed: unknown = text
    if (text) {
      try {
        parsed = JSON.parse(text)
      } catch {
        // not JSON: keep the text, for the error if there is one
      }
    } else {
      parsed = undefined
    }

    if (!response.ok) throw new LekkinError(response.status, parsed, response.statusText)
    return parsed as OperationResult<K>
  }
}

// Declaration merging: the methods assigned in the constructor, typed from the spec.
// eslint-disable-next-line @typescript-eslint/no-empty-object-type
export interface Lekkin extends OperationMethods {}
