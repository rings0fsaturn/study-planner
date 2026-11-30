import type { Event } from '../events/EventStore'
import type { RoadmapLifecycleEntry } from './roadmapLifecycle'
import { buildMaterialLedger, type SessionEvent } from '@study-tracker/progress'
import {
  countCompletedBookings,
  deriveBookingsForRoadmap,
  mapMaterialProgressMarks,
  mapSessions,
  matchSessionsToSlots,
  roadmapMaterialPayloads,
} from '../progress/eventProjections'

export interface RoadmapProgressSummary {
  sessionsCount: number
  loggedMinutes: number
  totalPlannedMinutes: number
  toGoMinutes: number
  completedSlots: number
  totalSlots: number
  percentComplete: number
}

function materialLedgerForEntry(
  entry: RoadmapLifecycleEntry,
  events: Event[],
  sessions: SessionEvent[],
) {
  const materials = roadmapMaterialPayloads(events, entry.payload, entry.roadmapCreatedAt).map(
    (material) => ({
      id: material.materialId,
      title: material.title,
      estimatedMinutes: material.estimatedDuration,
    }),
  )
  if (materials.length === 0) return []
  return buildMaterialLedger(
    materials,
    sessions,
    mapMaterialProgressMarks(events, entry.roadmapCreatedAt),
  )
}

export function summarizeRoadmapProgress(
  entry: RoadmapLifecycleEntry,
  events: Event[],
): RoadmapProgressSummary {
  const sessions = mapSessions(events)
  let completedSlots = 0
  let loggedMinutes = 0

  if (!entry.payload.slots) {
    const bookings = deriveBookingsForRoadmap(events, entry)
    const ledger = materialLedgerForEntry(entry, events, sessions)
    const bookingIds = new Set(bookings.map((booking) => booking.id))
    for (const session of sessions) {
      if (typeof session.bookingId !== 'string' || !bookingIds.has(session.bookingId)) continue
      loggedMinutes += session.duration
    }
    completedSlots = countCompletedBookings(sessions, bookings)
    const totalSlots = bookings.length
    const totalPlannedMinutes =
      ledger.length > 0
        ? ledger.reduce((total, material) => total + material.estimatedMinutes, 0)
        : bookings.reduce((total, booking) => total + booking.estimatedDuration, 0)
    const toGoMinutes =
      ledger.length > 0
        ? ledger.reduce((total, material) => total + material.remainingEstimatedMinutes, 0)
        : Math.max(0, totalPlannedMinutes - loggedMinutes)
    const percentComplete = totalSlots === 0 ? 0 : Math.round((completedSlots / totalSlots) * 100)

    return {
      sessionsCount: completedSlots,
      loggedMinutes,
      totalPlannedMinutes,
      toGoMinutes,
      completedSlots,
      totalSlots,
      percentComplete,
    }
  }

  const slots = entry.payload.slots
  const matchedSessionIndexes = matchSessionsToSlots(sessions, slots)
  completedSlots = matchedSessionIndexes.length
  loggedMinutes = matchedSessionIndexes.reduce(
    (total, sessionIndex) => total + sessions[sessionIndex].duration,
    0,
  )

  const totalSlots = slots.length
  const totalPlannedMinutes = slots.reduce((total, slot) => total + slot.plannedMinutes, 0)
  const percentComplete = totalSlots === 0 ? 0 : Math.round((completedSlots / totalSlots) * 100)

  return {
    sessionsCount: completedSlots,
    loggedMinutes,
    totalPlannedMinutes,
    toGoMinutes: Math.max(0, totalPlannedMinutes - loggedMinutes),
    completedSlots,
    totalSlots,
    percentComplete,
  }
}
