import { Clock3, Crown, Headphones, Loader2, MoreVertical, MicOff } from 'lucide-react'
import { useShallow } from 'zustand/react/shallow'
import { Avatar } from '@/components/common/Avatar'
import { FieldLabel } from '@/components/common/Pills'
import { useNow } from '@/hooks/useNow'
import { formatRelative } from '@/lib/format'
import { cn } from '@/lib/utils'
import { selectIsHost, selectOnlineCount, useRoomStore } from '@/stores/room-store'
import { ParticipantMenu } from './ParticipantMenu'
import { listenerState, toneDot } from './status'

export function PeopleView() {
  const participants = useRoomStore((s) => s.participants)
  const presence = useRoomStore((s) => s.presence)
  const me = useRoomStore((s) => s.me)
  const isHost = useRoomStore(selectIsHost)
  const online = useRoomStore(selectOnlineCount)
  const activity = useRoomStore(
    useShallow((s) =>
      s.messages
        .filter((m) => m.kind === 'system' && (m.meta.type === 'joined' || m.meta.type === 'left' || m.meta.type === 'queue_add'))
        .slice(-4)
        .reverse(),
    ),
  )
  const now = useNow(15_000)
  const sorted = [...participants].sort((a, b) => a.joinedAt.localeCompare(b.joinedAt))

  return (
    <div className="scroll-thin -mx-1 flex min-h-0 flex-1 flex-col overflow-y-auto px-1">
      <div className="flex items-center justify-between py-3">
        <FieldLabel>In the room · {online}</FieldLabel>
        <span className="text-xs text-subtle">Sorted by join time</span>
      </div>
      <ul className="flex flex-col">
        {sorted.map((p) => {
          const state = listenerState(p, presence[p.userId], now)
          const isMe = p.id === me?.id
          const Icon = state.kind === 'buffering' ? Loader2 : state.kind === 'joined' || state.kind === 'away' ? Clock3 : Headphones
          return (
            <li key={p.id} className="flex items-center gap-3 border-b border-white/[0.06] py-3 last:border-0">
              <Avatar name={p.nickname} seed={p.userId} size="lg" className={cn(state.kind === 'away' && 'opacity-60')} />
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-2">
                  <span className="truncate font-semibold">
                    {p.nickname}
                    {isMe && ' (you)'}
                  </span>
                  {p.role === 'host' && (
                    <span className="inline-flex h-5 items-center gap-1 rounded-md bg-amber-400/15 px-1.5 text-[0.7rem] font-semibold text-amber-300">
                      <Crown className="size-3" aria-hidden />
                      Host
                    </span>
                  )}
                  {p.chatMuted && <MicOff className="size-3.5 text-subtle" aria-label="Muted in chat" />}
                </p>
                <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <span className={cn('size-1.5 rounded-full', toneDot(state.tone))} aria-hidden />
                  {p.role === 'host' && state.kind === 'listening' ? 'Host · Listening' : state.label}
                </p>
              </div>
              <Icon
                className={cn(
                  'size-5 shrink-0',
                  state.kind === 'buffering' && 'animate-spin text-amber-400',
                  state.kind === 'listening' && 'text-green-400',
                  state.kind === 'joined' && 'text-violet-400',
                  (state.kind === 'away' || state.kind === 'paused' || state.kind === 'blocked') && 'text-subtle',
                )}
                aria-hidden
              />
              {isHost && !isMe ? (
                <ParticipantMenu participant={p}>
                  <button type="button" className="flex size-8 items-center justify-center rounded-full text-muted-foreground hover:bg-white/10" aria-label={`Manage ${p.nickname}`}>
                    <MoreVertical className="size-4.5" />
                  </button>
                </ParticipantMenu>
              ) : (
                <span className="w-8" />
              )}
            </li>
          )
        })}
      </ul>

      {activity.length > 0 && (
        <div className="mt-4 mb-2 rounded-2xl border border-white/[0.07] bg-card p-4">
          <FieldLabel>Recent activity</FieldLabel>
          <ul className="mt-3 flex flex-col gap-2 text-xs text-muted-foreground">
            {activity.map((m) => (
              <li key={m.id} className="flex items-center gap-2">
                <span
                  className={cn('size-1.5 shrink-0 rounded-full', m.meta.type === 'joined' ? 'bg-live' : m.meta.type === 'left' ? 'bg-zinc-500' : 'bg-violet-400')}
                  aria-hidden
                />
                <span className="truncate">
                  {m.meta.type === 'queue_add' ? `${m.meta.nickname} added ${m.meta.title}` : m.content}
                </span>
                <span className="ml-auto shrink-0 text-subtle">{formatRelative(m.createdAt)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}
