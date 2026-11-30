import { useEffect, useRef, useState } from 'react'
import { CircleCheck, Loader2, WifiOff } from 'lucide-react'
import { useRoomStore } from '@/stores/room-store'

/** "Reconnecting… / Back in sync" strip from the States & Feedback design. */
export function ConnectionBanner() {
  const connection = useRoomStore((s) => s.connection)
  const [backInSync, setBackInSync] = useState(false)
  const wasDown = useRef(false)

  useEffect(() => {
    if (connection === 'reconnecting' || connection === 'offline') {
      wasDown.current = true
      return
    }
    if (connection === 'connected' && wasDown.current) {
      wasDown.current = false
      setBackInSync(true)
      const t = window.setTimeout(() => setBackInSync(false), 3500)
      return () => window.clearTimeout(t)
    }
  }, [connection])

  if (connection === 'reconnecting' || connection === 'offline') {
    return (
      <div className="mx-4 mt-3 flex items-center gap-3 rounded-2xl border border-amber-400/30 bg-amber-400/[0.08] px-4 py-3 text-sm lg:mx-6" role="status">
        <WifiOff className="size-5 shrink-0 text-amber-300" aria-hidden />
        <div className="flex-1">
          <p className="font-semibold text-amber-200">{connection === 'offline' ? 'You’re offline' : 'Reconnecting…'}</p>
          <p className="text-xs text-amber-200/70">Rejoining the room and catching up. Your nickname and tracks stay yours.</p>
        </div>
        <Loader2 className="size-5 animate-spin text-amber-300" aria-hidden />
      </div>
    )
  }
  if (backInSync) {
    return (
      <div className="mx-4 mt-3 flex items-center gap-3 rounded-2xl border border-live/30 bg-live/[0.08] px-4 py-3 text-sm lg:mx-6" role="status">
        <CircleCheck className="size-5 shrink-0 text-green-400" aria-hidden />
        <div>
          <p className="font-semibold text-green-300">Back in sync</p>
          <p className="text-xs text-green-200/70">Caught up with the host.</p>
        </div>
      </div>
    )
  }
  return null
}
