import { Link } from 'react-router'
import { DoorClosed, UserX } from 'lucide-react'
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
    <div className="flex min-h-dvh flex-col items-center justify-center px-4 text-center">
      <span className="mb-6 flex size-16 items-center justify-center rounded-full border border-white/[0.07] bg-card text-muted-foreground">
        <Icon className="size-7" aria-hidden />
      </span>
      <h1 className="text-3xl font-bold tracking-tight">{title}</h1>
      <p className="mt-3 max-w-sm text-muted-foreground">{body}</p>
      <div className="mt-10 flex flex-col gap-3 sm:flex-row">
        <Button asChild size="xl">
          <Link to="/explore">Explore rooms</Link>
        </Button>
        <Button asChild size="xl" variant="dark">
          <Link to="/create">Create a room</Link>
        </Button>
      </div>
    </div>
  )
}

export function RoomSkeleton() {
  return (
    <div className="flex h-dvh flex-col" aria-busy="true" aria-label="Loading room">
      <div className="flex h-20 items-center gap-4 border-b border-white/[0.07] px-6">
        <div className="size-9 rounded-lg bg-card" />
        <div className="flex flex-col gap-2">
          <div className="h-4 w-44 animate-pulse rounded bg-card" />
          <div className="h-3 w-64 animate-pulse rounded bg-card" />
        </div>
      </div>
      <div className="grid flex-1 gap-4 p-6 lg:grid-cols-[22rem_1fr_23rem]">
        <div className="hidden animate-pulse rounded-[1.75rem] bg-surface lg:block" />
        <div className="flex flex-col gap-4 rounded-[1.75rem] bg-surface p-5">
          <div className="aspect-video w-full animate-pulse rounded-2xl bg-card" />
          <div className="h-6 w-1/2 animate-pulse rounded bg-card" />
          <div className="h-1.5 w-full animate-pulse rounded bg-card" />
        </div>
        <div className="hidden animate-pulse rounded-[1.75rem] bg-surface lg:block" />
      </div>
    </div>
  )
}
