import type { Event } from '../events/EventStore'
import type { ExceptionalTag, RecalibrationResolution, RoadmapInput } from '@study-tracker/progress'
import { buildMaterialLedger } from '@study-tracker/progress'
import type { Booking, DayOfWeek, Slot } from '@study-tracker/roadmap-engine'
import type { MaterialAddedPayload, RoadmapCreatedPayload } from '../sync/types'
import { deriveRoadmapLifecycle, type RoadmapLifecycleEntry } from '../roadmap/roadmapLifecycle'
import {
  deriveBookingsForRoadmap,
  foldBookingEvents,
  mapMaterialProgressMarks,
  mapMaterialsForRoadmap,
  mapSessions,
  roadmapMaterialPayloads,
} from './eventProjections'

// Readers keep the established mapEvents import path; the folds live in
// eventProjections so lifecycle can consume them without an import cycle.
export {
  deriveBookingsForRoadmap,
  mapMaterialProgressMarks,
  mapMaterialsForRoadmap,
  mapSessions,
  roadmapMaterialPayloads,
} from './eventProjections'

export function mapExceptionalTags(events: Event[]): ExceptionalTag[] {
  return events
    .filter((e) => e.kind === 'SessionTaggedExceptional')
    .map((e) => ({
      sessionId: e.payload.sessionId as string,
      exceptional: e.payload.exceptional as boolean,
    }))
}

export function mapResolutions(events: Event[]): RecalibrationResolution[] {
  return events
    .filter((e) => e.kind === 'RecalibrationPromptResolved')
    .map((e) => ({
      resolution: e.payload.resolution as RecalibrationResolution['resolution'],
      resolvedAt: e.createdAt,
    }))
}

function addDaysISO(iso: string, days: number): string {
  const [y, m, d] = iso.split('-').map(Number)
  const dt = new Date(Date.UTC(y, m - 1, d))
  dt.setUTCDate(dt.getUTCDate() + days)
  return dt.toISOString().slice(0, 10)
}

function dayOfWeekForISO(iso: string): DayOfWeek {
  const day = new Date(`${iso}T00:00:00.000Z`).getUTCDay()
  return (['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const)[day]
}

function dayDiff(start: string, end: string): number {
  const startMs = new Date(`${start}T00:00:00.000Z`).getTime()
  const endMs = new Date(`${end}T00:00:00.000Z`).getTime()
  return Math.round((endMs - startMs) / 86_400_000)
}

function slotFromBooking(booking: Booking, payload: RoadmapCreatedPayload): Slot {
  const weekIndex = Math.max(0, Math.floor(dayDiff(payload.startDate, booking.date) / 7))
  return {
    date: booking.date,
    dayOfWeek: dayOfWeekForISO(booking.date),
    weekIndex,
    capacityMinutes: booking.estimatedDuration,
    plannedMinutes: booking.estimatedDuration,
    candidateMaterialIds: booking.materialId ? [booking.materialId] : [],
    role: null,
    sessionTitle: null,
  }
}

function toRoadmapInput(
  payload: RoadmapCreatedPayload,
  bookings: Booking[] = [],
  materialMetrics: { totalMinutes?: number; remainingMinutes?: number } = {},
): RoadmapInput {
  const slots = payload.slots ?? bookings.map((booking) => slotFromBooking(booking, payload))
  return {
    startDate: payload.startDate,
    deadline: payload.deadline,
    weeks: payload.weeks,
    weeklyHours: payload.weeklyHours,
    selectedStudyDays: payload.selectedStudyDays,
    weekdayHours: payload.weekdayHours,
    weekendHours: payload.weekendHours,
    materialTotalMinutes: materialMetrics.totalMinutes,
    materialRemainingMinutes: materialMetrics.remainingMinutes,
    slots: slots.map((slot) => ({
      date: slot.date,
      dayOfWeek: slot.dayOfWeek,
      weekIndex: slot.weekIndex,
      plannedMinutes: slot.plannedMinutes,
      candidateMaterialIds: slot.candidateMaterialIds,
      role: slot.role,
      sessionTitle: slot.sessionTitle ?? null,
    })),
  }
}

function materialMetricsForRoadmap(
  events: Event[],
  entry: RoadmapLifecycleEntry,
): { totalMinutes?: number; remainingMinutes?: number } {
  const materials = mapMaterialsForRoadmap(events, entry)
  if (materials.length === 0) return {}

  const ledger = buildMaterialLedger(
    materials.map((material) => ({
      id: material.materialId,
      title: material.title,
      estimatedMinutes: material.estimatedDuration,
    })),
    mapSessions(events),
    mapMaterialProgressMarks(events, entry.roadmapCreatedAt),
  )

  return {
    totalMinutes: ledger.reduce((total, material) => total + material.estimatedMinutes, 0),
    remainingMinutes: ledger.reduce(
      (total, material) => total + material.remainingEstimatedMinutes,
      0,
    ),
  }
}

function roadmapIdentity(event: Event): string {
  if (event.kind !== 'RoadmapReplanned') return event.createdAt
  const originalCreatedAt = event.payload.roadmapCreatedAt
  return typeof originalCreatedAt === 'string' ? originalCreatedAt : event.createdAt
}

export function mapBookings(events: Event[], roadmapCreatedAt?: string): Booking[] {
  const scopedRoadmapCreatedAt =
    roadmapCreatedAt ?? deriveRoadmapLifecycle(events).active[0]?.roadmapCreatedAt
  if (!scopedRoadmapCreatedAt) return []
  return foldBookingEvents(events, scopedRoadmapCreatedAt, [])
}

/**
 * Global materialId → title/url index for calendar bubble labels. A material's
 * title belongs to the material, not the roadmap, so this stays global: a
 * booking keeps its label after the material leaves the roadmap's set.
 */
export function materialTitleIndex(events: Event[]): Map<string, { title: string; url?: string }> {
  const byId = new Map<string, { title: string; url?: string }>()
  for (const event of events) {
    if (event.kind !== 'MaterialAdded' && event.kind !== 'MaterialAttached') continue
    const entry = event.payload as unknown as MaterialAddedPayload
    byId.set(entry.materialId, { title: entry.title, ...(entry.url ? { url: entry.url } : {}) })
  }
  return byId
}

/**
 * The roadmaps a library material currently feeds, as user-facing labels.
 * A roadmap counts when its latest attach/detach state for this material is
 * attached, so the list matches what the roadmap surfaces show.
 */
export function materialUsageLabels(events: Event[], materialId: string | undefined): string[] {
  if (!materialId) return []
  return deriveRoadmapLifecycle(events)
    .all.filter((entry) =>
      roadmapMaterialPayloads(events, entry.payload, entry.roadmapCreatedAt).some(
        (material) => material.materialId === materialId,
      ),
    )
    .map((entry) => `${entry.title} · ${formatUsageDate(entry.deadline)}`)
}

function formatUsageDate(iso: string): string {
  const date = new Date(iso)
  return Number.isNaN(date.getTime())
    ? iso
    : date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
}

export function capacityWeeklyTarget(
  payload: RoadmapCreatedPayload,
  weekStartDate: string,
): number {
  let total = 0
  for (let offset = 0; offset < 7; offset += 1) {
    const date = addDaysISO(weekStartDate, offset)
    const day = dayOfWeekForISO(date)
    if (!payload.selectedStudyDays.includes(day)) continue
    total += (day === 'Sat' || day === 'Sun' ? payload.weekendHours : payload.weekdayHours) * 60
  }
  return Math.round(total)
}

export function findRoadmap(events: Event[]): RoadmapInput | null {
  const roadmapEvents = events.filter(
    (e) => e.kind === 'RoadmapCreated' || e.kind === 'RoadmapReplanned',
  )
  if (roadmapEvents.length === 0) return null
  const latest = roadmapEvents[roadmapEvents.length - 1]
  const payload = latest.payload as unknown as RoadmapCreatedPayload
  const bookings = payload.slots ? [] : foldBookingEvents(events, roadmapIdentity(latest), [])
  return toRoadmapInput(payload, bookings)
}

// UI-facing current-roadmap resolver. Terminal plans are archival, so abandoned
// or completed roadmaps stop driving Home/progress while their sessions remain.
export function findActiveRoadmap(events: Event[]): RoadmapInput | null {
  const active = deriveRoadmapLifecycle(events).active[0]
  if (!active) return null
  const bookings = active.payload.slots ? [] : deriveBookingsForRoadmap(events, active)
  return toRoadmapInput(active.payload, bookings, materialMetricsForRoadmap(events, active))
}
