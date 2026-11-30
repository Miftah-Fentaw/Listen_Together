import { Link } from 'react-router'
import { Disc3 } from 'lucide-react'
import { Button } from '@/components/ui/button'

export function NotFoundPage() {
  return (
    <div className="mx-auto flex max-w-md flex-col items-center px-4 py-24 text-center">
      <Disc3 className="mb-6 size-14 text-brand" aria-hidden />
      <h1 className="text-3xl font-semibold tracking-tight">This page skipped a beat</h1>
      <p className="mt-3 text-muted-foreground">We couldn’t find what you were looking for.</p>
      <div className="mt-8 flex gap-3">
        <Button asChild>
          <Link to="/">Go home</Link>
        </Button>
        <Button asChild variant="outline">
          <Link to="/explore">Explore rooms</Link>
        </Button>
      </div>
    </div>
  )
}
