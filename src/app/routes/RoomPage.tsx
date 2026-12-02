import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router'
import { AlertTriangle, ArrowRight, Loader2, Lock } from 'lucide-react'
import { CodeInput } from '@/components/common/CodeInput'
import { NicknameInput } from '@/components/common/NicknameInput'
import { JoinRoomDialog } from '@/components/join/JoinRoomDialog'
import { PANEL } from '@/components/layout/page'
import { RoomScreen } from '@/components/room/RoomScreen'
import { RoomExitScreen, RoomSkeleton } from '@/components/rooms/RoomExitScreen'
import { Button } from '@/components/ui/button'
import { ensureSession } from '@/features/authentication/session'
import { normalizeNickname, validateNickname } from '@/features/authentication/nickname'
import { fetchMembership, fetchRoomBySlug, getPublicRoom, joinRoom } from '@/features/rooms/api'
import { forgetInvite, getInvite, saveInvite } from '@/features/rooms/invite-storage'
import { usePageSeo } from '@/hooks/usePageSeo'
import { isSupabaseConfigured } from '@/lib/supabase/client'
import { ApiError, errorMessage } from '@/lib/supabase/rpc'
import { useIdentityStore } from '@/stores/identity-store'
import { useRoomStore } from '@/stores/room-store'
import type { RoomPreview } from '@/types/domain'

type Phase =
  | { kind: 'loading' }
  | { kind: 'public-gate'; preview: RoomPreview; notice?: string }
  | { kind: 'private-gate'; notice?: string }
  | { kind: 'room'; roomId: string; userId: string }
  | { kind: 'error'; message: string }

const REJOIN_NOTICE = 'You were away for a while, so your spot was released. Join again to keep listening.'

function PrivateGate({ notice, onJoined }: { notice?: string; onJoined: (roomId: string, userId: string, newSlug: string) => void }) {
  const saved = useIdentityStore((s) => s.nickname)
  const suggestion = useIdentityStore((s) => s.suggestion)
  const setSaved = useIdentityStore((s) => s.setNickname)
  const [code, setCode] = useState('')
  const [nickname, setNickname] = useState(saved ?? suggestion)
  const [codeError, setCodeError] = useState<string | null>(null)
  const [nickError, setNickError] = useState<string | null>(null)
  const [joining, setJoining] = useState(false)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (code.length !== 8) return setCodeError('Enter all 8 characters of the invite code.')
    const problem = validateNickname(nickname)
    setNickError(problem)
    if (problem) return
    setJoining(true)
    try {
      const clean = normalizeNickname(nickname)
      const result = await joinRoom({ code, nickname: clean })
      setSaved(clean)
      if (result.inviteCode) saveInvite(result.room.slug, result.inviteCode)
      onJoined(result.room.id, result.participant.userId, result.room.slug)
    } catch (err) {
      setJoining(false)
      if (err instanceof ApiError && err.code === 'nickname_taken') setNickError(errorMessage(err))
      else setCodeError(errorMessage(err, 'That code didn’t work.'))
    }
  }

  return (
    <div className="flex min-h-full flex-col items-center justify-center px-4 py-12">
      <form onSubmit={submit} noValidate className={`${PANEL} flex w-full max-w-[24rem] flex-col gap-6 p-7`}>
        <span className="flex size-12 items-center justify-center rounded-full bg-white/10">
          <Lock className="size-5" aria-hidden />
        </span>
        <div className="-mt-1">
          <h1 className="text-[1.35rem] font-bold tracking-tight">This room is invite-only</h1>
          <p className="mt-1 text-sm text-muted-foreground">Enter the invite code you received. Closed rooms don’t accept codes anymore.</p>
        </div>
        {notice && <p className="rounded-xl bg-warn/10 px-3 py-2 text-sm text-warn">{notice}</p>}
        <div className="flex flex-col gap-2.5">
          <p className="text-sm font-semibold">Invite code</p>
          <CodeInput value={code} onChange={(v) => { setCode(v); setCodeError(null) }} error={Boolean(codeError)} autoFocus />
          {codeError && <p className="text-sm text-error" role="alert">{codeError}</p>}
        </div>
        <NicknameInput value={nickname} onChange={setNickname} error={nickError} />
        <Button type="submit" variant="brand" size="2xl" disabled={joining}>
          {joining ? <Loader2 className="animate-spin" data-icon="inline-start" /> : <ArrowRight data-icon="inline-start" />}
          Join room
        </Button>
      </form>
      <Link to="/explore" className="mt-6 text-sm text-muted-foreground hover:text-foreground">
        Browse live rooms instead
      </Link>
    </div>
  )
}

/**
 * Resolves how the visitor enters a room:
 *   member already          → straight in (refresh, reconnect, back from mini-player)
 *   public room             → nickname prompt
 *   private / unknown room  → stored invite code, otherwise ask for the code.
 * Private and non-existent rooms look identical to non-members.
 */
export function RoomPage() {
  const { slug = '' } = useParams()
  usePageSeo({
    title: 'Listening Room',
    description: 'Listen to YouTube tracks in real-time sync with friends on VibeShare.',
    path: `/r/${slug}`,
    noindex: true,
  })
  const location = useLocation()
  const navigate = useNavigate()
  const [welcome] = useState(() => Boolean((location.state as { justCreated?: boolean } | null)?.justCreated))
  const [phase, setPhase] = useState<Phase>({ kind: 'loading' })
  const exitReason = useRoomStore((s) => s.exitReason)
  const loadedRoomId = useRoomStore((s) => s.room?.id)

  useEffect(() => {
    if (location.state) navigate(location.pathname, { replace: true, state: null })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const enterRoom = useCallback(
    (roomId: string, userId: string, roomSlug: string) => {
      useRoomStore.getState().startSession({ roomId, slug: roomSlug, userId })
      if (roomSlug !== slug) navigate(`/r/${roomSlug}`, { replace: true })
      setPhase({ kind: 'room', roomId, userId })
    },
    [slug, navigate],
  )

  const resolve = useCallback(
    async (notice?: string) => {
      if (!isSupabaseConfigured) {
        setPhase({ kind: 'error', message: 'The backend is not connected yet, so rooms can’t be opened.' })
        return
      }
      const active = useRoomStore.getState().active
      if (!notice && active?.slug === slug && !useRoomStore.getState().exitReason) {
        // Back from the mini-player: the session is already running.
        setPhase({ kind: 'room', roomId: active.roomId, userId: active.userId })
        return
      }
      setPhase({ kind: 'loading' })
      try {
        const userId = await ensureSession()
        const room = await fetchRoomBySlug(slug)
        if (room) {
          if (await fetchMembership(room.id, userId)) return enterRoom(room.id, userId, room.slug)
          if (room.visibility === 'public') {
            const preview = await getPublicRoom(slug)
            if (preview) return setPhase({ kind: 'public-gate', preview, notice })
          }
        }
        const stored = getInvite(slug)
        const nickname = useIdentityStore.getState().nickname
        if (stored && nickname && !notice) {
          try {
            const result = await joinRoom({ code: stored, nickname })
            return enterRoom(result.room.id, result.participant.userId, result.room.slug)
          } catch {
            forgetInvite(slug)
          }
        }
        setPhase({ kind: 'private-gate', notice })
      } catch (err) {
        setPhase({ kind: 'error', message: errorMessage(err, 'Could not open this room.') })
      }
    },
    [slug, enterRoom],
  )

  useEffect(() => {
    void resolve()
  }, [resolve])

  // Membership lapsed while on the page (e.g. laptop asleep): offer to rejoin.
  const handledRemoval = useRef(false)
  useEffect(() => {
    if (exitReason !== 'removed' || handledRemoval.current) return
    handledRemoval.current = true
    useRoomStore.getState().endSession()
    void resolve(REJOIN_NOTICE).finally(() => {
      handledRemoval.current = false
    })
  }, [exitReason, resolve])

  // Left on purpose (here, from the player bar, or by ending the room): go back
  // to Live. Looking the room up again would rejoin it with the saved invite.
  const left = useRef(false)
  useEffect(() => {
    if (exitReason !== 'left') return
    left.current = true
    navigate('/explore', { replace: true })
  }, [exitReason, navigate])

  // Safety net: if the session ended underneath us without an exit reason,
  // look the room up again instead of showing a skeleton forever.
  const hasSession = useRoomStore((s) => s.active != null)
  useEffect(() => {
    if (phase.kind === 'room' && !hasSession && !exitReason && !left.current) void resolve()
  }, [phase.kind, hasSession, exitReason, resolve])

  // Leaving the page after the room closed / we were removed: drop the session.
  useEffect(
    () => () => {
      const reason = useRoomStore.getState().exitReason
      if (reason === 'closed' || reason === 'kicked') useRoomStore.getState().endSession()
    },
    [],
  )

  if (phase.kind === 'room' && (exitReason === 'closed' || exitReason === 'kicked')) return <RoomExitScreen reason={exitReason} />

  switch (phase.kind) {
    case 'loading':
      return <RoomSkeleton />
    case 'error':
      return (
        <div className="flex min-h-full flex-col items-center justify-center gap-4 px-4 py-16 text-center">
          <span className="flex size-14 items-center justify-center rounded-full bg-warn/15">
            <AlertTriangle className="size-6 text-warn" aria-hidden />
          </span>
          <p className="max-w-sm text-muted-foreground">{phase.message}</p>
          <div className="flex gap-3">
            <Button variant="brand" size="xl" onClick={() => void resolve()}>
              Try again
            </Button>
            <Button size="xl" variant="glass" asChild>
              <Link to="/">Home</Link>
            </Button>
          </div>
        </div>
      )
    case 'private-gate':
      return <PrivateGate notice={phase.notice} onJoined={enterRoom} />
    case 'public-gate':
      return (
        <>
          <RoomSkeleton />
          {phase.notice && (
            <p className="fixed inset-x-4 top-4 z-[60] mx-auto max-w-md rounded-2xl border border-warn/30 bg-popover px-4 py-3 text-sm text-warn">
              {phase.notice}
            </p>
          )}
          <JoinRoomDialog
            open
            onOpenChange={(open) => !open && navigate('/explore')}
            onJoined={() => void resolve()}
            target={{
              name: phase.preview.name,
              slug: phase.preview.slug,
              listenerCount: phase.preview.listenerCount,
              maxParticipants: phase.preview.maxParticipants,
              hostNickname: phase.preview.hostNickname,
            }}
          />
        </>
      )
    case 'room':
      return loadedRoomId === phase.roomId ? <RoomScreen welcome={welcome} /> : <RoomSkeleton />
  }
}

export default RoomPage
