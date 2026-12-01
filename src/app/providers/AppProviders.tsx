import { useEffect, type ReactNode } from 'react'
import { Toaster } from '@/components/ui/sonner'
import { TooltipProvider } from '@/components/ui/tooltip'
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
  // Toasts at the top: the bottom holds the player bar and the chat box.
  return (
    <TooltipProvider delayDuration={300}>
      <SessionSync />
      {children}
      <Toaster position="top-center" duration={4000} closeButton />
    </TooltipProvider>
  )
}
