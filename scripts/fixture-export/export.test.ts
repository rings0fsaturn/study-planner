import { describe, it, expect } from 'vitest'
import { exportAllFixtures } from './export-all'
import { compareFixtures } from './helpers'
import { progressCases } from './progress-cases'
import { roadmapCases } from './roadmap-cases'

const WRITE = process.env.UPDATE_FIXTURES === '1'

describe('golden fixtures', () => {
  it('match the engines, or regenerate with UPDATE_FIXTURES=1', () => {
    if (WRITE) {
      exportAllFixtures()
      return
    }
    const mismatches = [
      ...compareFixtures('progress', progressCases()),
      ...compareFixtures('roadmap', roadmapCases()),
    ]
    expect(mismatches).toEqual([])
  })
})
