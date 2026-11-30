/**
 * Typed assessment service client (rule 22).
 *
 * The real client wraps fetch with the intelligence base URL, the Supabase
 * bearer token, a timeout, and one retry for retryable failures. Tests inject
 * a narrow `AssessmentFetchLike` double; error normalization is centralized
 * here so hooks and pages never see raw AbortError/TypeError values.
 */

import { AssessmentServiceError } from './types'
import type {
  AdaptiveRecommendation,
  Assessment,
  AsyncJob,
  AttemptCreated,
  AttemptRecord,
  AttemptSubmitInput,
  GenerationRequest,
  LoopDecision,
  LoopDecisionInput,
  MasteryProjection,
} from './types'
import type { FeedbackCopy, FeedbackCopyInput } from '../roadmap/feedback/types'

export interface AssessmentFetchLike {
  fetchJson(path: string, init?: RequestInit): Promise<unknown>
}

export interface AssessmentClientLike {
  generateAssessment(input: GenerationRequest): Promise<AsyncJob>
  getAssessment(assessmentId: string): Promise<Assessment>
  getJob(jobId: string): Promise<AsyncJob>
  regenerateAssessment(assessmentId: string): Promise<AsyncJob>
  /** Owner-scoped deletion job; the second open job answers `conflict`. */
  deleteAssessment(assessmentId: string): Promise<AsyncJob>
  submitAssessmentAttempt(
    assessmentId: string,
    questionId: string,
    input: AttemptSubmitInput,
  ): Promise<AttemptCreated>
  listAssessmentAttempts(assessmentId: string): Promise<AttemptRecord[]>
  /** Rebuildable mastery projections from the owner's durable grades (#43). */
  getMastery(materialId?: string, skillTag?: string): Promise<MasteryProjection[]>
  /**
   * Server-computed one-band recommendations over the same projections
   * (#49 Slice 5). Authoritative online; callers fall back to local
   * `recommendBand` when it throws.
   */
  getRecommendations(
    materialId?: string,
    skillTag?: string,
    currentBand?: number,
  ): Promise<AdaptiveRecommendation[]>
  /** LLM learner-feedback copy for owned materials in the updated state (#68). */
  getFeedbackCopy(input: FeedbackCopyInput, materialIds: string[]): Promise<FeedbackCopy>
  /** Advisory Jev loop verdict for owned materials in the updated state (#49). */
  getLoopDecision(input: LoopDecisionInput): Promise<LoopDecision>
  /** AttemptTransport view (attemptFlow's DI seam) — same calls, fewer args. */
  readonly transport: {
    submitAttempt(
      assessmentId: string,
      questionId: string,
      input: Omit<AttemptSubmitInput, 'questionId'>,
    ): Promise<AttemptCreated>
    listAttempts(assessmentId: string): Promise<AttemptRecord[]>
  }
}

const TIMEOUT_MS = 15000
const MAX_RETRIES = 1

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function retryAfterSeconds(response: Response): number | undefined {
  const raw = response.headers.get('retry-after')
  if (!raw) return undefined
  const seconds = Number(raw)
  return Number.isFinite(seconds) && seconds > 0 ? seconds : undefined
}

function isAbortError(err: unknown): boolean {
  return Boolean(err && typeof err === 'object' && 'name' in err && err.name === 'AbortError')
}

async function errorBody(response: Response): Promise<{ code?: string; message?: string }> {
  try {
    const body = (await response.json()) as { code?: unknown; message?: unknown }
    return {
      code: typeof body.code === 'string' ? body.code : undefined,
      message: typeof body.message === 'string' ? body.message : undefined,
    }
  } catch {
    return {}
  }
}

export function normalizeAssessmentError(err: unknown, requestId?: string): AssessmentServiceError {
  if (err instanceof AssessmentServiceError) {
    return err.requestId || !requestId
      ? err
      : new AssessmentServiceError(
          err.code,
          err.message,
          err.retryable,
          err.retryAfterSeconds,
          requestId,
        )
  }
  if (err instanceof TypeError) {
    return new AssessmentServiceError(
      'network',
      'assessment request failed',
      true,
      undefined,
      requestId,
    )
  }
  if (isAbortError(err)) {
    return new AssessmentServiceError(
      'timeout',
      'assessment request timed out',
      true,
      undefined,
      requestId,
    )
  }
  if (err instanceof Error) {
    return new AssessmentServiceError(
      'unknown',
      err.message || 'assessment request failed',
      false,
      undefined,
      requestId,
    )
  }
  return new AssessmentServiceError(
    'unknown',
    'assessment request failed',
    false,
    undefined,
    requestId,
  )
}

/**
 * Default fetch-like: base URL from VITE_INTELLIGENCE_URL, bearer auth, one
 * retry on 5xx/network/timeout with backoff (rule 22), typed errors.
 */
export class HttpAssessmentFetch implements AssessmentFetchLike {
  constructor(
    private readonly tokenProvider: () => Promise<string | null>,
    private readonly baseUrl: string = (import.meta.env as { VITE_INTELLIGENCE_URL?: string })
      .VITE_INTELLIGENCE_URL ?? 'http://localhost:8000',
  ) {}

  async fetchJson(path: string, init: RequestInit = {}): Promise<unknown> {
    // One id per logical call (POST callers mint it; GETs get one here),
    // reused across retry attempts so backend lines join.
    const requestId =
      (init.headers as Record<string, string> | undefined)?.['X-Request-ID'] ?? crypto.randomUUID()
    // ponytail: POST callers pass their own X-Request-ID + Idempotency-Key;
    // fetchJson only fills the header for callers that did not (GETs).
    let lastError: unknown
    for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
      const controller = new AbortController()
      const timer = setTimeout(() => controller.abort(), TIMEOUT_MS)
      try {
        const token = await this.tokenProvider()
        const headers: Record<string, string> = {
          ...(init.headers as Record<string, string> | undefined),
          'X-Request-ID': requestId,
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        }
        const response = await fetch(`${this.baseUrl}${path}`, {
          ...init,
          headers,
          signal: controller.signal,
        })
        if (response.status === 401) {
          throw new AssessmentServiceError(
            'unauthorized',
            'not signed in',
            false,
            undefined,
            requestId,
          )
        }
        if (response.status === 404) {
          // 404 is a resolved "gone" for every resource this client reads
          // (assessment delete flow: the row is gone, never resurrect).
          const body = await errorBody(response)
          throw new AssessmentServiceError(
            'not_found',
            body.message ?? 'resource not found',
            false,
            undefined,
            requestId,
          )
        }
        if (response.status === 409) {
          // serialization maps validation_failed to 409 too; distinguish the
          // two 409 meanings by the body code.
          const body = await errorBody(response)
          if (body.code === 'validation_failed') {
            throw new AssessmentServiceError(
              'validation',
              'material is not ready for generation',
              false,
              undefined,
              requestId,
            )
          }
          throw new AssessmentServiceError(
            'conflict',
            body.message ?? 'assessment already exists',
            false,
            undefined,
            requestId,
          )
        }
        if (response.status === 429) {
          throw new AssessmentServiceError(
            'quota_exhausted',
            'generation quota exhausted',
            false,
            retryAfterSeconds(response),
            requestId,
          )
        }
        if (response.status >= 500) {
          throw new AssessmentServiceError(
            'service',
            `intelligence service failed (${response.status})`,
            true,
            undefined,
            requestId,
          )
        }
        if (!response.ok) {
          throw new AssessmentServiceError(
            'service',
            `assessment request failed (${response.status})`,
            false,
            undefined,
            requestId,
          )
        }
        return await response.json()
      } catch (err) {
        lastError = err
        if (err instanceof AssessmentServiceError) {
          if (!err.retryable || attempt >= MAX_RETRIES) throw err
        } else if (!isAbortError(err) && !(err instanceof TypeError)) {
          throw normalizeAssessmentError(err, requestId)
        }
        if (attempt < MAX_RETRIES) {
          await wait(250 * 2 ** attempt)
          continue
        }
      } finally {
        clearTimeout(timer)
      }
    }
    throw normalizeAssessmentError(lastError, requestId)
  }
}

export class AssessmentClient implements AssessmentClientLike {
  constructor(private readonly fetchLike: AssessmentFetchLike) {}

  private async run<T>(operation: () => Promise<T>): Promise<T> {
    try {
      return await operation()
    } catch (err) {
      throw normalizeAssessmentError(err)
    }
  }

  /**
   * One logical POST: fresh X-Request-ID + Idempotency-Key per call, body
   * only when the route takes one. Errors normalize through `run`.
   */
  private post<T>(path: string, body?: unknown): Promise<T> {
    return this.run(async () => {
      const payload = await this.fetchLike.fetchJson(path, {
        method: 'POST',
        headers: {
          'X-Request-ID': crypto.randomUUID(),
          'Idempotency-Key': crypto.randomUUID(),
          ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
        },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      })
      return payload as T
    })
  }

  generateAssessment(input: GenerationRequest): Promise<AsyncJob> {
    return this.post('/v1/assessments/generate', input)
  }

  getAssessment(assessmentId: string): Promise<Assessment> {
    return this.run(async () => {
      const payload = await this.fetchLike.fetchJson(`/v1/assessments/${assessmentId}`)
      return payload as Assessment
    })
  }

  getJob(jobId: string): Promise<AsyncJob> {
    return this.run(async () => {
      const payload = await this.fetchLike.fetchJson(`/v1/jobs/${jobId}`)
      return payload as AsyncJob
    })
  }

  /**
   * Re-enqueue generation for an assessment stuck `generating` (practice-run
   * retry: the run pointer keeps the assessment id, so the same id re-queues).
   */
  regenerateAssessment(assessmentId: string): Promise<AsyncJob> {
    return this.post(`/v1/assessments/${assessmentId}/regenerate`)
  }

  /**
   * Enqueue an owner-scoped deletion job (202 + AsyncJob). The service-role
   * worker removes the assessment and its cascades; a second confirm while the
   * first job is open answers `conflict`.
   */
  deleteAssessment(assessmentId: string): Promise<AsyncJob> {
    return this.post(`/v1/assessments/${assessmentId}/delete`)
  }

  submitAssessmentAttempt(
    assessmentId: string,
    questionId: string,
    input: AttemptSubmitInput,
  ): Promise<AttemptCreated> {
    return this.post(`/v1/assessments/${assessmentId}/questions/${questionId}/attempts`, input)
  }

  listAssessmentAttempts(assessmentId: string): Promise<AttemptRecord[]> {
    return this.run(async () => {
      const payload = await this.fetchLike.fetchJson(`/v1/assessments/${assessmentId}/attempts`)
      return payload as AttemptRecord[]
    })
  }

  getMastery(materialId?: string, skillTag?: string): Promise<MasteryProjection[]> {
    return this.run(async () => {
      const params = new URLSearchParams()
      if (materialId) params.set('materialId', materialId)
      if (skillTag) params.set('skillTag', skillTag)
      const query = params.toString()
      const payload = await this.fetchLike.fetchJson(`/v1/mastery${query ? `?${query}` : ''}`)
      return payload as MasteryProjection[]
    })
  }

  getRecommendations(
    materialId?: string,
    skillTag?: string,
    currentBand?: number,
  ): Promise<AdaptiveRecommendation[]> {
    return this.run(async () => {
      const params = new URLSearchParams()
      if (materialId) params.set('materialId', materialId)
      if (skillTag) params.set('skillTag', skillTag)
      if (
        typeof currentBand === 'number' &&
        Number.isInteger(currentBand) &&
        currentBand >= 1 &&
        currentBand <= 5
      ) {
        params.set('currentBand', String(currentBand))
      }
      const query = params.toString()
      // Mint the id here (fetchJson reuses a caller-provided X-Request-ID)
      // so the malformed-payload throw below keeps the rule-17 log join.
      const requestId = crypto.randomUUID()
      const payload = await this.fetchLike.fetchJson(
        `/v1/mastery/recommendations${query ? `?${query}` : ''}`,
        { headers: { 'X-Request-ID': requestId } },
      )
      if (!Array.isArray(payload)) {
        throw new AssessmentServiceError(
          'service',
          'malformed recommendations',
          false,
          undefined,
          requestId,
        )
      }
      return payload as AdaptiveRecommendation[]
    })
  }

  getFeedbackCopy(input: FeedbackCopyInput, materialIds: string[]): Promise<FeedbackCopy> {
    return this.post('/v1/feedback/copy', { ...input, materialIds })
  }

  getLoopDecision(input: LoopDecisionInput): Promise<LoopDecision> {
    return this.post('/v1/loop/decision', input)
  }

  /** AttemptTransport view over the same calls (attemptFlow DI seam). */
  readonly transport = {
    submitAttempt: (
      assessmentId: string,
      questionId: string,
      input: Omit<AttemptSubmitInput, 'questionId'>,
    ): Promise<AttemptCreated> =>
      this.submitAssessmentAttempt(assessmentId, questionId, { ...input, questionId }),
    listAttempts: (assessmentId: string): Promise<AttemptRecord[]> =>
      this.listAssessmentAttempts(assessmentId),
  }
}
