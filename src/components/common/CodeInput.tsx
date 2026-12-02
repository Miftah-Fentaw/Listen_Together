import { useRef } from 'react'
import { cn } from '@/lib/utils'

const LENGTH = 8

function clean(value: string) {
  return value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, LENGTH)
}

interface Props {
  value: string
  onChange: (value: string) => void
  error?: boolean
  size?: 'md' | 'lg'
  autoFocus?: boolean
  label?: string
  onComplete?: (value: string) => void
}

/** Eight boxes split 4 – 4. Paste-friendly: pasting a code or a link fills every box. */
export function CodeInput({ value, onChange, error, size = 'md', autoFocus, label = 'Invite code', onComplete }: Props) {
  const refs = useRef<(HTMLInputElement | null)[]>([])
  const chars = clean(value).padEnd(LENGTH, ' ').split('')

  const setAt = (index: number, char: string) => {
    const next = chars.slice()
    next[index] = char || ' '
    const joined = next.join('').replace(/\s+$/, '')
    onChange(joined.replace(/ /g, ''))
    if (clean(joined).length === LENGTH) onComplete?.(clean(joined))
  }

  const focus = (i: number) => refs.current[Math.max(0, Math.min(LENGTH - 1, i))]?.focus()

  // Sized so 8 boxes + dash fit a 358 px phone card (they shrink below that); larger from sm up.
  const box = size === 'lg' ? 'h-12 w-8 text-lg sm:h-14 sm:w-12 sm:text-xl' : 'h-12 w-8 text-lg sm:w-[2.1rem]'

  return (
    <div className={cn('flex max-w-full min-w-0 items-center gap-1', size === 'lg' ? 'sm:gap-2' : 'sm:gap-1.5')} role="group" aria-label={label}>
      {chars.map((char, i) => (
        <span key={i} className="contents">
          {i === 4 && <span className="h-0.5 w-2.5 shrink-0 rounded bg-subtle" aria-hidden />}
          <input
            ref={(el) => {
              refs.current[i] = el
            }}
            value={char.trim()}
            inputMode="text"
            autoCapitalize="characters"
            autoComplete="off"
            spellCheck={false}
            maxLength={1}
            autoFocus={autoFocus && i === 0}
            aria-label={`${label} character ${i + 1}`}
            aria-invalid={error || undefined}
            onFocus={(e) => e.currentTarget.select()}
            onPaste={(e) => {
              e.preventDefault()
              const text = e.clipboardData.getData('text')
              const fromLink = text.match(/\/(?:j|join)\/([A-Za-z0-9-]+)/)?.[1] ?? text
              const pasted = clean(fromLink)
              onChange(pasted)
              if (pasted.length === LENGTH) onComplete?.(pasted)
              focus(pasted.length)
            }}
            onChange={(e) => {
              const c = clean(e.target.value).slice(-1)
              if (!c) return
              setAt(i, c)
              focus(i + 1)
            }}
            onKeyDown={(e) => {
              if (e.key === 'Backspace') {
                e.preventDefault()
                if (char.trim()) setAt(i, '')
                else {
                  setAt(i - 1, '')
                  focus(i - 1)
                }
              } else if (e.key === 'ArrowLeft') focus(i - 1)
              else if (e.key === 'ArrowRight') focus(i + 1)
            }}
            className={cn(
              'min-w-0 rounded-xl border bg-surface text-center font-semibold uppercase caret-brand transition-colors outline-none',
              box,
              error
                ? 'border-error/70 bg-error/10 text-error'
                : char.trim()
                  ? 'border-input bg-white/10 text-foreground'
                  : 'border-transparent',
              !error && 'focus:border-brand focus:ring-3 focus:ring-brand/25',
            )}
          />
        </span>
      ))}
    </div>
  )
}

/** Read-only big code boxes (private room ready screen). */
export function CodeDisplay({ code, className }: { code: string; className?: string }) {
  const chars = clean(code).split('')
  return (
    <div className={cn('flex max-w-full min-w-0 items-center gap-1 sm:gap-2', className)} aria-label={`Invite code ${code}`}>
      {chars.map((c, i) => (
        <span key={i} className="contents">
          {i === 4 && <span className="h-0.5 w-2.5 shrink-0 rounded bg-subtle sm:mx-1 sm:w-3" aria-hidden />}
          <span className="flex h-14 w-9 min-w-0 items-center justify-center rounded-xl bg-surface text-2xl font-semibold sm:h-[4.5rem] sm:w-12 sm:text-3xl">
            {c}
          </span>
        </span>
      ))}
    </div>
  )
}
