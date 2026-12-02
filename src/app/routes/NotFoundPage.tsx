import { Link } from 'react-router'
import { Disc3 } from 'lucide-react'
import { PAGE } from '@/components/layout/page'
import { Button } from '@/components/ui/button'
import { usePageSeo } from '@/hooks/usePageSeo'

export function NotFoundPage() {
  usePageSeo({
    title: 'Page Not Found',
    description: 'The requested VibeShare page could not be found.',
    path: '/404',
    noindex: true,
  })
  return (
    <div className={`${PAGE} pt-2 lg:pt-8`}>
      <div className="flex flex-col items-center py-20 text-center">
        <span className="flex size-20 items-center justify-center rounded-full bg-white/10">
          <Disc3 className="size-9 animate-[spin_6s_linear_infinite]" aria-hidden />
        </span>
        <h1 className="mt-6 text-3xl font-bold tracking-tight">This page skipped a beat</h1>
        <p className="mt-3 text-muted-foreground">We couldn’t find what you were looking for.</p>
        <div className="mt-8 flex gap-3">
          <Button asChild variant="brand" size="xl">
            <Link to="/">Go home</Link>
          </Button>
          <Button asChild variant="glass" size="xl">
            <Link to="/explore">Live rooms</Link>
          </Button>
        </div>
      </div>
    </div>
  )
}
