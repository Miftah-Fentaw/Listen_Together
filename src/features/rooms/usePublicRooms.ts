import { useCallback, useEffect, useRef, useState } from 'react'
import { isSupabaseConfigured } from '@/lib/supabase/client'
import type { PublicRoomSummary } from '@/types/domain'
import { listPublicRooms, type RoomSort } from './api'

interface Params {
  search?: string
  sort?: RoomSort
  activeOnly?: boolean
  limit?: number
  genre?: string | null
  /** Auto-refresh interval; listener counts change constantly. */
  refreshMs?: number
}

export function usePublicRooms({ search = '', sort = 'popular', activeOnly = true, limit = 24, genre = null, refreshMs = 15_000 }: Params) {
  const [rooms, setRooms] = useState<PublicRoomSummary[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(isSupabaseConfigured)
  const requestId = useRef(0)

  const load = useCallback(
    async (background = false) => {
      if (!isSupabaseConfigured) return
      const id = ++requestId.current
      if (!background) setLoading(true)
      try {
        const data = await listPublicRooms({ search, sort, activeOnly, limit, genre })
        if (id !== requestId.current) return
        setRooms(data)
        setError(null)
      } catch (err) {
        if (id !== requestId.current) return
        if (!background) setError(err instanceof Error ? err.message : 'Could not load rooms.')
      } finally {
        if (id === requestId.current) setLoading(false)
      }
    },
    [search, sort, activeOnly, limit, genre],
  )

  useEffect(() => {
    void load()
    if (!refreshMs) return
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void load(true)
    }, refreshMs)
    return () => window.clearInterval(timer)
  }, [load, refreshMs])

  return { rooms, loading, error, reload: () => load() }
}
