/**
 * Pure event projections shared by every reader that feeds the roadmap and
 * progress engines. Nothing here knows about roadmap lifecycle or React, so
 * lifecycle, progress, and engine-input mapping consume the same folds
 * without importing each other.
 */
import type { MaterialProgressMark, SessionEvent } from '@study-tracker/progress'
import type { Booking, Slot } from '@study-tracker/roadmap-engine'
import type { Event } from '../events/EventStore'
import type {
  BookingClearedPayload,
  BookingEditedPayload,
  MaterialAddedPayload,
  MaterialAttachedPayload,
  MaterialProgressMarkedPayload,
  RoadmapCreatedPayload,
  SessionBookedPayload,
} from '../sync/types'

export function mapSessions(events: Event[]): SessionEvent[] {
  // D-06: gap sessions remain available to global progress stats; roadmap progress
  // scopes them by each roadmap's date window in deriveRoadmapLifecycle.
  return events
    .filter((e) => e.kind === 'SessionLogged')
    .map((e) => ({
      date: e.payload.date as string,
      source: ((e.payload.source as string) ?? 'manual') as 'active' | 'manual',
      plannedMinutes: e.payload.plannedMinutes as number | undefined,
      activeMinutes: e.payload.activeMinutes as number | undefined,
      duration: typeof e.payload.duration === 'number' ? e.payload.duration : 0,
      materialId: e.payload.materialId as string | undefined,
      materialRole: e.payload.role as SessionEvent['materialRole'],
      startedAt: e.payload.startedAt as string | undefined,
      sessionId: e.payload.sessionId as string | undefined,
      bookingId: e.payload.bookingId as string | undefined,
      resolution: e.payload.resolution as SessionEvent['resolution'],
      materialPosition: e.payload.materialPosition as SessionEvent['materialPosition'],
      materialConsumedMinutes: e.payload.materialConsumedMinutes as number | undefined,
      plannedSessionMinutes: e.payload.plannedSessionMinutes as number | undefined,
    }))
}

export function mapMaterialProgressMarks(
  events: Event[],
  roadmapCreatedAt?: string,
): MaterialProgressMark[] {
  return events
    .filter((event) => event.kind === 'MaterialProgressMarked')
    .map((event) => event.payload as unknown as MaterialProgressMarkedPayload)
    .filter(
      (payload) => roadmapCreatedAt === undefined || payload.roadmapCreatedAt === roadmapCreatedAt,
    )
    .map((payload) => ({
      materialId: payload.materialId,
      markedAt: payload.markedAt,
      materialPosition: payload.materialPosition,
    }))
}

function effectiveEstimatedDuration(
  material: MaterialAddedPayload,
  payload: RoadmapCreatedPayload,
): number {
  const override = payload.materialDurationOverrides?.[material.materialId]
  if (typeof override !== 'number') return material.estimatedDuration
  return Math.max(0, Math.min(material.estimatedDuration, override))
}

export function roadmapMaterialPayloads(
  events: Event[],
  payload: RoadmapCreatedPayload,
  roadmapCreatedAt: string,
): MaterialAddedPayload[] {
  const byId = new Map<string, MaterialAddedPayload>()
  const state = new Map<string, 'attached' | 'detached'>()
  for (const event of events) {
    // Array order is insertion order (EventStore.getAll); same-millisecond
    // appends make createdAt an unreliable tie-break.
    if (event.kind === 'MaterialAdded') {
      byId.set(
        (event.payload as unknown as MaterialAddedPayload).materialId,
        event.payload as unknown as MaterialAddedPayload,
      )
      continue
    }
    if (event.kind !== 'MaterialAttached' && event.kind !== 'MaterialDetached') continue
    const entry = event.payload as unknown as MaterialAttachedPayload
    if (entry.roadmapCreatedAt !== roadmapCreatedAt) continue
    if (event.kind === 'MaterialAttached') {
      byId.set(entry.materialId, entry)
      state.set(entry.materialId, 'attached')
    } else {
      state.set(entry.materialId, 'detached')
    }
  }

  const declared = payload.materialIds ?? [
    ...new Set(
      (payload.slots ?? [])
        .flatMap((slot) => slot.candidateMaterialIds)
        .filter((id) => id !== '__rest__'),
    ),
  ]
  const declaredSet = new Set(declared)
  const attached = [...state.entries()]
    .filter(([, value]) => value === 'attached')
    .map(([materialId]) => materialId)
    .filter((materialId) => !declaredSet.has(materialId))

  return [...declared, ...attached]
    .filter((materialId) => state.get(materialId) !== 'detached')
    .flatMap((materialId) => {
      const material = byId.get(materialId)
      return material
        ? [{ ...material, estimatedDuration: effectiveEstimatedDuration(material, payload) }]
        : []
    })
}

export interface RoadmapProjectionScope {
  payload: RoadmapCreatedPayload
  roadmapCreatedAt: string
}

export function mapMaterialsForRoadmap(
  events: Event[],
  scope: RoadmapProjectionScope,
): MaterialAddedPayload[] {
  return roadmapMaterialPayloads(events, scope.payload, scope.roadmapCreatedAt)
}

export function foldBookingEvents(
  events: Event[],
  roadmapCreatedAt: string,
  baseBookings: Booking[],
): Booking[] {
  const byId = new Map(baseBookings.map((booking) => [booking.id, { ...booking }]))
  for (const event of events) {
    if (event.kind === 'SessionBooked') {
      const payload = event.payload as unknown as SessionBookedPayload
      if (payload.roadmapCreatedAt !== roadmapCreatedAt) continue
      byId.set(payload.bookingId, {
        id: payload.bookingId,
        date: payload.date,
        estimatedDuration: payload.estimatedDuration,
        ...(payload.materialId ? { materialId: payload.materialId } : {}),
        status: 'booked',
      })
    }
    if (event.kind === 'BookingEdited') {
      const payload = event.payload as unknown as BookingEditedPayload
      if (payload.roadmapCreatedAt !== roadmapCreatedAt) continue
      const existing = byId.get(payload.bookingId)
      if (!existing) continue
      const next = { ...existing }
      if (payload.date !== undefined) next.date = payload.date
      if (payload.estimatedDuration !== undefined)
        next.estimatedDuration = payload.estimatedDuration
      if (payload.materialId === null) {
        delete next.materialId
      } else if (payload.materialId !== undefined) {
        next.materialId = payload.materialId
      }
      byId.set(payload.bookingId, next)
    }
    if (event.kind === 'BookingCleared') {
      const payload = event.payload as unknown as BookingClearedPayload
      if (payload.roadmapCreatedAt !== roadmapCreatedAt) continue
      byId.delete(payload.bookingId)
    }
  }
  return [...byId.values()].sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id))
}

function legacyBookingsFromSlots(payload: RoadmapCreatedPayload, today?: string): Booking[] {
  return (payload.slots ?? [])
    .filter((slot) => today === undefined || slot.date >= today)
    .map((slot) => ({
      id: `legacy:${slot.weekIndex}:${slot.dayOfWeek}:${slot.date}`,
      date: slot.date,
      estimatedDuration: slot.plannedMinutes || slot.capacityMinutes,
      materialId: slot.candidateMaterialIds.find((id) => id !== '__rest__'),
      status: 'booked' as const,
    }))
}

export function deriveBookingsForRoadmap(
  events: Event[],
  scope: RoadmapProjectionScope,
  today?: string,
): Booking[] {
  const baseBookings = scope.payload.slots ? legacyBookingsFromSlots(scope.payload, today) : []
  return foldBookingEvents(events, scope.roadmapCreatedAt, baseBookings)
}

/** Bookings completed by at least one non-interrupted session. */
export function countCompletedBookings(sessions: SessionEvent[], bookings: Booking[]): number {
  const bookingIds = new Set(bookings.map((booking) => booking.id))
  const completed = new Set<string>()
  for (const session of sessions) {
    if (typeof session.bookingId !== 'string' || !bookingIds.has(session.bookingId)) continue
    if (session.resolution === 'interrupted') continue
    completed.add(session.bookingId)
  }
  return completed.size
}

/** Sessions matched one-to-one to legacy slots, in session-index order. */
export function matchSessionsToSlots(
  sessions: SessionEvent[],
  slots: Slot[],
  window?: { startDate: string; deadline: string },
): number[] {
  const usedIndexes = new Set<number>()
  const matched: number[] = []
  for (const slot of slots) {
    const index = sessions.findIndex(
      (session, sessionIndex) =>
        !usedIndexes.has(sessionIndex) &&
        (window === undefined ||
          (session.date >= window.startDate && session.date <= window.deadline)) &&
        session.date === slot.date &&
        session.materialId !== undefined &&
        slot.candidateMaterialIds.includes(session.materialId),
    )
    if (index === -1) continue
    usedIndexes.add(index)
    matched.push(index)
  }
  return matched
}
