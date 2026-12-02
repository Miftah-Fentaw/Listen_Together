import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { AlertCircle, ArrowRight, CircleCheck, Link2, Loader2, RefreshCw, Ticket, Users } from 'lucide-react'
import { CodeInput } from '@/components/common/CodeInput'
import { NicknameInput } from '@/components/common/NicknameInput'
import { nicknameSuggestions } from '@/components/join/nickname-suggestions'
import { PAGE, PANEL } from '@/components/layout/page'
import { Button } from '@/components/ui/button'
import { normalizeNickname, validateNickname } from '@/features/authentication/nickname'
import { joinRoom, validateInvitation } from '@/features/rooms/api'
import { parseInviteInput, saveInvite } from '@/features/rooms/invite-storage'
import { usePageSeo } from '@/hooks/usePageSeo'
import { ApiError, errorMessage } from '@/lib/supabase/rpc'
import { isSupabaseConfigured } from '@/lib/supabase/client'
import { useIdentityStore } from '@/stores/identity-store'
import type { RoomPreview } from '@/types/domain'

const raw = (code: string) => code.toUpperCase().replace(/[^A-Z0-9]/g, '')

export function JoinPage() {
  const { code: codeParam } = useParams()
  usePageSeo({
    title: 'Join a Room',
    description:
      'Enter an 8-character invite code or room link to join a VibeShare Listen Together session with just a nickname.',
    path: '/join',
    noindex: Boolean(codeParam),
  })
  const navigate = useNavigate()
  const saved = useIdentityStore((s) => s.nickname)
  const suggestion = useIdentityStore((s) => s.suggestion)
  const setSavedNickname = useIdentityStore((s) => s.setNickname)

  const [code, setCode] = useState(() => raw(parseInviteInput(codeParam ?? '') ?? ''))
  const [link, setLink] = useState('')
  const [nickname, setNickname] = useState(saved ?? suggestion)
  const [preview, setPreview] = useState<RoomPreview | null>(null)
  const [codeError, setCodeError] = useState<string | null>(null)
  const [attemptsLeft, setAttemptsLeft] = useState<number | null>(null)
  const [nickError, setNickError] = useState<string | null>(null)
  const [taken, setTaken] = useState<string | null>(null)
  const [full, setFull] = useState(false)
  const [verifying, setVerifying] = useState(false)
  const [joining, setJoining] = useState(false)

  const handleCodeError = (err: unknown) => {
    setPreview(null)
    setCodeError(errorMessage(err, 'That code doesn’t match any room.'))
    if (err instanceof ApiError && typeof err.details.attemptsLeft === 'number') setAttemptsLeft(err.details.attemptsLeft)
  }

  const verify = useCallback(async (value: string) => {
    if (raw(value).length !== 8 || !isSupabaseConfigured) return
    setVerifying(true)
    setCodeError(null)
    try {
      const { room } = await validateInvitation(raw(value))
      setPreview(room)
      setAttemptsLeft(null)
    } catch (err) {
      handleCodeError(err)
    } finally {
      setVerifying(false)
    }
  }, [])

  // Invite links (/j/:code) verify straight away.
  useEffect(() => {
    if (codeParam && raw(codeParam).length === 8) void verify(codeParam)
  }, [codeParam, verify])

  const onJoin = async (event: React.FormEvent) => {
    event.preventDefault()
    const value = raw(code)
    if (value.length !== 8) {
      setCodeError('Enter all 8 characters of the code, or paste the invite link.')
      return
    }
    const problem = validateNickname(nickname)
    setNickError(problem)
    setTaken(null)
    if (problem) return

    setJoining(true)
    try {
      const clean = normalizeNickname(nickname)
      const result = await joinRoom({ code: value, nickname: clean })
      setSavedNickname(clean)
      if (result.inviteCode) saveInvite(result.room.slug, result.inviteCode)
      navigate(`/r/${result.room.slug}`, { replace: true })
    } catch (err) {
      setJoining(false)
      if (err instanceof ApiError && err.code === 'room_full') setFull(true)
      else if (err instanceof ApiError && err.code === 'nickname_taken') {
        const name = normalizeNickname(nickname)
        setTaken(name)
        setNickError(`“${name}” is already in this room. Try “${nicknameSuggestions(name)[0]}” or pick another.`)
      } else if (err instanceof ApiError && (err.code === 'invalid_invite' || err.code === 'rate_limited')) handleCodeError(err)
      else setNickError(errorMessage(err, 'Could not join this room.'))
    }
  }

  return (
    <div className={`${PAGE} pt-2 lg:pt-8`}>
      <div className="flex flex-col items-center">
      <h1 className="mt-6 text-center text-3xl font-bold tracking-tight sm:text-[2.5rem]">Join a room</h1>
      <p className="mt-3 max-w-xl text-center text-muted-foreground">
        All you ever need is a nickname. Private rooms also need their invite code or link.
      </p>

      {full && preview ? (
        <div className={`${PANEL} mt-9 flex w-full max-w-[24rem] flex-col gap-5 p-7`}>
          <div className="flex items-center gap-4">
            <span className="flex size-12 items-center justify-center rounded-2xl bg-warn/10 text-warn">
              <Users className="size-5" aria-hidden />
            </span>
            <div>
              <p className="text-lg font-bold">This room is full</p>
              <p className="text-sm text-muted-foreground">
                {preview.name} · {preview.maxParticipants} / {preview.maxParticipants}
              </p>
            </div>
          </div>
          <div className="h-1.5 rounded-full bg-warn" aria-hidden />
          <p className="text-sm text-muted-foreground">
            The host set a limit of {preview.maxParticipants} listeners. Try again in a bit or find another room.
          </p>
          <div className="flex gap-3">
            <Button variant="dark" size="xl" className="flex-1" onClick={() => setFull(false)}>
              <RefreshCw data-icon="inline-start" />
              Try again
            </Button>
            <Button asChild variant="white" size="xl" className="flex-1">
              <Link to="/explore">Explore rooms</Link>
            </Button>
          </div>
        </div>
      ) : (
        <form
          onSubmit={onJoin}
          noValidate
          className={`${PANEL} mt-9 flex w-full max-w-[25rem] flex-col gap-6 p-6 sm:p-7`}
        >
          <span className="flex size-12 items-center justify-center rounded-full bg-white/10">
            <Ticket className="size-5" aria-hidden />
          </span>
          <div className="-mt-1">
            <h2 className="text-[1.35rem] font-bold tracking-tight">Join with an invite</h2>
            <p className="mt-1 text-sm text-muted-foreground">Enter the 8-character code your friend sent you.</p>
          </div>

          <div className="flex flex-col gap-2.5">
            <p className="text-sm font-semibold">Invite code</p>
            <CodeInput
              value={code}
              onChange={(v) => {
                setCode(v)
                setCodeError(null)
                setPreview(null)
              }}
              onComplete={(v) => void verify(v)}
              error={Boolean(codeError)}
              autoFocus={!codeParam}
            />
            {codeError && (
              <div className="flex flex-col gap-3">
                <p className="flex items-start gap-2 text-sm text-error" role="alert">
                  <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden />
                  {codeError}
                </p>
                {attemptsLeft !== null && attemptsLeft <= 3 && (
                  <p className="rounded-xl bg-error/10 px-3 py-2 text-center text-xs text-error">
                    {attemptsLeft === 0
                      ? 'Too many attempts. Wait a few minutes.'
                      : `${attemptsLeft} attempt${attemptsLeft === 1 ? '' : 's'} left before a short cooldown`}
                  </p>
                )}
              </div>
            )}
          </div>

          <div className="flex items-center gap-3 text-xs text-subtle" aria-hidden>
            <span className="h-px flex-1 bg-white/10" />
            or
            <span className="h-px flex-1 bg-white/10" />
          </div>

          <div className="flex flex-col gap-2.5">
            <label htmlFor="invite-link" className="text-sm font-semibold">
              Invite link
            </label>
            <div className="flex h-13 items-center gap-3 rounded-2xl border border-border bg-surface px-4 focus-within:border-brand focus-within:ring-3 focus-within:ring-brand/25">
              <Link2 className="size-4.5 shrink-0 text-muted-foreground" aria-hidden />
              <input
                id="invite-link"
                value={link}
                onChange={(e) => {
                  setLink(e.target.value)
                  const parsed = parseInviteInput(e.target.value)
                  if (parsed) {
                    setCode(raw(parsed))
                    setCodeError(null)
                    void verify(parsed)
                  }
                }}
                placeholder="Paste an invite link"
                inputMode="url"
                autoComplete="off"
                className="h-full min-w-0 flex-1 bg-transparent text-[0.95rem] outline-none placeholder:text-subtle"
              />
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <NicknameInput value={nickname} onChange={(v) => { setNickname(v); setNickError(null); setTaken(null) }} error={nickError} autoFocus={Boolean(codeParam)} />
            {taken && (
              <div className="flex gap-2">
                {nicknameSuggestions(taken).map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => {
                      setNickname(s)
                      setNickError(null)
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

          <Button type="submit" variant="brand" size="2xl" disabled={joining || !isSupabaseConfigured}>
            {joining || verifying ? <Loader2 className="animate-spin" data-icon="inline-start" /> : <ArrowRight data-icon="inline-start" />}
            {joining ? 'Joining…' : 'Join room'}
          </Button>

          {preview && !codeError && (
            <p className="-mt-2 flex items-center gap-2 text-sm text-live" role="status">
              <CircleCheck className="size-4 shrink-0" aria-hidden />
              Code verified · {preview.name} · {preview.listenerCount} of {preview.maxParticipants} joined
            </p>
          )}

          <p className="border-t border-border pt-5 text-sm text-subtle">
            No email, password, phone number or social account. Ever.
          </p>
        </form>
      )}

      <p className="mt-6 text-sm text-muted-foreground">
        Looking for something public?{' '}
        <Link to="/explore" className="font-semibold text-brand hover:text-brand/80">
          Browse live rooms
        </Link>
      </p>
      </div>
    </div>
  )
}
