import type { ApiErrorBody } from './types.js'

/**
 * The API answered with an error status. `status` is the HTTP status, `message`
 * the API's own sentence, and `code` (when present) tells reasons apart, e.g.
 * `not_enabled` on a 403 from a club without API access.
 */
export class LekkinError extends Error {
  readonly status: number
  /** The HTTP reason, e.g. "Conflict". */
  readonly error: string
  readonly code: string | undefined
  /** The parsed response body, or the raw text when it was not JSON. */
  readonly body: unknown

  constructor(status: number, body: unknown, statusText = '') {
    const parsed = isErrorBody(body) ? body : undefined
    super(parsed?.message ?? (statusText || `Request failed with status ${status}`))
    this.name = 'LekkinError'
    this.status = status
    this.error = parsed?.error ?? statusText
    this.code = parsed?.code
    this.body = body
  }
}

function isErrorBody(body: unknown): body is ApiErrorBody {
  return typeof body === 'object' && body !== null && typeof (body as { message?: unknown }).message === 'string'
}
