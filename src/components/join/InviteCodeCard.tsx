import { useState } from 'react'
import { Loader2, Ticket } from 'lucide-react'
import { CodeInput } from '@/components/common/CodeInput'
import { Button } from '@/components/ui/button'
import { validateInvitation } from '@/features/rooms/api'
import { ApiError, errorMessage } from '@/lib/supabase/rpc'
import { isSupabaseConfigured } from '@/lib/supabase/client'
import type { JoinTarget } from './JoinRoomDialog'

/** "Have an invite code?" card: validates the code, then hands off to the nickname dialog. */
export function InviteCodeCard({ onValid }: { onValid: (target: JoinTarget) => void }) {
  const [code, setCode] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [attemptsLeft, setAttemptsLeft] = useState<number | null>(null)
  const [checking, setChecking] = useState(false)

  const submit = async (value = code) => {
    if (value.length !== 8) {
      setError('Codes have 8 characters.')
      return
    }
    setChecking(true)
    setError(null)
    try {
      const { room } = await validateInvitation(value)
      setAttemptsLeft(null)
      onValid({
        name: room.name,
        code: value,
        listenerCount: room.listenerCount,
        maxParticipants: room.maxParticipants,
        hostNickname: room.hostNickname,
      })
    } catch (err) {
      setError(errorMessage(err, 'That code didn’t work.'))
      if (err instanceof ApiError && typeof err.details.attemptsLeft === 'number') setAttemptsLeft(err.details.attemptsLeft)
    } finally {
      setChecking(false)
    }
  }

  return (
    <div className="flex flex-col gap-6 rounded-3xl border border-white/[0.07] bg-card p-6 sm:p-8 lg:flex-row lg:items-center">
      <div className="flex flex-1 items-center gap-5">
        <span className="flex size-16 shrink-0 items-center justify-center rounded-2xl border border-brand/25 bg-brand/10 text-violet-400">
          <Ticket className="size-6" aria-hidden />
        </span>
        <div>
          <h2 className="text-2xl font-bold tracking-tight">Have an invite code?</h2>
          <p className="mt-1 text-muted-foreground">Private rooms are only reachable with a code or invite link.</p>
        </div>
      </div>
      <form
        className="flex flex-col gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          void submit()
        }}
      >
        <div className="flex flex-wrap items-center gap-4">
          <CodeInput value={code} onChange={(v) => { setCode(v); setError(null) }} size="lg" error={Boolean(error)} onComplete={(v) => void submit(v)} />
          <Button type="submit" size="xl" className="h-14 rounded-2xl px-8" disabled={checking || !isSupabaseConfigured}>
            {checking ? <Loader2 className="animate-spin" /> : 'Join'}
          </Button>
        </div>
        {error && (
          <p className="text-sm text-red-300" role="alert">
            {error}
            {attemptsLeft !== null && attemptsLeft <= 3 && ` ${attemptsLeft} attempt${attemptsLeft === 1 ? '' : 's'} left before a short cooldown.`}
          </p>
        )}
      </form>
    </div>
  )
}
