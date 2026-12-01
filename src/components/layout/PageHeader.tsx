import type { ReactNode } from 'react'
import { Link, useNavigate } from 'react-router'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { cn } from '@/lib/utils'

export interface Crumb {
  label: string
  to?: string
}

/** Back button + breadcrumb row at the top of the main panel. */
export function PageHeader({ crumbs, actions, className }: { crumbs: Crumb[]; actions?: ReactNode; className?: string }) {
  const navigate = useNavigate()
  const back = () => {
    // Our own history entry exists only after an in-app navigation.
    const idx = (window.history.state as { idx?: number } | null)?.idx ?? 0
    if (idx > 0) navigate(-1)
    else navigate(crumbs.length > 1 && crumbs[crumbs.length - 2].to ? crumbs[crumbs.length - 2].to! : '/')
  }
  return (
    <div className={cn('flex min-h-14 items-center gap-4', className)}>
      <button
        type="button"
        onClick={back}
        className="hidden size-8 shrink-0 items-center justify-center rounded-full bg-white/10 text-foreground/90 transition-colors hover:bg-white/15 lg:flex"
        aria-label="Go back"
      >
        <ChevronLeft className="size-4.5" />
      </button>
      <nav aria-label="Breadcrumb" className="min-w-0 flex-1">
        <ol className="flex min-w-0 items-center gap-2.5 text-sm">
          {crumbs.map((c, i) => {
            const last = i === crumbs.length - 1
            return (
              <li key={`${c.label}-${i}`} className={cn('flex min-w-0 items-center gap-2.5', !last && 'max-sm:hidden')}>
                {c.to && !last ? (
                  <Link to={c.to} className="truncate text-muted-foreground transition-colors hover:text-foreground">
                    {c.label}
                  </Link>
                ) : (
                  <span className={cn('truncate', last ? 'font-semibold text-foreground' : 'text-muted-foreground')} aria-current={last ? 'page' : undefined}>
                    {c.label}
                  </span>
                )}
                {!last && <ChevronRight className="size-3.5 shrink-0 text-subtle" aria-hidden />}
              </li>
            )
          })}
        </ol>
      </nav>
      {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
    </div>
  )
}
