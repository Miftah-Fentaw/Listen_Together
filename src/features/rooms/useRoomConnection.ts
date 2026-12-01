// Keeps a joined room live: one private Realtime channel per room carrying
// database-originated broadcasts (room/playback, queue, participants, chat)
// plus Presence for who is connected right now. Also runs the membership
// heartbeat and recovers after disconnects (re-fetch + clock resync).

import { useEffect } from 'react'
import type { RealtimeChannel } from '@supabase/supabase-js'
import { recordServerTime, syncClock } from '@/features/playback/clock'
import { getSupabase } from '@/lib/supabase/client'
import { mapMessage, mapParticipant, mapRoom } from '@/lib/supabase/mappers'
import { useRoomStore } from '@/stores/room-store'
import type { ParticipantRow, RealtimeEvents } from '@/types/database'
import type { PresenceMeta } from '@/types/domain'
import { fetchParticipants, fetchQueue, loadRoomSnapshot } from './api'

const HEARTBEAT_MS = 20_000

function debounce(fn: () => void, ms: number) {
  let timer: number | undefined
  const run = () => {
    window.clearTimeout(timer)
    timer = window.setTimeout(fn, ms)
  }
  run.cancel = () => window.clearTimeout(timer)
  return run
}

export function useRoomConnection(roomId: string | null, userId: string | null) {
  useEffect(() => {
    if (!roomId || !userId) return
    const supabase = getSupabase()
    const store = useRoomStore.getState
    let disposed = false
    let subscribedOnce = false
    let channel: RealtimeChannel | null = null
    // Our own presence payload: who we are, plus listener status and typing.
    let myPresence: Record<string, unknown> = { user_id: userId, online_at: new Date().toISOString(), status: 'idle' }
    let joined = false
    store().setPresenceUpdater((patch) => {
      myPresence = { ...myPresence, ...patch }
      if (joined) void channel?.track(myPresence)
    })

    const refreshAll = async () => {
      try {
        const snapshot = await loadRoomSnapshot(roomId)
        if (disposed) return
        if (!snapshot) store().setExitReason('closed')
        else store().hydrate(snapshot)
      } catch {
        /* next reconnect or heartbeat will retry */
      }
    }

    const refreshQueue = debounce(async () => {
      try {
        const queue = await fetchQueue(roomId)
        if (!disposed) store().setQueue(queue)
      } catch {
        /* ignore; next event retries */
      }
    }, 120)

    const refreshParticipants = debounce(async () => {
      try {
        const list = await fetchParticipants(roomId)
        if (!disposed) store().setParticipants(list)
      } catch {
        /* ignore */
      }
    }, 300)

    // ---------------------------------------------------------------- realtime
    const start = async () => {
      // Private channels authorise with the user's JWT (Realtime Authorization).
      await supabase.realtime.setAuth()
      if (disposed) return

      channel = supabase.channel(`room:${roomId}`, {
        config: { private: true, presence: { key: userId } },
      })

      channel
        .on('broadcast', { event: 'room' }, ({ payload }) => {
          store().setRoom(mapRoom(payload as RealtimeEvents['room']))
        })
        .on('broadcast', { event: 'participant' }, ({ payload }) => {
          const { op, participant } = payload as RealtimeEvents['participant']
          const mapped = mapParticipant(participant)
          if (op === 'DELETE' && mapped.userId === userId) {
            // We were removed (kicked) — or left from another tab.
            store().setExitReason('kicked')
            return
          }
          store().applyParticipantEvent(op, mapped)
        })
        .on('broadcast', { event: 'queue' }, () => refreshQueue())
        .on('broadcast', { event: 'message' }, ({ payload }) => {
          store().addMessage(mapMessage(payload as RealtimeEvents['message']))
        })
        .on('broadcast', { event: 'room_closed' }, () => {
          store().setExitReason('closed')
        })
        .on('presence', { event: 'sync' }, () => {
          if (!channel) return
          const state = channel.presenceState<{ user_id: string; online_at: string; status?: string; typing?: boolean }>()
          const presence: Record<string, PresenceMeta> = {}
          for (const metas of Object.values(state)) {
            for (const meta of metas) {
              if (!meta.user_id) continue
              presence[meta.user_id] = {
                userId: meta.user_id,
                onlineAt: meta.online_at,
                status: meta.status as PresenceMeta['status'],
                typing: Boolean(meta.typing),
              }
            }
          }
          store().setPresence(presence)
          // Someone we don't know yet is present: refresh the member list.
          const known = new Set(store().participants.map((p) => p.userId))
          if (Object.keys(presence).some((id) => !known.has(id))) refreshParticipants()
        })
        .subscribe(async (status) => {
          if (disposed) return
          if (status === 'SUBSCRIBED') {
            store().setConnection('connected')
            joined = true
            await channel?.track(myPresence)
            // Events sent before this moment never reached us: on the first
            // connect (gap since the initial load) and on every reconnect,
            // re-read the room so nothing stays missing.
            if (subscribedOnce) void syncClock(3)
            void refreshAll()
            subscribedOnce = true
          } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
            store().setConnection(navigator.onLine ? 'reconnecting' : 'offline')
          } else if (status === 'CLOSED') {
            store().setConnection('reconnecting')
          }
        })
    }

    void start()

    // --------------------------------------------------------------- heartbeat
    const beat = async () => {
      const t0 = Date.now()
      const { data, error } = await supabase.rpc('heartbeat', { p_room_id: roomId })
      const t1 = Date.now()
      if (disposed || error || !data) return
      const result = data as { member: boolean; participant?: ParticipantRow; server_time: number }
      recordServerTime(Number(result.server_time), t0, t1)
      if (!result.member) {
        store().setExitReason('removed')
        return
      }
      if (result.participant) {
        const me = mapParticipant(result.participant)
        const known = store().me
        if (!known || known.role !== me.role || known.nickname !== me.nickname) refreshParticipants()
      }
    }

    void syncClock()
    void beat()
    const heartbeat = window.setInterval(beat, HEARTBEAT_MS)

    const onVisible = () => {
      if (document.visibilityState === 'visible') void beat()
    }
    const onOnline = () => {
      store().setConnection('reconnecting')
      void beat()
      void refreshAll()
    }
    const onOffline = () => store().setConnection('offline')
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('online', onOnline)
    window.addEventListener('offline', onOffline)

    return () => {
      disposed = true
      store().setPresenceUpdater(null)
      refreshQueue.cancel()
      refreshParticipants.cancel()
      window.clearInterval(heartbeat)
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('online', onOnline)
      window.removeEventListener('offline', onOffline)
      if (channel) void supabase.removeChannel(channel)
    }
  }, [roomId, userId])
}
