// Turns openapi-typescript's `operations` into the argument and result of each
// generated method. Nothing here names an operation: it all derives from the spec.
import type { components, operations } from './generated/schema.js'

type Op<K extends keyof operations> = operations[K]

type Or<T, Fallback> = [T] extends [never] ? Fallback : T

type PathParams<K extends keyof operations> = Or<
  Op<K>['parameters'] extends { path: infer P } ? P : never,
  unknown
>

type QueryParams<K extends keyof operations> = Or<
  NonNullable<Op<K>['parameters'] extends { query?: infer Q } ? Q : never>,
  unknown
>

type BodyArg<K extends keyof operations> = Op<K> extends {
  requestBody: { content: { 'application/json': infer B } }
}
  ? { body: B }
  : unknown

/**
 * What a method takes: its path and query parameters side by side, and the
 * request body (if it has one) under `body`.
 */
export type OperationArgs<K extends keyof operations> = PathParams<K> & QueryParams<K> & BodyArg<K>

type Json<R> = R extends { content: { 'application/json': infer J } } ? J : undefined

/** What a method resolves to: the body of its success response. */
export type OperationResult<K extends keyof operations> = Op<K>['responses'] extends infer R
  ? R extends { 200: infer S }
    ? Json<S>
    : R extends { 201: infer S }
      ? Json<S>
      : R extends { 204: unknown }
        ? undefined
        : unknown
  : never

/** The JSON body the API sends with every error. */
export type ApiErrorBody = components['schemas']['Error']
