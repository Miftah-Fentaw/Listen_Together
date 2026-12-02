import { useId, type ReactNode } from 'react'
import { cn } from '@/lib/utils'

/** A titled block on the home page. */
export function HomeSection({
  title,
  intro,
  action,
  id,
  className,
  children,
}: {
  title: string
  intro?: string
  action?: ReactNode
  id?: string
  className?: string
  children: ReactNode
}) {
  const titleId = useId()
  return (
    <section id={id} aria-labelledby={titleId} className={cn('mt-16 scroll-mt-6 sm:mt-20', className)}>
      <div className="mb-6 flex items-end justify-between gap-4">
        <div className="min-w-0">
          <h2 id={titleId} className="text-2xl font-bold tracking-tight text-balance sm:text-[2rem] sm:leading-tight">
            {title}
          </h2>
          {intro && <p className="mt-2 max-w-[38rem] text-pretty text-muted-foreground">{intro}</p>}
        </div>
        {action && <div className="shrink-0 text-sm text-muted-foreground">{action}</div>}
      </div>
      {children}
    </section>
  )
}
