// Keeps a joined room live: one private Realtime channel per room carrying
// database-originated broadcasts (room/playback, queue, participants, chat)
// plus Presence for who is connected right now. Also runs the membership
// heartbeat and recovers after disconnects (re-fetch + clock resync).
//
// Self-healing: a channel the server closes (an expired token after a long
// time in the background, for instance) is never rejoined by the client
// library, so we rebuild it ourselves. Coming back to the tab re-reads the
// room, so anything missed while away shows up at once, without a reload.

import { useEffect } from 'react'
import type { RealtimeChannel } from '@supabase/supabase-js'
import { recordServerTime, syncClock } from '@/features/playback/clock'
import { getSupabase } from '@/lib/supabase/client'
import { mapMessage, mapParticipant, mapRoom } from '@/lib/supabase/mappers'
import { useRoomStore } from '@/stores/room-store'
import type { ParticipantRow, RealtimeEvents } from '@/types/database'
import type { PresenceMeta } from '@/types/domain'
import { fetchParticipants, fetchQueue, loadRoomSnapshot } from './api'
import { forgetInvite } from './invite-storage'

const HEARTBEAT_MS = 20_000
/** Hidden for longer than this: re-read the room when the tab is shown again. */
const CATCH_UP_AFTER_MS = 3_000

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
    const topic = `room:${roomId}`
    let disposed = false
    let subscribedOnce = false
    let channel: RealtimeChannel | null = null
    let restartTimer: number | undefined
    let unhealthyBeats = 0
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
    // Drops our channel and any leftover one for this room. supabase.channel()
    // hands back an existing channel with the same topic, and subscribe() on a
    // channel that is still open or closing silently does nothing.
    const dropChannels = async () => {
      const mine = channel
      channel = null
      joined = false
      const stale = supabase.getChannels().filter((c) => c === mine || c.topic === `realtime:${topic}`)
      if (mine && !stale.includes(mine)) stale.push(mine)
      await Promise.all(stale.map((c) => supabase.removeChannel(c)))
    }

    const restart = (delayMs = 0) => {
      window.clearTimeout(restartTimer)
      restartTimer = window.setTimeout(() => {
        if (!disposed) void start()
      }, delayMs)
    }

    const start = async () => {
      await dropChannels()
      // Private channels authorise with the user's JWT (Realtime Authorization).
      await supabase.realtime.setAuth()
      if (disposed || channel) return

      const ch = supabase.channel(topic, {
        config: { private: true, presence: { key: userId } },
      })
      channel = ch

      ch
        .on('broadcast', { event: 'room' }, ({ payload }) => {
          store().setRoom(mapRoom(payload as RealtimeEvents['room']))
        })
        .on('broadcast', { event: 'invite_reset' }, () => {
          // The code we joined with no longer works. (The host has the new one.)
          const { room, me } = store()
          if (room && me?.role !== 'host') forgetInvite(room.slug)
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
          if (channel !== ch) return
          const state = ch.presenceState<{ user_id: string; online_at: string; status?: string; typing?: boolean }>()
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
          // Ignore a channel we have already replaced or removed ourselves.
          if (disposed || channel !== ch) return
          if (status === 'SUBSCRIBED') {
            store().setConnection('connected')
            joined = true
            unhealthyBeats = 0
            await ch.track(myPresence)
            // Events sent before this moment never reached us: on the first
            // connect (gap since the initial load) and on every reconnect,
            // re-read the room so nothing stays missing.
            if (subscribedOnce) void syncClock(3)
            void refreshAll()
            subscribedOnce = true
          } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
            // The library retries these by itself.
            store().setConnection(navigator.onLine ? 'reconnecting' : 'offline')
          } else if (status === 'CLOSED') {
            // Closed by the server. The library won't rejoin: build a new one.
            joined = false
            store().setConnection('reconnecting')
            restart(1500)
          }
        })
    }

    void start()

    // --------------------------------------------------------------- heartbeat
    const beat = async () => {
      // Watchdog: a channel stuck closed or failing for two beats is rebuilt.
      if (subscribedOnce && (!channel || channel.state === 'closed' || channel.state === 'errored')) {
        if (++unhealthyBeats >= 2) {
          unhealthyBeats = 0
          restart()
        }
      } else {
        unhealthyBeats = 0
      }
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

    // Back on the tab: catch up right away instead of waiting for the next
    // broadcast (phones and background tabs can lose them while away).
    let hiddenAt = document.visibilityState === 'hidden' ? Date.now() : 0
    const onVisible = () => {
      if (document.visibilityState === 'hidden') {
        hiddenAt = Date.now()
        return
      }
      void beat()
      if (hiddenAt && Date.now() - hiddenAt > CATCH_UP_AFTER_MS) void refreshAll()
      hiddenAt = 0
      if (subscribedOnce && (!channel || channel.state === 'closed')) restart()
    }
    // Restored from the back/forward cache: the socket is gone.
    const onPageShow = (e: PageTransitionEvent) => {
      if (!e.persisted) return
      void refreshAll()
      restart()
    }
    const onOnline = () => {
      store().setConnection('reconnecting')
      void beat()
      void refreshAll()
    }
    const onOffline = () => store().setConnection('offline')
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('pageshow', onPageShow)
    window.addEventListener('online', onOnline)
    window.addEventListener('offline', onOffline)

    return () => {
      disposed = true
      store().setPresenceUpdater(null)
      refreshQueue.cancel()
      refreshParticipants.cancel()
      window.clearInterval(heartbeat)
      window.clearTimeout(restartTimer)
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('pageshow', onPageShow)
      window.removeEventListener('online', onOnline)
      window.removeEventListener('offline', onOffline)
      const ch = channel
      channel = null
      if (ch) void supabase.removeChannel(ch)
    }
  }, [roomId, userId])
}
