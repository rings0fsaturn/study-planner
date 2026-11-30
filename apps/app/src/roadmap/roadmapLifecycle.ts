import type { Event } from '../events/EventStore'
import type {
  RoadmapCreatedPayload,
  RoadmapMarkedAbandonedPayload,
  RoadmapMarkedCompletePayload,
  RoadmapReplannedPayload,
} from '../sync/types'
import {
  countCompletedBookings,
  deriveBookingsForRoadmap,
  mapSessions,
  matchSessionsToSlots,
} from '../progress/eventProjections'

type RoadmapPayload = RoadmapCreatedPayload | RoadmapReplannedPayload

export type RoadmapLifecycleStatus = 'active' | 'completed' | 'abandoned'

export interface RoadmapLifecycleEntry {
  roadmapCreatedAt: string
  eventKind: 'RoadmapCreated' | 'RoadmapReplanned'
  status: RoadmapLifecycleStatus
  payload: RoadmapPayload
  title: string
  startDate: string
  deadline: string
  weeks: number
  totalSlots: number
  completedSlots: number
  percentComplete: number
  resolvedAt?: string
  reason?: string
}

export interface RoadmapLifecycleGroups {
  active: RoadmapLifecycleEntry[]
  completed: RoadmapLifecycleEntry[]
  abandoned: RoadmapLifecycleEntry[]
  all: RoadmapLifecycleEntry[]
}

interface TerminalEvent {
  kind: 'RoadmapMarkedComplete' | 'RoadmapMarkedAbandoned'
  createdAt: string
  payload: RoadmapMarkedCompletePayload | RoadmapMarkedAbandonedPayload
}

interface RoadmapSnapshot {
  roadmapCreatedAt: string
  latestEvent: Event
  payload: RoadmapPayload
}

function isRoadmapEvent(event: Event): boolean {
  return event.kind === 'RoadmapCreated' || event.kind === 'RoadmapReplanned'
}

function isTerminalEvent(event: Event): event is Event & TerminalEvent {
  return event.kind === 'RoadmapMarkedComplete' || event.kind === 'RoadmapMarkedAbandoned'
}

function eventTime(event: { createdAt: string }): number {
  return new Date(event.createdAt).getTime()
}

function terminalTime(event: TerminalEvent): number {
  return new Date(event.payload.resolvedAt || event.createdAt).getTime()
}

function latestTerminalFor(
  roadmapCreatedAt: string,
  terminals: TerminalEvent[],
): TerminalEvent | null {
  const roadmapTime = new Date(roadmapCreatedAt).getTime()

  return (
    terminals
      .filter(
        (event) =>
          event.payload.roadmapCreatedAt === roadmapCreatedAt && eventTime(event) >= roadmapTime,
      )
      .sort((a, b) => terminalTime(b) - terminalTime(a))[0] ?? null
  )
}

function roadmapIdentity(event: Event): string {
  if (event.kind !== 'RoadmapReplanned') return event.createdAt

  const originalCreatedAt = event.payload.roadmapCreatedAt
  return typeof originalCreatedAt === 'string' ? originalCreatedAt : event.createdAt
}

function entryTitle(payload: RoadmapCreatedPayload): string {
  return payload.purpose?.trim() || 'Roadmap'
}

export function deriveRoadmapLifecycle(events: Event[]): RoadmapLifecycleGroups {
  const roadmapEvents = events.filter(isRoadmapEvent).sort((a, b) => eventTime(a) - eventTime(b))
  const terminals = events.filter(isTerminalEvent).sort((a, b) => eventTime(a) - eventTime(b))
  const snapshotsByIdentity = new Map<string, RoadmapSnapshot>()
  for (const event of roadmapEvents) {
    const identity = roadmapIdentity(event)
    const existing = snapshotsByIdentity.get(identity)
    if (existing && eventTime(existing.latestEvent) > eventTime(event)) {
      continue
    }

    snapshotsByIdentity.set(identity, {
      roadmapCreatedAt: identity,
      latestEvent: event,
      payload: event.payload as unknown as RoadmapPayload,
    })
  }

  const snapshots = [...snapshotsByIdentity.values()]
  const activeIdentity =
    snapshots
      .filter((snapshot) => latestTerminalFor(snapshot.roadmapCreatedAt, terminals) === null)
      .sort(
        (a, b) => new Date(b.roadmapCreatedAt).getTime() - new Date(a.roadmapCreatedAt).getTime(),
      )[0]?.roadmapCreatedAt ?? null

  const sessions = mapSessions(events)
  const all = snapshots
    .map((snapshot) => {
      const payload = snapshot.payload
      const terminal = latestTerminalFor(snapshot.roadmapCreatedAt, terminals)
      const bookings = payload.slots
        ? null
        : deriveBookingsForRoadmap(events, {
            payload,
            roadmapCreatedAt: snapshot.roadmapCreatedAt,
          })
      const totalSlots = payload.slots?.length ?? bookings?.length ?? 0
      // D-06: a session outside the roadmap window never counts toward a slot.
      const completedSlots = payload.slots
        ? matchSessionsToSlots(sessions, payload.slots, {
            startDate: payload.startDate,
            deadline: payload.deadline,
          }).length
        : countCompletedBookings(sessions, bookings ?? [])
      const percentComplete = totalSlots === 0 ? 0 : Math.round((completedSlots / totalSlots) * 100)

      let status: RoadmapLifecycleStatus | null = null
      if (terminal?.kind === 'RoadmapMarkedComplete') {
        status = 'completed'
      } else if (terminal?.kind === 'RoadmapMarkedAbandoned') {
        status = 'abandoned'
      } else if (snapshot.roadmapCreatedAt === activeIdentity) {
        status = 'active'
      }

      if (status === null) return null

      const entry: RoadmapLifecycleEntry = {
        roadmapCreatedAt: snapshot.roadmapCreatedAt,
        eventKind: snapshot.latestEvent.kind as 'RoadmapCreated' | 'RoadmapReplanned',
        status,
        payload,
        title: entryTitle(payload),
        startDate: payload.startDate,
        deadline: payload.deadline,
        weeks: payload.weeks,
        totalSlots,
        completedSlots,
        percentComplete,
      }

      if (terminal?.payload.resolvedAt !== undefined) {
        entry.resolvedAt = terminal.payload.resolvedAt
      }
      if (terminal?.payload.reason !== undefined) {
        entry.reason = terminal.payload.reason
      }

      return entry
    })
    .filter((entry): entry is RoadmapLifecycleEntry => entry !== null)
    .sort((a, b) => new Date(b.roadmapCreatedAt).getTime() - new Date(a.roadmapCreatedAt).getTime())

  return {
    active: all.filter((entry) => entry.status === 'active'),
    completed: all.filter((entry) => entry.status === 'completed'),
    abandoned: all.filter((entry) => entry.status === 'abandoned'),
    all,
  }
}
