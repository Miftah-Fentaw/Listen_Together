import { PlugZap } from 'lucide-react'
import { isSupabaseConfigured } from '@/lib/supabase/client'

/** Shown to developers until Supabase credentials are configured. */
export function BackendNotice() {
  if (isSupabaseConfigured) return null
  return (
    <div className="mx-4 mt-4 flex items-start gap-3 rounded-2xl border border-warn/25 bg-warn/10 px-4 py-3 text-sm sm:mx-6 lg:mx-8">
      <PlugZap className="mt-0.5 size-4 shrink-0 text-warn" aria-hidden />
      <p className="text-foreground/85">
        <span className="font-semibold text-warn">Backend not connected.</span> Add{' '}
        <code className="rounded bg-black/30 px-1 py-0.5 text-xs">VITE_SUPABASE_URL</code> and{' '}
        <code className="rounded bg-black/30 px-1 py-0.5 text-xs">VITE_SUPABASE_PUBLISHABLE_KEY</code> to{' '}
        <code className="rounded bg-black/30 px-1 py-0.5 text-xs">.env.local</code> and restart the dev server. Rooms, chat and playback
        need it.
      </p>
    </div>
  )
}
