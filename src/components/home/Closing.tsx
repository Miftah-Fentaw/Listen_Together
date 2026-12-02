import { Link } from 'react-router'
import { Link2, Play, Plus, type LucideIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { HomeSection } from './HomeSection'

const STEPS: { icon: LucideIcon; title: string; body: string }[] = [
  { icon: Plus, title: 'Start a room', body: 'Name it, pick public or private. It’s ready in seconds.' },
  { icon: Link2, title: 'Send the link', body: 'Friends join with the link or an 8-character code and just a nickname.' },
  { icon: Play, title: 'Press play', body: 'Queue YouTube tracks. Everyone hears the same second, wherever they are.' },
]

export function HowItWorks() {
  return (
    <HomeSection id="how-it-works" title="Three steps and you’re in">
      <ol className="grid gap-8 md:grid-cols-3 md:gap-6">
        {STEPS.map(({ icon: Icon, title, body }, i) => (
          <li key={title} className="flex gap-5 md:flex-col md:gap-4">
            <span className="text-[4.5rem] leading-[0.8] font-extrabold tracking-[-0.06em] text-brand tabular-nums md:text-[6.5rem]" aria-hidden>
              {i + 1}
            </span>
            <div>
              <h3 className="flex items-center gap-2 text-lg font-bold">
                <Icon className="size-4.5 text-muted-foreground" aria-hidden />
                {title}
              </h3>
              <p className="mt-1.5 leading-relaxed text-muted-foreground">{body}</p>
            </div>
          </li>
        ))}
      </ol>
    </HomeSection>
  )
}

const QUESTIONS = [
  {
    q: 'What is VibeShare?',
    a: 'VibeShare (vibestogether.vercel.app) is an open-source Listen Together platform. Pick a nickname, open a public or private room, and listen to YouTube tracks in real-time sync with friends.',
  },
  { q: 'Do I need an account?', a: 'No. You pick a nickname and you’re in. There’s no email, password or phone number.' },
  { q: 'Where does the music come from?', a: 'YouTube. Search for a song or paste a link, and everyone’s browser plays that video, kept on the same second.' },
  { q: 'Who controls what’s playing?', a: 'The host plays, pauses and seeks. The host also decides whether everyone else can add, reorder or skip tracks.' },
  { q: 'What if the host leaves?', a: 'The person who has been there longest becomes the host, and the music carries on.' },
  { q: 'How long does a room last?', a: 'As long as someone is in it. When the last person leaves, the room, its chat and its queue are deleted.' },
  { q: 'Does it work on my phone?', a: 'Yes, in the browser, with nothing to install. Keep the page open: most phones stop YouTube when the screen locks.' },
]

export function Questions() {
  return (
    <HomeSection title="Before you ask">
      <div className="grid items-start gap-x-8 border-t border-white/10 lg:grid-cols-2">
        {QUESTIONS.map(({ q, a }) => (
          <details key={q} className="group border-b border-white/10">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-4 rounded-lg py-5 text-left font-semibold outline-none focus-visible:ring-3 focus-visible:ring-ring/50 [&::-webkit-details-marker]:hidden">
              {q}
              <Plus className="size-5 shrink-0 text-muted-foreground transition-transform duration-200 group-open:rotate-45" aria-hidden />
            </summary>
            <p className="pr-9 pb-5 leading-relaxed text-muted-foreground">{a}</p>
          </details>
        ))}
      </div>
    </HomeSection>
  )
}

/** Last call: a record waiting for someone to drop the needle. */
export function LastCall() {
  return (
    <section aria-labelledby="last-call" className="relative mt-16 overflow-hidden rounded-[1.75rem] bg-brand text-brand-foreground sm:mt-20">
      <svg viewBox="0 0 400 400" className="absolute -right-24 -bottom-32 w-80 animate-[spin_14s_linear_infinite] sm:top-1/2 sm:-right-20 sm:bottom-auto sm:w-[28rem] sm:-translate-y-1/2" aria-hidden>
        <circle cx="200" cy="200" r="198" fill="#10160f" />
        {[178, 160, 142, 124, 106].map((r) => (
          <circle key={r} cx="200" cy="200" r={r} fill="none" stroke="#fff" strokeOpacity="0.09" strokeWidth="2" />
        ))}
        <path d="M200 22a178 178 0 0 1 126 52l-50 50a108 108 0 0 0-76-32zM200 378a178 178 0 0 1-126-52l50-50a108 108 0 0 0 76 32z" fill="#fff" fillOpacity="0.07" />
        <circle cx="200" cy="200" r="74" fill="#f7f6f2" />
        <path d="M200 126a74 74 0 0 1 64 37l-64 37z" fill="#f2c063" />
        <circle cx="200" cy="200" r="9" fill="#10160f" />
      </svg>
      <div className="relative flex min-h-[26rem] max-w-[32rem] flex-col items-start p-7 sm:min-h-[22rem] sm:justify-center sm:p-12">
        <h2 id="last-call" className="text-[2.5rem] leading-[1.02] font-extrabold tracking-[-0.035em] text-balance sm:text-6xl">
          Somebody has to press play first
        </h2>
        <Button asChild size="2xl" className="mt-7 bg-brand-foreground text-white hover:bg-black">
          <Link to="/create">
            <Play data-icon="inline-start" className="fill-current" />
            Start a room
          </Link>
        </Button>
      </div>
    </section>
  )
}
