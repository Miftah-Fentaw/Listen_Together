import { isRouteErrorResponse, Link, useRouteError } from 'react-router'
import { AlertTriangle } from 'lucide-react'
import { Button } from '@/components/ui/button'

export function RouteError() {
  const error = useRouteError()
  const message = isRouteErrorResponse(error)
    ? `${error.status} ${error.statusText}`
    : 'Something unexpected happened. Reloading usually fixes it.'

  if (!isRouteErrorResponse(error)) console.error(error)

  return (
    <div className="flex min-h-dvh items-center justify-center p-4">
      <div className="glass flex w-full max-w-md flex-col items-center gap-4 rounded-[2rem] border border-white/10 px-6 py-12 text-center">
        <span className="flex size-14 items-center justify-center rounded-full bg-warn/15">
          <AlertTriangle className="size-6 text-warn" aria-hidden />
        </span>
        <h1 className="text-2xl font-bold tracking-tight">This screen hit a wrong note</h1>
        <p className="max-w-sm text-muted-foreground">{message}</p>
        <div className="mt-2 flex gap-3">
          <Button variant="brand" size="xl" onClick={() => window.location.reload()}>
            Reload
          </Button>
          <Button variant="glass" size="xl" asChild>
            <Link to="/">Home</Link>
          </Button>
        </div>
      </div>
    </div>
  )
}
