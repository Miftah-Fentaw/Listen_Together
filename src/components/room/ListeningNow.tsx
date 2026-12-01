import { Avatar } from '@/components/common/Avatar'
import { SectionHeader } from '@/components/common/Pills'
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
        'group flex w-[5.75rem] shrink-0 flex-col items-center gap-2 rounded-2xl px-1 py-2 transition-colors outline-none',
        interactive && 'hover:bg-white/[0.06] focus-visible:ring-3 focus-visible:ring-ring/50 data-[state=open]:bg-white/[0.08]',
        !presence && 'opacity-55',
      )}
      aria-label={interactive ? `Manage ${p.nickname}` : undefined}
    >
      <span className="relative">
        <Avatar name={p.nickname} seed={p.userId} size="xl" host={p.role === 'host'} className="[--avatar-ring:#1b1b18]" />
        <span
          className={cn('absolute right-0.5 bottom-0.5 size-3 rounded-full ring-[3px] ring-[#2a2924]', p.role === 'host' ? 'bg-warn' : toneDot(state.tone))}
          aria-hidden
        />
      </span>
      <span className="max-w-full truncate text-sm font-medium">
        {p.nickname}
        {isMe && <span className="text-muted-foreground"> (you)</span>}
      </span>
      <span className="-mt-1.5 max-w-full truncate text-[0.7rem] text-muted-foreground">{label}</span>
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
    <section aria-label="Listening now">
      <SectionHeader
        title={
          <>
            Listening now <span className="ml-1 text-base font-medium text-subtle tabular-nums">{online}</span>
          </>
        }
        action={
          onSeeAll && (
            <button type="button" onClick={onSeeAll} className="font-medium hover:text-foreground">
              See all
            </button>
          )
        }
      />
      <div className="no-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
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
    <div className="mt-6 flex flex-wrap gap-5 px-1 text-xs text-subtle">
      {hints.map((h) => (
        <span key={h.label} className="flex items-center gap-2">
          <kbd className="rounded-md bg-white/[0.08] px-1.5 py-0.5 font-sans text-[0.68rem] font-semibold text-muted-foreground">{h.keys}</kbd>
          {h.label}
        </span>
      ))}
    </div>
  )
}
