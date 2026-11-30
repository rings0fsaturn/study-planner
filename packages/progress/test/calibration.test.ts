import { describe, it, expect } from 'vitest'
import { getPromptDetail } from '../src/calibration'
import type { SessionEvent } from '../src/types'
import { BAYESIAN_PRIOR_MEAN } from '../src/config'

function makeSession(overrides: Partial<SessionEvent> = {}): SessionEvent {
  return {
    date: '2026-01-15',
    source: 'active',
    plannedMinutes: 60,
    activeMinutes: 60,
    duration: 60,
    materialRole: 'anchor',
    startedAt: '2026-01-15T14:00:00Z',
    sessionId: `session-${Math.random().toString(36).slice(2)}`,
    ...overrides,
  }
}

describe('getPromptDetail', () => {
  it('returns empty for no sessions', () => {
    const result = getPromptDetail([], [])
    expect(result.sessions).toEqual([])
    expect(result.currentPace).toBe(BAYESIAN_PRIOR_MEAN)
  })

  it('returns sessions around the breakpoint', () => {
    const sessions = Array.from({ length: 30 }, (_, i) =>
      makeSession({
        date: `2026-01-${String(i + 1).padStart(2, '0')}`,
        sessionId: `s-${i}`,
        activeMinutes: i < 20 ? 60 : 42,
      }),
    )
    const result = getPromptDetail(sessions, [19])
    expect(result.sessions.length).toBeGreaterThan(0)
    expect(result.currentPace).toBeLessThan(result.previousPace)
  })
})
