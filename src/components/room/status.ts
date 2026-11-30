import type { Participant, PresenceMeta } from '@/types/domain'

export type ListenerTone = 'live' | 'amber' | 'violet' | 'muted'

export interface ListenerState {
  label: string
  tone: ListenerTone
  kind: 'listening' | 'buffering' | 'joined' | 'away' | 'paused' | 'blocked'
}

const DOT: Record<ListenerTone, string> = {
  live: 'bg-live',
  amber: 'bg-amber-400',
  violet: 'bg-violet-400',
  muted: 'bg-zinc-500',
}

export function toneDot(tone: ListenerTone) {
  return DOT[tone]
}

function minutesAgo(iso: string, now: number) {
  return Math.max(1, Math.round((now - Date.parse(iso)) / 60_000))
}

/** "Listening", "Buffering…", "Joined just now", "Away · 3 min" … */
export function listenerState(p: Participant, presence: PresenceMeta | undefined, now: number): ListenerState {
  if (!presence) return { label: `Away · ${minutesAgo(p.lastSeenAt, now)} min`, tone: 'muted', kind: 'away' }
  if (now - Date.parse(p.joinedAt) < 60_000) return { label: 'Joined just now', tone: 'violet', kind: 'joined' }
  switch (presence.status) {
    case 'buffering':
      return { label: 'Buffering…', tone: 'amber', kind: 'buffering' }
    case 'blocked':
      return { label: 'Needs a tap', tone: 'amber', kind: 'blocked' }
    case 'paused':
    case 'idle':
      return { label: 'In the room', tone: 'live', kind: 'paused' }
    default:
      return { label: 'Listening', tone: 'live', kind: 'listening' }
  }
}

export function joinedAgo(iso: string, now: number): string {
  const min = Math.round((now - Date.parse(iso)) / 60_000)
  if (min < 1) return 'Joined just now'
  if (min < 60) return `Joined ${min} min ago`
  const h = Math.round(min / 60)
  return `Joined ${h} h ago`
}
