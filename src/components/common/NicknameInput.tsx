import { useId } from 'react'
import { Dices, UserRound } from 'lucide-react'
import { NICKNAME_MAX } from '@/features/authentication/nickname'
import { cn } from '@/lib/utils'
import { useIdentityStore } from '@/stores/identity-store'

interface Props {
  value: string
  onChange: (value: string) => void
  error?: string | null
  hint?: string
  label?: string
  optional?: boolean
  autoFocus?: boolean
  withIcon?: boolean
}

export function NicknameInput({
  value,
  onChange,
  error,
  hint = '2–20 characters. Visible to everyone in the room.',
  label = 'Nickname',
  optional,
  autoFocus,
  withIcon = true,
}: Props) {
  const id = useId()
  const reroll = useIdentityStore((s) => s.reroll)
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="text-sm font-semibold">
        {label} {optional && <span className="font-normal text-muted-foreground">(optional)</span>}
      </label>
      <div
        className={cn(
          'flex h-13 items-center gap-3 rounded-2xl border bg-black/30 pr-1.5 pl-4 transition-colors focus-within:ring-3',
          error
            ? 'border-error/80 focus-within:ring-error/20'
            : 'border-white/10 focus-within:border-brand focus-within:ring-brand/25',
        )}
      >
        {withIcon && <UserRound className="size-4.5 shrink-0 text-muted-foreground" aria-hidden />}
        <input
          id={id}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          maxLength={NICKNAME_MAX}
          autoComplete="nickname"
          autoFocus={autoFocus}
          spellCheck={false}
          placeholder="nightowl"
          aria-invalid={error ? true : undefined}
          aria-describedby={`${id}-hint`}
          className="h-full min-w-0 flex-1 bg-transparent text-[0.95rem] outline-none placeholder:text-subtle"
        />
        <button
          type="button"
          onClick={() => onChange(reroll())}
          className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-white/[0.06] text-muted-foreground transition-colors hover:text-foreground"
          aria-label="Suggest a random nickname"
          title="Random nickname"
        >
          <Dices className="size-4.5" />
        </button>
      </div>
      <p id={`${id}-hint`} className={cn('text-xs', error ? 'text-red-300' : 'text-subtle')}>
        {error ?? hint}
      </p>
    </div>
  )
}
