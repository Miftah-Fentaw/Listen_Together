import { useEffect, useState } from 'react'
import { Navigate, useNavigate, useParams } from 'react-router'
import { ArrowRight, Check, Lock, ShieldCheck } from 'lucide-react'
import { InviteShare } from '@/components/share/InviteShare'
import { Button } from '@/components/ui/button'
import { fetchRoomBySlug } from '@/features/rooms/api'
import { getInvite, inviteLink } from '@/features/rooms/invite-storage'
import { capacityLabel } from '@/lib/constants'
import type { Room } from '@/types/domain'

/** Shown right after creating a private room: the code and link to share. */
export function RoomReadyPage() {
  const { slug = '' } = useParams()
  const navigate = useNavigate()
  const [code] = useState(() => getInvite(slug))
  const [room, setRoom] = useState<Room | null>(null)

  useEffect(() => {
    fetchRoomBySlug(slug)
      .then(setRoom)
      .catch(() => undefined)
  }, [slug])

  if (!code) return <Navigate to={`/r/${slug}`} replace />

  return (
    <div className="relative overflow-hidden">
      <div className="glow-hero pointer-events-none absolute inset-x-0 top-10 -z-10 h-[42rem]" />
      <div className="mx-auto flex w-full max-w-[46rem] flex-col items-center px-4 pt-14 pb-20 text-center">
        <span className="flex size-[4.5rem] items-center justify-center rounded-full border border-live/30 bg-live/10 text-green-400">
          <Check className="size-8" strokeWidth={2.5} aria-hidden />
        </span>
        <h1 className="mt-8 text-4xl font-bold tracking-tight sm:text-5xl">Your private room is ready</h1>
        <p className="mt-3 text-lg text-muted-foreground">
          Share the code or the link. Only people with an invite can find and join this room.
        </p>
        {room && (
          <span className="mt-8 inline-flex items-center gap-2 rounded-full border border-brand/30 bg-brand/10 px-3.5 py-1.5 text-sm font-semibold text-violet-300">
            <Lock className="size-3.5" aria-hidden />
            {room.name} · Private · {room.maxParticipants >= 500 ? 'no limit' : `up to ${capacityLabel(room.maxParticipants)} people`}
          </span>
        )}

        <div className="mt-8 w-full rounded-[1.75rem] border border-white/[0.07] bg-card p-6 text-left sm:p-10">
          <InviteShare code={code} url={inviteLink(code)} roomName={room?.name ?? 'my room'} />
          <Button size="2xl" className="mt-8 w-full" onClick={() => navigate(`/r/${slug}`, { state: { justCreated: true } })}>
            <ArrowRight data-icon="inline-start" />
            Enter room as host
          </Button>
        </div>

        <p className="mt-8 flex max-w-xl items-start gap-3 text-left text-sm text-subtle">
          <ShieldCheck className="mt-0.5 size-4 shrink-0" aria-hidden />
          Invite codes are stored hashed and never appear in public search. You can reset the code anytime from room settings.
        </p>
      </div>
    </div>
  )
}
