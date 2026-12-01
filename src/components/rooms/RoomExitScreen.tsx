import { Link } from 'react-router'
import { DoorClosed, UserX } from 'lucide-react'
import { PAGE } from '@/components/layout/page'
import { Button } from '@/components/ui/button'

const COPY = {
  closed: {
    title: 'This room has closed',
    body: 'The host ended it, or everyone left and it timed out. Start a new one any time.',
    icon: DoorClosed,
  },
  kicked: {
    title: 'You were removed from this room',
    body: 'The host removed you from this session.',
    icon: UserX,
  },
}

export function RoomExitScreen({ reason }: { reason: 'closed' | 'kicked' }) {
  const { title, body, icon: Icon } = COPY[reason]
  return (
    <div className="flex min-h-full flex-col items-center justify-center px-4 py-16 text-center">
      <span className="mb-6 flex size-20 items-center justify-center rounded-full bg-white/10">
        <Icon className="size-8" aria-hidden />
      </span>
      <h1 className="text-3xl font-bold tracking-tight">{title}</h1>
      <p className="mt-3 max-w-sm text-muted-foreground">{body}</p>
      <div className="mt-9 flex flex-col gap-3 sm:flex-row">
        <Button asChild variant="brand" size="xl">
          <Link to="/explore">Browse live rooms</Link>
        </Button>
        <Button asChild variant="glass" size="xl">
          <Link to="/create">Create a room</Link>
        </Button>
      </div>
    </div>
  )
}

const BAR = 'animate-pulse rounded-full bg-white/[0.07]'

export function RoomSkeleton() {
  return (
    <div className={`${PAGE} pt-2 lg:pt-4`} aria-busy="true" aria-label="Loading room">
      <div className="flex h-14 items-center gap-4">
        <div className={`${BAR} hidden size-8 lg:block`} />
        <div className={`${BAR} h-3.5 w-40`} />
      </div>
      <div className="mt-3 grid gap-5 rounded-[1.75rem] bg-white/[0.04] p-5 xl:grid-cols-[1fr_1.15fr]">
        <div className="order-2 flex flex-col justify-center gap-4 xl:order-1">
          <div className={`${BAR} h-3 w-28`} />
          <div className={`${BAR} h-9 w-3/4`} />
          <div className={`${BAR} h-3 w-1/2`} />
          <div className={`${BAR} size-12`} />
        </div>
        <div className="order-1 aspect-video min-h-[200px] w-full animate-pulse rounded-[1.25rem] bg-white/[0.06] xl:order-2" />
      </div>
      <div className="mt-8 flex flex-col gap-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className="flex items-center gap-3">
            <div className="size-11 animate-pulse rounded-lg bg-white/[0.06]" />
            <div className={`${BAR} h-3 w-1/3`} />
          </div>
        ))}
      </div>
    </div>
  )
}
