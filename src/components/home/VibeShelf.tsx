import { Link } from 'react-router'
import { Plus } from 'lucide-react'
import { VIBES } from '@/lib/vibes'
import { HomeSection } from './HomeSection'
import { VibeScene } from './VibeScene'

/** Ready-made rooms: each card opens the create page with everything filled in. */
export function VibeShelf() {
  return (
    <HomeSection title="Pick a vibe, start a room" intro="Tap one and the room is filled in for you. Change anything you like, then send the link." className="mt-12 sm:mt-14">
      <ul className="no-scrollbar -mx-4 flex snap-x scroll-px-4 gap-3 overflow-x-auto px-4 pb-2 sm:-mx-6 sm:scroll-px-6 sm:gap-4 sm:px-6 lg:mx-0 lg:grid lg:grid-cols-4 lg:overflow-visible lg:px-0">
        {VIBES.map((v) => (
          <li key={v.id} className="w-44 shrink-0 snap-start sm:w-52 lg:w-auto">
            <Link
              to={`/create?vibe=${v.id}`}
              className="group relative flex aspect-[10/13] flex-col justify-end overflow-hidden rounded-[1.5rem] outline-none focus-visible:ring-3 focus-visible:ring-ring"
            >
              <VibeScene id={v.id} className="absolute inset-0 size-full transition-transform duration-500 ease-out group-hover:scale-[1.06]" />
              <span className="absolute inset-x-0 bottom-0 h-3/5 bg-gradient-to-t from-black/90 via-black/60 to-transparent" aria-hidden />
              <span className="relative p-4">
                <span className="block text-lg leading-tight font-bold text-white">{v.name}</span>
                <span className="mt-1 block text-sm leading-snug text-white/80">{v.line}</span>
              </span>
              <span
                className="absolute top-3 right-3 flex size-9 items-center justify-center rounded-full bg-black/45 text-white backdrop-blur transition-colors group-hover:bg-brand group-hover:text-brand-foreground"
                aria-hidden
              >
                <Plus className="size-5" />
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </HomeSection>
  )
}
