import { Link } from 'react-router'
import { APP_NAME } from '@/lib/constants'
import { cn } from '@/lib/utils'

/** Ink tile with mint sound bars and one white peak. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true" className={cn('size-8 shrink-0', className)}>
      <rect width="32" height="32" rx="9" fill="#151512" />
      <rect x="0.5" y="0.5" width="31" height="31" rx="8.5" fill="none" stroke="#ffffff" strokeOpacity="0.12" />
      <g fill="#5bd48a">
        <rect x="7" y="12" width="2.6" height="8" rx="1.3" />
        <rect x="11.2" y="8.5" width="2.6" height="15" rx="1.3" />
        <rect x="15.4" y="6.5" width="2.6" height="19" rx="1.3" fill="#f7f6f2" />
        <rect x="19.6" y="9.5" width="2.6" height="13" rx="1.3" />
        <rect x="23.8" y="12.5" width="2.6" height="7" rx="1.3" />
      </g>
    </svg>
  )
}

export function Logo({ className, compact = false }: { className?: string; compact?: boolean }) {
  return (
    <Link
      to="/"
      className={cn('inline-flex items-center gap-2.5 rounded-lg outline-none focus-visible:ring-3 focus-visible:ring-ring/50', className)}
      aria-label={`${APP_NAME} home`}
    >
      <LogoMark className="size-8" />
      {!compact && <span className="text-[1.05rem] leading-tight font-semibold tracking-tight">{APP_NAME}</span>}
    </Link>
  )
}
