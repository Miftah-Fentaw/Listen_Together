// Server clock estimation.
//
// Playback state is stamped with the database clock. To extrapolate the
// current position each client needs (server_now - local_now). We sample the
// server time, assume the response was produced halfway through the round
// trip (NTP-style), and trust the sample with the smallest round trip.

import { getSupabase } from '@/lib/supabase/client'

interface Sample {
  offset: number
  rtt: number
  at: number
}

let best: Sample | null = null

/** Epoch milliseconds on the server's clock (best estimate). */
export function serverNow(): number {
  return Date.now() + (best?.offset ?? 0)
}

export function clockOffset(): number {
  return best?.offset ?? 0
}

/** Feed a server timestamp observed between local times t0 and t1. */
export function recordServerTime(serverTime: number, t0: number, t1: number): void {
  if (!Number.isFinite(serverTime)) return
  const rtt = Math.max(0, t1 - t0)
  const offset = serverTime - (t0 + t1) / 2
  const now = Date.now()
  // Prefer tighter samples, but let old ones age out (clocks drift, networks change).
  const stale = !best || now - best.at > 5 * 60_000
  if (stale || rtt <= best!.rtt * 1.25) {
    best = { offset, rtt, at: now }
  }
}

export async function syncClock(samples = 4): Promise<void> {
  const supabase = getSupabase()
  for (let i = 0; i < samples; i++) {
    const t0 = Date.now()
    const { data, error } = await supabase.rpc('server_time')
    const t1 = Date.now()
    if (error) return
    recordServerTime(Number(data), t0, t1)
  }
}
