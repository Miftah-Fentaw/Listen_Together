import { useEffect, useState } from 'react'
import { Navigate, useNavigate, useParams } from 'react-router'
import { ArrowRight, Check, Lock, ShieldCheck } from 'lucide-react'
import { InviteShare } from '@/components/share/InviteShare'
import { PAGE, PANEL } from '@/components/layout/page'
import { Button } from '@/components/ui/button'
import { fetchRoomBySlug } from '@/features/rooms/api'
import { getInvite, inviteLink } from '@/features/rooms/invite-storage'
import { usePageSeo } from '@/hooks/usePageSeo'
import { capacityLabel } from '@/lib/constants'
import type { Room } from '@/types/domain'

/** Shown right after creating a private room: the code and link to share. */
export function RoomReadyPage() {
  const { slug = '' } = useParams()
  usePageSeo({
    title: 'Private Room Ready',
    description: 'Share your private VibeShare room invite code, link, or QR code with friends.',
    path: `/r/${slug}/ready`,
    noindex: true,
  })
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
    <div className={`${PAGE} pt-2 lg:pt-8`}>
      <div className="mx-auto flex w-full max-w-[40rem] flex-col items-center pt-6 text-center">
        <span className="flex size-16 items-center justify-center rounded-full bg-brand text-brand-foreground shadow-[0_0_40px_-6px_rgb(91_212_138/0.6)]">
          <Check className="size-7" strokeWidth={2.75} aria-hidden />
        </span>
        <h1 className="mt-6 text-3xl font-bold tracking-tight sm:text-[2.5rem]">Your private room is ready</h1>
        <p className="mt-3 text-muted-foreground">
          Share the code or the link. Only people with an invite can find and join this room.
        </p>
        {room && (
          <span className="mt-6 inline-flex items-center gap-2 rounded-full bg-white/10 px-3.5 py-1.5 text-sm font-semibold">
            <Lock className="size-3.5" aria-hidden />
            {room.name} · Private · {room.maxParticipants >= 500 ? 'no limit' : `up to ${capacityLabel(room.maxParticipants)} people`}
          </span>
        )}

        <div className={`${PANEL} mt-7 w-full p-6 text-left sm:p-8`}>
          <InviteShare code={code} url={inviteLink(code)} roomName={room?.name ?? 'my room'} />
          <Button variant="brand" size="2xl" className="mt-8 w-full" onClick={() => navigate(`/r/${slug}`, { state: { justCreated: true } })}>
            <ArrowRight data-icon="inline-start" />
            Enter room as host
          </Button>
        </div>

        <p className="mt-6 flex max-w-xl items-start gap-3 text-left text-sm text-subtle">
          <ShieldCheck className="mt-0.5 size-4 shrink-0" aria-hidden />
          Invite codes are stored hashed and never appear in public search. You can reset the code anytime from room settings.
        </p>
      </div>
    </div>
  )
}
