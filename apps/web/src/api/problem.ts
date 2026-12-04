import type { components } from './schema.gen'

/** RFC 9457 problem details, as the backend sends them. */
export type Problem = components['schemas']['Problem']

const PROBLEM_BASE = 'https://unwrapped.sitcon.org/problems/'

/** Problem types the client makes up itself, when there is no server answer to parse. */
export const CLIENT_PROBLEM = {
  /** fetch rejected: offline, DNS, CORS refused. */
  network: `${PROBLEM_BASE}client-network`,
  /** The request ran past its timeout. */
  timeout: `${PROBLEM_BASE}client-timeout`,
  /** The server answered an error without a problem+json body. */
  unknown: 'about:blank',
} as const

/** Every failed API call rejects with this; branch on `problem.type`, never on `title`. */
export class ApiError extends Error {
  readonly problem: Problem

  constructor(problem: Problem) {
    super(`${problem.status} ${problem.title}`)
    this.name = 'ApiError'
    this.problem = problem
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** Keep only the problem fields we know, with the right types; drop everything else. */
function sanitize(body: Record<string, unknown>, status: number): Problem {
  const problem: Problem = {
    type: typeof body.type === 'string' ? body.type : CLIENT_PROBLEM.unknown,
    title: typeof body.title === 'string' ? body.title : '',
    status: typeof body.status === 'number' ? body.status : status,
  }
  if (typeof body.detail === 'string') problem.detail = body.detail
  if (typeof body.instance === 'string') problem.instance = body.instance
  if (typeof body.request_id === 'string') problem.request_id = body.request_id
  if (Array.isArray(body.errors)) {
    problem.errors = body.errors
      .filter(isRecord)
      .filter((e) => typeof e.pointer === 'string' && typeof e.detail === 'string')
      .map((e) => ({ pointer: e.pointer as string, detail: e.detail as string }))
  }
  return problem
}

/**
 * Turn an error response into a Problem. `body` is what openapi-fetch parsed (JSON object, or
 * the raw text when it was not JSON). Non-problem bodies still yield a Problem with the status.
 */
export function toProblem(response: Response, body: unknown): Problem {
  const requestId = response.headers.get('x-request-id') ?? undefined
  const problem = isRecord(body)
    ? sanitize(body, response.status)
    : { type: CLIENT_PROBLEM.unknown, title: response.statusText, status: response.status }
  if (problem.request_id === undefined && requestId !== undefined) problem.request_id = requestId
  return problem
}

/** Problem for a request that never got an answer. */
export function transportProblem(cause: unknown): Problem {
  const timedOut =
    typeof cause === 'object' &&
    cause !== null &&
    (cause as { name?: unknown }).name === 'TimeoutError'
  return timedOut
    ? { type: CLIENT_PROBLEM.timeout, title: 'Request timed out', status: 0 }
    : { type: CLIENT_PROBLEM.network, title: 'Network error', status: 0 }
}
