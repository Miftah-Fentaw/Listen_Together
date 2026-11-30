import { useState } from 'react'
import { useNavigate } from 'react-router'
import { Headphones, Loader2, RefreshCw, Users } from 'lucide-react'
import { Art } from '@/components/common/Art'
import { NicknameInput } from '@/components/common/NicknameInput'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet'
import { normalizeNickname, validateNickname } from '@/features/authentication/nickname'
import { joinRoom } from '@/features/rooms/api'
import { saveInvite } from '@/features/rooms/invite-storage'
import { useIsDesktop } from '@/hooks/useMediaQuery'
import { ApiError, errorMessage } from '@/lib/supabase/rpc'
import { useIdentityStore } from '@/stores/identity-store'
import { nicknameSuggestions } from './nickname-suggestions'

export interface JoinTarget {
  name: string
  slug?: string
  code?: string
  listenerCount: number
  maxParticipants: number
  hostNickname: string | null
}

/** Nickname prompt for joining a room (modal on desktop, bottom sheet on mobile). */
export function JoinRoomDialog({
  target,
  open,
  onOpenChange,
  onJoined,
}: {
  target: JoinTarget | null
  open: boolean
  onOpenChange: (open: boolean) => void
  onJoined?: (slug: string) => void
}) {
  const isDesktop = useIsDesktop()
  if (!target) return null
  const body = <JoinForm target={target} onCancel={() => onOpenChange(false)} onJoined={onJoined} showCancel={isDesktop} />

  if (isDesktop) {
    return (
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="rounded-3xl border border-white/[0.08] bg-card p-7 sm:max-w-[23rem]">
          <DialogTitle className="sr-only">Join {target.name}</DialogTitle>
          <DialogDescription className="sr-only">Choose a nickname to join.</DialogDescription>
          {body}
        </DialogContent>
      </Dialog>
    )
  }
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="bottom" className="rounded-t-3xl border-white/[0.08] bg-card px-5 pt-3 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
        <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-white/20" aria-hidden />
        <SheetTitle className="sr-only">Join {target.name}</SheetTitle>
        <SheetDescription className="sr-only">Choose a nickname to join.</SheetDescription>
        {body}
      </SheetContent>
    </Sheet>
  )
}

function JoinForm({
  target,
  onCancel,
  onJoined,
  showCancel,
}: {
  target: JoinTarget
  onCancel: () => void
  onJoined?: (slug: string) => void
  showCancel: boolean
}) {
  const navigate = useNavigate()
  const saved = useIdentityStore((s) => s.nickname)
  const suggestion = useIdentityStore((s) => s.suggestion)
  const setSavedNickname = useIdentityStore((s) => s.setNickname)
  const [nickname, setNickname] = useState(saved ?? suggestion)
  const [remember, setRemember] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [taken, setTaken] = useState<string | null>(null)
  const [full, setFull] = useState(false)
  const [joining, setJoining] = useState(false)

  const join = async (event?: React.FormEvent) => {
    event?.preventDefault()
    const problem = validateNickname(nickname)
    setError(problem)
    setTaken(null)
    if (problem) return
    setJoining(true)
    try {
      const clean = normalizeNickname(nickname)
      const result = await joinRoom({ slug: target.slug, code: target.code, nickname: clean })
      if (remember) setSavedNickname(clean)
      if (result.inviteCode) saveInvite(result.room.slug, result.inviteCode)
      onJoined?.(result.room.slug)
      navigate(`/r/${result.room.slug}`)
    } catch (err) {
      if (err instanceof ApiError && err.code === 'room_full') setFull(true)
      else if (err instanceof ApiError && err.code === 'nickname_taken') {
        setTaken(normalizeNickname(nickname))
        setError(`“${normalizeNickname(nickname)}” is already in this room. Try another.`)
      } else setError(errorMessage(err, 'Could not join this room.'))
      setJoining(false)
    }
  }

  if (full) {
    return (
      <div className="flex flex-col gap-5">
        <div className="flex items-center gap-4">
          <span className="flex size-12 items-center justify-center rounded-2xl bg-amber-400/12 text-amber-300">
            <Users className="size-5" aria-hidden />
          </span>
          <div>
            <p className="text-lg font-bold">This room is full</p>
            <p className="text-sm text-muted-foreground">
              {target.name} · {target.maxParticipants} / {target.maxParticipants}
            </p>
          </div>
        </div>
        <div className="h-1.5 rounded-full bg-amber-400" aria-hidden />
        <p className="text-sm text-muted-foreground">
          The host set a limit of {target.maxParticipants} listeners. Try again in a bit or find another room.
        </p>
        <div className="flex gap-3">
          <Button variant="dark" size="xl" className="flex-1" onClick={() => setFull(false)}>
            <RefreshCw data-icon="inline-start" />
            Try again
          </Button>
          <Button variant="white" size="xl" className="flex-1" onClick={onCancel}>
            Explore rooms
          </Button>
        </div>
      </div>
    )
  }

  return (
    <form onSubmit={join} noValidate className="flex flex-col gap-5">
      <div className={showCancel ? 'flex flex-col items-center text-center' : 'flex items-center gap-4'}>
        <Art variant="wave" className={showCancel ? 'mb-4 size-20 rounded-2xl' : 'size-16 shrink-0 rounded-2xl'} />
        <div className="min-w-0">
          <h2 className="truncate text-xl font-bold tracking-tight">Join {target.name}</h2>
          <p className="mt-1 flex items-center gap-1.5 text-sm text-muted-foreground max-md:justify-start md:justify-center">
            <span className="size-1.5 rounded-full bg-live" aria-hidden />
            {target.listenerCount} listening{target.hostNickname ? ` · hosted by ${target.hostNickname}` : ''}
          </p>
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <NicknameInput value={nickname} onChange={setNickname} label="Choose a nickname" error={error} withIcon={false} autoFocus />
        {taken && (
          <div className="flex gap-2">
            {nicknameSuggestions(taken).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => {
                  setNickname(s)
                  setError(null)
                  setTaken(null)
                }}
                className="h-8 rounded-full bg-raised px-3.5 text-sm font-medium hover:bg-white/15"
              >
                {s}
              </button>
            ))}
          </div>
        )}
      </div>

      <label className="flex cursor-pointer items-center gap-3 text-sm">
        <Checkbox checked={remember} onCheckedChange={(v) => setRemember(v === true)} className="size-5 rounded-md" />
        Remember on this device
      </label>

      <div className="flex gap-3">
        {showCancel && (
          <Button type="button" variant="dark" size="xl" className="flex-1" onClick={onCancel}>
            Cancel
          </Button>
        )}
        <Button type="submit" size="xl" className="flex-1" disabled={joining}>
          {joining ? <Loader2 className="animate-spin" data-icon="inline-start" /> : !showCancel && <Headphones data-icon="inline-start" />}
          Join room
        </Button>
      </div>
      <p className="text-center text-xs text-subtle">
        {showCancel ? 'Playback starts in sync with the room as soon as you join.' : 'No account, email or password. Just a nickname.'}
      </p>
    </form>
  )
}
