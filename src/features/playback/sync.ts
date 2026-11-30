// Pure playback-sync math, kept free of React and the YouTube API so it is
// easy to reason about and test.

import type { PlaybackState } from '@/types/domain'

/** Drift (seconds) beyond which a playing client hard-seeks back into sync. */
export const DRIFT_TOLERANCE = 0.9
/** Minimum time between corrective seeks, so a buffering player isn't hammered. */
export const SEEK_COOLDOWN_MS = 3500
/** How long a player may sit paused/unstarted while it should be playing before we ask for a tap. */
export const BLOCKED_AFTER_MS = 2500

/** Where the room should be right now, in seconds into the current track. */
export function expectedPosition(state: PlaybackState, serverNowMs: number): number {
  if (state.status !== 'playing') return state.position
  const elapsed = Math.max(0, (serverNowMs - state.updatedAt) / 1000)
  return state.position + elapsed
}

export function driftOf(actual: number, expected: number): number {
  return actual - expected
}

export function needsCorrection(actual: number, expected: number, tolerance = DRIFT_TOLERANCE): boolean {
  return Math.abs(actual - expected) > tolerance
}
