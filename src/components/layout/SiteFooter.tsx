import { Link } from 'react-router'
import { APP_NAME } from '@/lib/constants'
import { Logo } from './Logo'

const YEAR = new Date().getFullYear()

const COLUMNS = [
  {
    title: 'Product',
    links: [
      { label: 'Explore Rooms', to: '/explore' },
      { label: 'Create Room', to: '/create' },
      { label: 'Join with code', to: '/join' },
    ],
  },
  {
    title: 'Learn',
    links: [
      { label: 'How It Works', to: '/#how-it-works' },
      { label: 'Real-time sync', to: '/#sync' },
    ],
  },
  {
    title: 'Legal',
    links: [
      { label: 'YouTube Terms', href: 'https://www.youtube.com/t/terms' },
      { label: 'Google Privacy Policy', href: 'https://policies.google.com/privacy' },
    ],
  },
]

export function SiteFooter() {
  return (
    <footer className="mx-auto w-full max-w-[75rem] px-4 sm:px-6">
      <div className="flex flex-col gap-10 border-t border-white/[0.08] py-10 md:flex-row md:justify-between">
        <div className="flex flex-col gap-3">
          <Logo />
          <p className="text-sm text-muted-foreground">Real-time social listening. No accounts, ever.</p>
          <p className="text-xs text-subtle">
            © {YEAR} {APP_NAME}. Playback powered by the YouTube IFrame Player.
          </p>
        </div>
        <div className="grid grid-cols-2 gap-8 sm:grid-cols-3 md:gap-24">
          {COLUMNS.map((col) => (
            <div key={col.title} className="flex flex-col gap-2.5">
              <p className="text-sm font-semibold">{col.title}</p>
              {col.links.map((l) =>
                'to' in l ? (
                  <Link key={l.label} to={l.to!} className="text-sm text-muted-foreground hover:text-foreground">
                    {l.label}
                  </Link>
                ) : (
                  <a key={l.label} href={l.href} target="_blank" rel="noreferrer" className="text-sm text-muted-foreground hover:text-foreground">
                    {l.label}
                  </a>
                ),
              )}
            </div>
          ))}
        </div>
      </div>
    </footer>
  )
}
