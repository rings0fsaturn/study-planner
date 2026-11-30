import { afterEach, describe, expect, it, vi } from 'vitest'
import { AssessmentClient, HttpAssessmentFetch, type AssessmentFetchLike } from './assessmentClient'
import {
  AssessmentServiceError,
  type Assessment,
  type AsyncJob,
  type GenerationRequest,
  type LoopDecisionInput,
} from './types'
import {
  masteryProjection,
  difficultyRecommendation,
  feedbackCopy,
  loopDecision,
} from './testing/fakeAssessmentClient'
import type { FeedbackCopyInput } from '../roadmap/feedback/types'

function copyInput(overrides: Partial<FeedbackCopyInput> = {}): FeedbackCopyInput {
  return {
    state: 'updated',
    materialTitles: ['Operating Systems'],
    projections: [],
    recommendation: null,
    evidence: [],
    ...overrides,
  }
}

function loopInput(overrides: Partial<LoopDecisionInput> = {}): LoopDecisionInput {
  return {
    materialIds: ['mat-1'],
    materialTitles: ['Operating Systems'],
    signals: [],
    evidence_summary: {
      total_attempts: 0,
      skills_observed: 0,
      min_obs_per_skill: 0,
      max_obs_per_skill: 0,
      days_span: 0,
    },
    posture: { behind_days: 0, days_left: 20, pace_vs_plan: 1, capacity_hours_per_week: 6 },
    ...overrides,
  }
}

function request(overrides: Partial<GenerationRequest> = {}): GenerationRequest {
  return {
    clientId: 'client-1',
    materialIds: ['mat-1'],
    recipe: { formats: ['objective'], questionCount: 1, difficulty: 3, skillTags: ['core'] },
    correlationId: 'corr-1',
    ...overrides,
  }
}

function asyncJob(overrides: Partial<AsyncJob> = {}): AsyncJob {
  return {
    jobId: 'job-1',
    kind: 'generation',
    status: 'queued',
    ownerId: 'user-1',
    correlationId: 'corr-1',
    resultId: 'assessment-1',
    createdAt: '2026-08-14T00:00:00Z',
    ...overrides,
  }
}

function assessment(overrides: Partial<Assessment> = {}): Assessment {
  return {
    id: 'assessment-1',
    ownerId: 'user-1',
    materialIds: ['mat-1'],
    status: 'ready',
    questions: [
      {
        id: 'q1',
        assessmentId: 'assessment-1',
        materialId: 'mat-1',
        format: 'objective',
        prompt: 'Stem?',
        options: ['a', 'b', 'c', 'd'],
        skillTags: ['core'],
        authoredDifficulty: 3,
        citations: [],
      },
    ],
    warnings: [],
    groundingStale: false,
    createdAt: '2026-08-14T00:00:00Z',
    ...overrides,
  }
}

class FakeFetch implements AssessmentFetchLike {
  calls: Array<{ path: string; init?: RequestInit }> = []
  constructor(private readonly respond: () => Promise<unknown>) {}

  async fetchJson(path: string, init?: RequestInit): Promise<unknown> {
    this.calls.push({ path, init })
    return this.respond()
  }
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('AssessmentClient', () => {
  it('generateAssessment posts the request and returns the AsyncJob', async () => {
    const job = asyncJob()
    const fetchLike = new FakeFetch(async () => job)
    const client = new AssessmentClient(fetchLike)

    await expect(client.generateAssessment(request())).resolves.toEqual(job)
    expect(fetchLike.calls[0].path).toBe('/v1/assessments/generate')
    const init = fetchLike.calls[0].init!
    expect(init.method).toBe('POST')
    const headers = init.headers as Record<string, string>
    expect(headers['Idempotency-Key']).toBeDefined()
    expect(headers['Idempotency-Key']!.length).toBeGreaterThanOrEqual(16)
    expect(headers['X-Request-ID']).toBeDefined()
    expect(JSON.parse(String(init.body)).materialIds).toEqual(['mat-1'])
  })

  it('getAssessment returns the redacted assessment', async () => {
    const result = assessment()
    const client = new AssessmentClient(new FakeFetch(async () => result))

    await expect(client.getAssessment('assessment-1')).resolves.toEqual(result)
  })

  it('getJob returns the job', async () => {
    const job = asyncJob()
    const client = new AssessmentClient(new FakeFetch(async () => job))

    await expect(client.getJob('job-1')).resolves.toEqual(job)
  })

  it('getMastery returns the projections without filters', async () => {
    const projections = [masteryProjection()]
    const fetchLike = new FakeFetch(async () => projections)
    const client = new AssessmentClient(fetchLike)

    await expect(client.getMastery()).resolves.toEqual(projections)
    expect(fetchLike.calls[0].path).toBe('/v1/mastery')
  })

  it('getMastery adds material and skill filters to the query', async () => {
    const fetchLike = new FakeFetch(async () => [])
    const client = new AssessmentClient(fetchLike)

    await client.getMastery('mat-1', 'Exam structure')
    expect(fetchLike.calls[0].path).toBe('/v1/mastery?materialId=mat-1&skillTag=Exam+structure')
  })

  it('getRecommendations returns the server bands without filters', async () => {
    const recommendations = [difficultyRecommendation()]
    const fetchLike = new FakeFetch(async () => recommendations)
    const client = new AssessmentClient(fetchLike)

    await expect(client.getRecommendations()).resolves.toEqual(recommendations)
    expect(fetchLike.calls[0].path).toBe('/v1/mastery/recommendations')
  })

  it('getRecommendations adds material, skill, and band filters to the query', async () => {
    const fetchLike = new FakeFetch(async () => [])
    const client = new AssessmentClient(fetchLike)

    await client.getRecommendations('mat-1', 'Exam structure', 2)
    expect(fetchLike.calls[0].path).toBe(
      '/v1/mastery/recommendations?materialId=mat-1&skillTag=Exam+structure&currentBand=2',
    )
  })

  it('getRecommendations omits an out-of-range band instead of sending it', async () => {
    const fetchLike = new FakeFetch(async () => [])
    const client = new AssessmentClient(fetchLike)

    await client.getRecommendations('mat-1', undefined, 99)
    expect(fetchLike.calls[0].path).toBe('/v1/mastery/recommendations?materialId=mat-1')

    await client.getRecommendations('mat-1', undefined, Number.NaN)
    expect(fetchLike.calls[1].path).toBe('/v1/mastery/recommendations?materialId=mat-1')
  })

  it('getRecommendations rejects a non-array payload as a typed error', async () => {
    const client = new AssessmentClient(new FakeFetch(async () => ({ recommendedBand: 4 })))
    await expect(client.getRecommendations()).rejects.toMatchObject({
      code: 'service',
      retryable: false,
    })
  })

  it('getRecommendations keeps the request id on a malformed payload (rule 17)', async () => {
    const fetchLike = new FakeFetch(async () => ({ recommendedBand: 4 }))
    const client = new AssessmentClient(fetchLike)

    const error = await client.getRecommendations().catch((err) => err)
    expect(error).toBeInstanceOf(AssessmentServiceError)
    expect(error.requestId).toBe(
      (fetchLike.calls[0].init?.headers as Record<string, string>)['X-Request-ID'],
    )
  })

  it('getRecommendations sends X-Request-ID on the wire (rule 17)', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(
        new Response(JSON.stringify([difficultyRecommendation()]), { status: 200 }),
      )
    vi.stubGlobal('fetch', fetchMock)
    const client = new AssessmentClient(new HttpAssessmentFetch(async () => null, 'http://intel'))

    await expect(client.getRecommendations()).resolves.toEqual([difficultyRecommendation()])
    const headers = fetchMock.mock.calls[0][1].headers as Record<string, string>
    expect(headers['X-Request-ID']).toBeDefined()
    expect(headers['X-Request-ID']!.length).toBeGreaterThanOrEqual(16)
    vi.unstubAllGlobals()
  })

  it('getRecommendations surfaces a service failure as a typed error', async () => {
    const client = new AssessmentClient(
      new FakeFetch(async () => {
        throw new AssessmentServiceError('service', 'recommendations unavailable', true)
      }),
    )
    await expect(client.getRecommendations()).rejects.toMatchObject({
      code: 'service',
      retryable: true,
    })
  })

  it('getRecommendations normalizes an AbortError into a retryable timeout', async () => {
    const abortError = new Error('aborted')
    abortError.name = 'AbortError'
    const client = new AssessmentClient(
      new FakeFetch(async () => {
        throw abortError
      }),
    )
    await expect(client.getRecommendations()).rejects.toMatchObject({
      code: 'timeout',
      retryable: true,
    })
  })

  it('getRecommendations normalizes a TypeError into a retryable network error', async () => {
    const client = new AssessmentClient(
      new FakeFetch(async () => {
        throw new TypeError('fetch failed')
      }),
    )
    await expect(client.getRecommendations()).rejects.toMatchObject({
      code: 'network',
      retryable: true,
    })
  })

  it('getRecommendations classifies an unknown non-Error value as unknown', async () => {
    const client = new AssessmentClient(
      new FakeFetch(async () => {
        throw 'string failure'
      }),
    )
    await expect(client.getRecommendations()).rejects.toMatchObject({
      code: 'unknown',
    })
  })

  it('getFeedbackCopy posts the copy input with material ids', async () => {
    const copy = feedbackCopy()
    const fetchLike = new FakeFetch(async () => copy)
    const client = new AssessmentClient(fetchLike)

    const result = await client.getFeedbackCopy(copyInput(), ['mat-1'])

    expect(result).toEqual(copy)
    expect(fetchLike.calls[0].path).toBe('/v1/feedback/copy')
    const init = fetchLike.calls[0].init!
    expect(init.method).toBe('POST')
    const headers = init.headers as Record<string, string>
    expect(headers['Idempotency-Key']).toBeDefined()
    expect(headers['X-Request-ID']).toBeDefined()
    expect(JSON.parse(String(init.body))).toEqual({ ...copyInput(), materialIds: ['mat-1'] })
  })

  it('getFeedbackCopy surfaces a provider failure as a typed error', async () => {
    const client = new AssessmentClient(
      new FakeFetch(async () => {
        throw new AssessmentServiceError('service', 'feedback copy unavailable', true)
      }),
    )
    await expect(client.getFeedbackCopy(copyInput(), ['mat-1'])).rejects.toMatchObject({
      code: 'service',
      retryable: true,
    })
  })

  it('getLoopDecision posts the loop input to the decision route', async () => {
    const decision = loopDecision()
    const fetchLike = new FakeFetch(async () => decision)
    const client = new AssessmentClient(fetchLike)

    const result = await client.getLoopDecision(loopInput())

    expect(result).toEqual(decision)
    expect(fetchLike.calls[0].path).toBe('/v1/loop/decision')
    const init = fetchLike.calls[0].init!
    expect(init.method).toBe('POST')
    const headers = init.headers as Record<string, string>
    expect(headers['Idempotency-Key']).toBeDefined()
    expect(headers['Idempotency-Key']!.length).toBeGreaterThanOrEqual(16)
    expect(headers['X-Request-ID']).toBeDefined()
    expect(JSON.parse(String(init.body))).toEqual(loopInput())
  })

  it('getLoopDecision surfaces a Jev failure as a typed error', async () => {
    const client = new AssessmentClient(
      new FakeFetch(async () => {
        throw new AssessmentServiceError('service', 'loop decision unavailable', true)
      }),
    )
    await expect(client.getLoopDecision(loopInput())).rejects.toMatchObject({
      code: 'service',
      retryable: true,
    })
  })

  it('getLoopDecision normalizes an AbortError into a retryable timeout', async () => {
    const abortError = new Error('aborted')
    abortError.name = 'AbortError'
    const client = new AssessmentClient(
      new FakeFetch(async () => {
        throw abortError
      }),
    )
    await expect(client.getLoopDecision(loopInput())).rejects.toMatchObject({
      code: 'timeout',
      retryable: true,
    })
  })

  it('getLoopDecision normalizes a TypeError into a retryable network error', async () => {
    const client = new AssessmentClient(
      new FakeFetch(async () => {
        throw new TypeError('fetch failed')
      }),
    )
    await expect(client.getLoopDecision(loopInput())).rejects.toMatchObject({
      code: 'network',
      retryable: true,
    })
  })

  it('getLoopDecision classifies an unknown non-Error value as unknown', async () => {
    const client = new AssessmentClient(
      new FakeFetch(async () => {
        throw 'string failure'
      }),
    )
    await expect(client.getLoopDecision(loopInput())).rejects.toMatchObject({
      code: 'unknown',
    })
  })

  it('regenerateAssessment posts to the assessment and returns the AsyncJob', async () => {
    const job = asyncJob({ resultId: 'assessment-1' })
    const fetchLike = new FakeFetch(async () => job)
    const client = new AssessmentClient(fetchLike)

    await expect(client.regenerateAssessment('assessment-1')).resolves.toEqual(job)
    expect(fetchLike.calls[0].path).toBe('/v1/assessments/assessment-1/regenerate')
    const init = fetchLike.calls[0].init!
    expect(init.method).toBe('POST')
    const headers = init.headers as Record<string, string>
    expect(headers['Idempotency-Key']).toBeDefined()
    expect(headers['X-Request-ID']).toBeDefined()
    expect(init.body).toBeUndefined()
  })

  it('deleteAssessment posts to the assessment delete route and returns the AsyncJob', async () => {
    const job = asyncJob({ kind: 'deletion', resultId: undefined })
    const fetchLike = new FakeFetch(async () => job)
    const client = new AssessmentClient(fetchLike)

    await expect(client.deleteAssessment('assessment-1')).resolves.toEqual(job)
    expect(fetchLike.calls[0].path).toBe('/v1/assessments/assessment-1/delete')
    const init = fetchLike.calls[0].init!
    expect(init.method).toBe('POST')
    const headers = init.headers as Record<string, string>
    expect(headers['Idempotency-Key']).toBeDefined()
    expect(headers['Idempotency-Key']!.length).toBeGreaterThanOrEqual(16)
    expect(headers['X-Request-ID']).toBeDefined()
    expect(init.body).toBeUndefined()
  })

  it('deleteAssessment preserves the conflict of an already-open delete job', async () => {
    const conflict = new AssessmentServiceError(
      'conflict',
      'assessment deletion already in progress',
      false,
    )
    const client = new AssessmentClient(
      new FakeFetch(async () => {
        throw conflict
      }),
    )
    await expect(client.deleteAssessment('assessment-1')).rejects.toBe(conflict)
  })

  it('deleteAssessment normalizes an AbortError into a retryable timeout', async () => {
    const abortError = new Error('aborted')
    abortError.name = 'AbortError'
    const client = new AssessmentClient(
      new FakeFetch(async () => {
        throw abortError
      }),
    )
    await expect(client.deleteAssessment('assessment-1')).rejects.toMatchObject({
      code: 'timeout',
      retryable: true,
    })
  })

  it('deleteAssessment normalizes a TypeError into a retryable network error', async () => {
    const client = new AssessmentClient(
      new FakeFetch(async () => {
        throw new TypeError('fetch failed')
      }),
    )
    await expect(client.deleteAssessment('assessment-1')).rejects.toMatchObject({
      code: 'network',
      retryable: true,
    })
  })

  it('deleteAssessment classifies an unknown non-Error value as unknown', async () => {
    const client = new AssessmentClient(
      new FakeFetch(async () => {
        throw 'string failure'
      }),
    )
    await expect(client.deleteAssessment('assessment-1')).rejects.toMatchObject({
      code: 'unknown',
    })
  })

  it('deleteAssessment surfaces the request id sent on the wire, reused across the retry (rule 17)', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(
        new Response(JSON.stringify({ code: 'internal_error', message: 'boom' }), { status: 500 }),
      )
    vi.stubGlobal('fetch', fetchMock)
    const client = new AssessmentClient(new HttpAssessmentFetch(async () => null, 'http://intel'))

    const error = await client.deleteAssessment('assessment-1').catch((err: unknown) => err)
    expect(error).toBeInstanceOf(AssessmentServiceError)
    expect(fetchMock).toHaveBeenCalledTimes(2)
    const headersOf = (call: number) =>
      fetchMock.mock.calls[call][1].headers as Record<string, string>
    expect(headersOf(1)['X-Request-ID']).toBe(headersOf(0)['X-Request-ID'])
    expect(headersOf(1)['Idempotency-Key']).toBe(headersOf(0)['Idempotency-Key'])
    expect((error as AssessmentServiceError).requestId).toBe(headersOf(0)['X-Request-ID'])
    vi.unstubAllGlobals()
  })

  it('normalizes a 401 into unauthorized', async () => {
    const client = new AssessmentClient(
      new FakeFetch(async () => {
        throw new AssessmentServiceError('unauthorized', 'not signed in', false)
      }),
    )
    await expect(client.generateAssessment(request())).rejects.toMatchObject({
      code: 'unauthorized',
      retryable: false,
    })
  })

  it('normalizes a 409 into conflict', async () => {
    const client = new AssessmentClient(
      new FakeFetch(async () => {
        throw new AssessmentServiceError('conflict', 'assessment already exists', false)
      }),
    )
    await expect(client.generateAssessment(request())).rejects.toMatchObject({
      code: 'conflict',
    })
  })

  it('normalizes a 429 into quota_exhausted with retryAfterSeconds', async () => {
    const client = new AssessmentClient(
      new FakeFetch(async () => {
        throw new AssessmentServiceError('quota_exhausted', 'quota', false, 60)
      }),
    )
    const error = await client.generateAssessment(request()).catch((err: unknown) => err)
    expect(error).toBeInstanceOf(AssessmentServiceError)
    expect((error as AssessmentServiceError).code).toBe('quota_exhausted')
    expect((error as AssessmentServiceError).retryAfterSeconds).toBe(60)
  })

  it('normalizes an AbortError into a retryable timeout', async () => {
    const abortError = new Error('aborted')
    abortError.name = 'AbortError'
    const client = new AssessmentClient(
      new FakeFetch(async () => {
        throw abortError
      }),
    )
    await expect(client.getAssessment('a1')).rejects.toMatchObject({
      code: 'timeout',
      retryable: true,
    })
  })

  it('normalizes a TypeError into a retryable network error', async () => {
    const client = new AssessmentClient(
      new FakeFetch(async () => {
        throw new TypeError('fetch failed')
      }),
    )
    await expect(client.getAssessment('a1')).rejects.toMatchObject({
      code: 'network',
      retryable: true,
    })
  })

  it('passes through typed errors owned by the client', async () => {
    const typed = new AssessmentServiceError('service', 'boom', true)
    const client = new AssessmentClient(
      new FakeFetch(async () => {
        throw typed
      }),
    )
    await expect(client.getJob('j1')).rejects.toBe(typed)
  })

  it('classifies an unknown non-Error value as unknown', async () => {
    const client = new AssessmentClient(
      new FakeFetch(async () => {
        throw 'string failure'
      }),
    )
    await expect(client.getJob('j1')).rejects.toMatchObject({ code: 'unknown' })
  })
})

describe('HttpAssessmentFetch', () => {
  it('adds the bearer token and retries 5xx once before failing', async () => {
    const fetchMock = vi.fn()
    fetchMock
      .mockResolvedValueOnce(new Response('{}', { status: 503 }))
      .mockResolvedValueOnce(new Response('{}', { status: 503 }))
    vi.stubGlobal('fetch', fetchMock)

    const fetchLike = new HttpAssessmentFetch(async () => 'token-1', 'http://intel')
    await expect(fetchLike.fetchJson('/v1/jobs/j1')).rejects.toMatchObject({
      code: 'service',
      retryable: true,
    })
    expect(fetchMock).toHaveBeenCalledTimes(2)
    const headers = fetchMock.mock.calls[0][1].headers as Record<string, string>
    expect(headers['Authorization']).toBe('Bearer token-1')
    vi.unstubAllGlobals()
  })

  it('recovers on the retry when the second attempt succeeds', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response('', { status: 500 }))
      .mockResolvedValueOnce(new Response('{"jobId":"j1"}', { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)

    const fetchLike = new HttpAssessmentFetch(async () => null, 'http://intel')
    await expect(fetchLike.fetchJson('/v1/jobs/j1')).resolves.toEqual({ jobId: 'j1' })
    expect(fetchMock).toHaveBeenCalledTimes(2)
    vi.unstubAllGlobals()
  })

  it('does not retry 429 and surfaces retryAfterSeconds', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response('{}', { status: 429, headers: { 'retry-after': '45' } }))
    vi.stubGlobal('fetch', fetchMock)

    const fetchLike = new HttpAssessmentFetch(async () => null, 'http://intel')
    const error = await fetchLike
      .fetchJson('/v1/assessments/generate', {})
      .catch((err: unknown) => err)
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect((error as AssessmentServiceError).code).toBe('quota_exhausted')
    expect((error as AssessmentServiceError).retryAfterSeconds).toBe(45)
    vi.unstubAllGlobals()
  })

  it('distinguishes a validation 409 from a conflict 409 by body code', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(
      new Response(
        JSON.stringify({ code: 'validation_failed', message: 'material is not ready' }),
        {
          status: 409,
        },
      ),
    )
    vi.stubGlobal('fetch', fetchMock)

    const fetchLike = new HttpAssessmentFetch(async () => null, 'http://intel')
    const error = await fetchLike
      .fetchJson('/v1/assessments/generate', {})
      .catch((err: unknown) => err)
    expect((error as AssessmentServiceError).code).toBe('validation')
    expect((error as AssessmentServiceError).message).toMatch(/not ready/)
    vi.unstubAllGlobals()

    const conflictMock = vi
      .fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ code: 'conflict' }), { status: 409 }))
    vi.stubGlobal('fetch', conflictMock)
    const conflictError = await fetchLike
      .fetchJson('/v1/assessments/generate', {})
      .catch((err: unknown) => err)
    expect((conflictError as AssessmentServiceError).code).toBe('conflict')
    vi.unstubAllGlobals()
  })

  it('preserves the service conflict message of a delete double-confirm', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ code: 'conflict', message: 'assessment deletion already in progress' }),
          { status: 409 },
        ),
      )
    vi.stubGlobal('fetch', fetchMock)

    const fetchLike = new HttpAssessmentFetch(async () => null, 'http://intel')
    const error = await fetchLike
      .fetchJson('/v1/assessments/a1/delete', {})
      .catch((err: unknown) => err)
    expect(error).toMatchObject({
      code: 'conflict',
      message: 'assessment deletion already in progress',
    })
    vi.unstubAllGlobals()
  })

  it('maps a 404 to a non-retryable not_found with the service message and request id', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ code: 'not_found', message: 'assessment not found' }), {
          status: 404,
        }),
      )
      .mockResolvedValueOnce(new Response('{}', { status: 404 }))
    vi.stubGlobal('fetch', fetchMock)

    const fetchLike = new HttpAssessmentFetch(async () => null, 'http://intel')
    const error = await fetchLike
      .fetchJson('/v1/assessments/gone', { headers: { 'X-Request-ID': 'req-404' } })
      .catch((err: unknown) => err)
    expect(error).toBeInstanceOf(AssessmentServiceError)
    expect((error as AssessmentServiceError).code).toBe('not_found')
    expect((error as AssessmentServiceError).retryable).toBe(false)
    expect((error as AssessmentServiceError).message).toBe('assessment not found')
    expect((error as AssessmentServiceError).requestId).toBe('req-404')

    const fallback = await fetchLike.fetchJson('/v1/assessments/gone').catch((err: unknown) => err)
    expect((fallback as AssessmentServiceError).message).toBe('resource not found')
    expect(fetchMock).toHaveBeenCalledTimes(2)
    vi.unstubAllGlobals()
  })

  it('turns an AbortError into a retryable timeout', async () => {
    const abortError = new Error('aborted')
    abortError.name = 'AbortError'
    const fetchMock = vi.fn().mockRejectedValueOnce(abortError).mockRejectedValueOnce(abortError)
    vi.stubGlobal('fetch', fetchMock)

    const fetchLike = new HttpAssessmentFetch(async () => null, 'http://intel')
    await expect(fetchLike.fetchJson('/v1/jobs/j1')).rejects.toMatchObject({
      code: 'timeout',
      retryable: true,
    })
    expect(fetchMock).toHaveBeenCalledTimes(2)
    vi.unstubAllGlobals()
  })
})
