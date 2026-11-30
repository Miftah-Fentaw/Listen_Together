import { useEffect, type ReactNode } from 'react'
import { Toaster } from '@/components/ui/sonner'
import { TooltipProvider } from '@/components/ui/tooltip'
import { useIsDesktop } from '@/hooks/useMediaQuery'
import { getSupabase, isSupabaseConfigured } from '@/lib/supabase/client'
import { useSessionStore } from '@/stores/session-store'

/** Mirrors an existing anonymous session into the store without creating one. */
function SessionSync() {
  useEffect(() => {
    if (!isSupabaseConfigured) return
    const supabase = getSupabase()
    const { setUser } = useSessionStore.getState()
    void supabase.auth.getSession().then(({ data }) => setUser(data.session?.user.id ?? null))
    const { data } = supabase.auth.onAuthStateChange((_event, session) => setUser(session?.user.id ?? null))
    return () => data.subscription.unsubscribe()
  }, [])
  return null
}

export function AppProviders({ children }: { children: ReactNode }) {
  // Toasts: bottom-right on desktop, top-centre on mobile; dismiss after 4 s.
  const desktop = useIsDesktop()
  return (
    <TooltipProvider delayDuration={300}>
      <SessionSync />
      {children}
      <Toaster position={desktop ? 'bottom-right' : 'top-center'} duration={4000} closeButton />
    </TooltipProvider>
  )
}
