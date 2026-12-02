import type { ReactNode } from 'react'
import { Crown, GripVertical, Lock } from 'lucide-react'
import { Art, type ArtVariant } from '@/components/common/Art'
import { Avatar } from '@/components/common/Avatar'
import { cn } from '@/lib/utils'
import { HomeSection } from './HomeSection'

function Tile({ title, body, className, children }: { title: string; body: string; className?: string; children: ReactNode }) {
  return (
    <li className={cn('flex flex-col overflow-hidden rounded-[1.75rem] p-5 sm:p-6', className)}>
      <div className="flex min-h-36 flex-1 flex-col justify-center" aria-hidden>
        {children}
      </div>
      <h3 className="mt-5 text-lg font-bold">{title}</h3>
      <p className="mt-1 text-sm leading-relaxed text-foreground/70">{body}</p>
    </li>
  )
}

function Bubble({ name, text, mine }: { name: string; text: string; mine?: boolean }) {
  return (
    <div className={cn('flex items-end gap-2.5', mine && 'flex-row-reverse')}>
      <Avatar name={name} seed={name} size="sm" />
      <p className={cn('rounded-2xl px-3.5 py-2 text-[0.95rem]', mine ? 'rounded-br-md bg-white/90 text-ink' : 'rounded-bl-md bg-white/12')}>{text}</p>
    </div>
  )
}

const QUEUE: { art: ArtVariant; title: string; by: string }[] = [
  { art: 'vinyl', title: 'The one everybody knows', by: 'Kofi' },
  { art: 'mountain', title: 'Trust me on this one', by: 'Noor' },
  { art: 'blobs', title: 'Song from that summer', by: 'Lena' },
]

const RULES = [
  { label: 'Anyone can add tracks', on: true },
  { label: 'Anyone can skip', on: false },
  { label: 'Slow mode in chat', on: true },
]

/** What you get once you're in: little previews of the real thing. */
export function InsideRoom() {
  return (
    <HomeSection title="What’s inside a room" intro="Everything happens live, next to the music.">
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
        <Tile title="Talk over the best part" body="Live chat sits beside the player, so nobody has to leave the song to react." className="bg-white/[0.07] sm:col-span-2 lg:col-span-4">
          <div className="flex flex-col gap-2.5">
            <Bubble name="Noor" text="wait for the drop" />
            <Bubble name="Kofi" text="WAIT FOR THE DROP" />
            <Bubble name="You" text="ok that was worth it 🔥" mine />
            <div className="flex items-center gap-2.5">
              <Avatar name="Lena" seed="Lena" size="sm" />
              <span className="flex h-9 items-center gap-1.5 rounded-2xl rounded-bl-md bg-white/12 px-4">
                {[0, 1, 2].map((i) => (
                  <span key={i} className="size-1.5 animate-bounce rounded-full bg-white/70" style={{ animationDelay: `${i * 140}ms` }} />
                ))}
              </span>
            </div>
          </div>
        </Tile>

        <Tile title="Pass the crown" body="Hand over the controls to anyone. If the host leaves, the crown moves on by itself." className="bg-[#4d3a14] lg:col-span-2">
          <div className="relative mx-auto flex w-44 items-end justify-between pt-11">
            <Crown className="absolute top-0 left-2.5 size-9 animate-[crown-pass_5s_ease-in-out_infinite] fill-warn text-warn" />
            <Avatar name="Kofi" seed="Kofi" size="xl" />
            <span className="mb-6 h-0.5 flex-1 border-t-2 border-dashed border-white/25" />
            <Avatar name="Lena" seed="Lena" size="xl" />
          </div>
        </Tile>

        <Tile title="One queue, everybody’s songs" body="Search YouTube and add it in one tap. Drag to reorder while the music plays." className="bg-[#173b32] lg:col-span-2">
          <ul className="flex flex-col gap-2">
            {QUEUE.map((t, i) => (
              <li key={t.title} className={cn('flex items-center gap-3 rounded-xl p-2', i === 1 ? '-rotate-2 bg-white/20 shadow-xl' : 'bg-white/[0.08]')}>
                <Art variant={t.art} className="size-10 shrink-0 rounded-lg" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold">{t.title}</span>
                  <span className="block text-xs text-foreground/60">added by {t.by}</span>
                </span>
                <GripVertical className="size-4 shrink-0 text-foreground/50" />
              </li>
            ))}
          </ul>
        </Tile>

        <Tile title="Your room, your rules" body="Decide who can add, reorder and skip. Mute or remove anyone who spoils it." className="bg-[#26344f] lg:col-span-2">
          <ul className="flex flex-col gap-3">
            {RULES.map((r) => (
              <li key={r.label} className="flex items-center justify-between gap-3 text-sm font-medium">
                {r.label}
                <span className={cn('flex h-6 w-10 shrink-0 items-center rounded-full p-0.5', r.on ? 'justify-end bg-brand' : 'bg-white/20')}>
                  <span className="size-5 rounded-full bg-white" />
                </span>
              </li>
            ))}
          </ul>
        </Tile>

        <Tile title="Keep it secret" body="Private rooms never show up in search. Only the invite code or link gets you in." className="bg-[#4a2334] lg:col-span-2">
          <div className="flex flex-col items-center gap-4">
            <span className="flex size-14 items-center justify-center rounded-full bg-white/12">
              <Lock className="size-6" />
            </span>
            <div className="flex gap-1">
              {[...'K7Q4', '–', ...'ZP9M'].map((c, i) => (
                <span key={i} className={cn('flex h-9 items-center justify-center text-sm font-bold', c === '–' ? 'w-2.5 text-white/50' : 'w-6.5 rounded-md bg-white/12')}>
                  {c}
                </span>
              ))}
            </div>
          </div>
        </Tile>
      </ul>
    </HomeSection>
  )
}
