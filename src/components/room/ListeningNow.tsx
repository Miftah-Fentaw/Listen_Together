import { Avatar } from '@/components/common/Avatar'
import { useNow } from '@/hooks/useNow'
import { cn } from '@/lib/utils'
import { selectIsHost, selectOnlineCount, useRoomStore } from '@/stores/room-store'
import type { Participant } from '@/types/domain'
import { ParticipantMenu } from './ParticipantMenu'
import { listenerState, toneDot } from './status'

function Tile({ p, interactive }: { p: Participant; interactive: boolean }) {
  const presence = useRoomStore((s) => s.presence[p.userId])
  const isMe = useRoomStore((s) => s.me?.id === p.id)
  const now = useNow(15_000)
  const state = listenerState(p, presence, now)
  const label = p.role === 'host' && state.kind === 'listening' ? 'Host' : state.label
  const tile = (
    <button
      type="button"
      disabled={!interactive}
      className={cn(
        'flex w-[6.5rem] shrink-0 flex-col items-center gap-2 rounded-2xl border border-white/[0.07] bg-card px-2 pt-4 pb-3 transition-colors outline-none',
        interactive && 'hover:border-white/15 focus-visible:ring-3 focus-visible:ring-ring/50 data-[state=open]:border-brand data-[state=open]:bg-brand/10',
        !presence && 'opacity-60',
      )}
      aria-label={interactive ? `Manage ${p.nickname}` : undefined}
    >
      <Avatar name={p.nickname} seed={p.userId} size="lg" host={p.role === 'host'} />
      <span className="max-w-full truncate text-sm font-semibold">
        {p.nickname}
        {isMe && <span className="sr-only"> (you)</span>}
      </span>
      <span className="flex max-w-full items-center gap-1.5 truncate text-[0.7rem] text-muted-foreground">
        <span className={cn('size-1.5 shrink-0 rounded-full', p.role === 'host' ? 'bg-amber-400' : toneDot(state.tone))} aria-hidden />
        {label}
      </span>
    </button>
  )
  return interactive ? <ParticipantMenu participant={p}>{tile}</ParticipantMenu> : tile
}

export function ListeningNow({ onSeeAll }: { onSeeAll?: () => void }) {
  const participants = useRoomStore((s) => s.participants)
  const presence = useRoomStore((s) => s.presence)
  const online = useRoomStore(selectOnlineCount)
  const isHost = useRoomStore(selectIsHost)
  const me = useRoomStore((s) => s.me)
  const shown = [...participants].sort((a, b) => Number(Boolean(presence[b.userId])) - Number(Boolean(presence[a.userId])))

  return (
    <section aria-label="Listening now" className="border-t border-white/[0.07] pt-5">
      <div className="mb-4 flex items-center justify-between">
        <h3 className="font-semibold">
          Listening now <span className="ml-1.5 text-sm text-subtle">{online}</span>
        </h3>
        {onSeeAll && (
          <button type="button" onClick={onSeeAll} className="text-sm font-semibold text-violet-400 hover:text-violet-300">
            See all
          </button>
        )}
      </div>
      <div className="no-scrollbar -mx-1 flex gap-3 overflow-x-auto px-1 pb-1">
        {shown.map((p) => (
          <Tile key={p.id} p={p} interactive={isHost && p.id !== me?.id} />
        ))}
      </div>
    </section>
  )
}

export function KeyboardHints() {
  const isHost = useRoomStore(selectIsHost)
  const hints = [
    ...(isHost ? [{ keys: 'Space', label: 'Play / pause' }, { keys: '← →', label: 'Seek 10s' }] : []),
    { keys: 'M', label: 'Mute' },
  ]
  return (
    <div className="mt-5 flex flex-wrap gap-5 text-xs text-subtle">
      {hints.map((h) => (
        <span key={h.label} className="flex items-center gap-2">
          <kbd className="rounded-md border border-white/10 bg-white/[0.05] px-1.5 py-0.5 font-sans text-[0.68rem] font-semibold text-muted-foreground">{h.keys}</kbd>
          {h.label}
        </span>
      ))}
    </div>
  )
}
