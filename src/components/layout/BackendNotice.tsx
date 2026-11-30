import { PlugZap } from 'lucide-react'
import { isSupabaseConfigured } from '@/lib/supabase/client'

/** Shown to developers until Supabase credentials are configured. */
export function BackendNotice() {
  if (isSupabaseConfigured) return null
  return (
    <div className="border-b border-amber-400/15 bg-amber-400/[0.06]">
      <div className="mx-auto flex w-full max-w-6xl items-start gap-3 px-4 py-3 text-sm sm:px-6">
        <PlugZap className="mt-0.5 size-4 shrink-0 text-amber-300" aria-hidden />
        <p className="text-amber-100/90">
          <span className="font-medium text-amber-200">Backend not connected.</span> Add{' '}
          <code className="rounded bg-black/30 px-1 py-0.5 text-xs">VITE_SUPABASE_URL</code> and{' '}
          <code className="rounded bg-black/30 px-1 py-0.5 text-xs">VITE_SUPABASE_PUBLISHABLE_KEY</code> to{' '}
          <code className="rounded bg-black/30 px-1 py-0.5 text-xs">.env.local</code> and restart the dev server. Rooms,
          chat and playback need it.
        </p>
      </div>
    </div>
  )
}
