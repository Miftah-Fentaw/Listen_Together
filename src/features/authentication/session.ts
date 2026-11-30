import { isAuthApiError, isAuthRetryableFetchError, type AuthError } from '@supabase/supabase-js'
import { getSupabase } from '@/lib/supabase/client'
import { badKeyMessage, unreachableMessage } from '@/lib/supabase/errors'
import { useSessionStore } from '@/stores/session-store'

let pending: Promise<string> | null = null

/**
 * Returns the current anonymous user id, creating an anonymous Supabase
 * session on first use. No email, password or personal data involved.
 * Called lazily (create/join/room) so casual visitors browsing the landing
 * page don't create auth users.
 */
export async function ensureSession(): Promise<string> {
  const supabase = getSupabase()
  const { data } = await supabase.auth.getSession()
  if (data.session?.user) {
    useSessionStore.getState().setUser(data.session.user.id)
    return data.session.user.id
  }

  pending ??= (async () => {
    useSessionStore.getState().setStatus('loading')
    const { data: signIn, error } = await supabase.auth.signInAnonymously()
    if (error || !signIn.user) {
      useSessionStore.getState().setStatus('error')
      throw new Error(describeSignInError(error))
    }
    useSessionStore.getState().setUser(signIn.user.id)
    return signIn.user.id
  })().finally(() => {
    pending = null
  })

  return pending
}

function describeSignInError(error: AuthError | null): string {
  if (!error) return 'Could not start a session. Please try again.'
  // Network-level failure: wrong project URL, project paused, or offline.
  if (isAuthRetryableFetchError(error) || error.status === 0) return unreachableMessage()
  if (/anonymous/i.test(error.message)) {
    return 'Anonymous sessions are disabled on this Supabase project. Enable them under Authentication → Sign In / Providers.'
  }
  if (/api ?key/i.test(error.message) || (isAuthApiError(error) && error.status === 401)) return badKeyMessage()
  return `Could not start a session: ${error.message}`
}

/** Drops a session the server no longer accepts, so the next call starts fresh. */
export async function resetSession(): Promise<void> {
  const supabase = getSupabase()
  await supabase.auth.signOut({ scope: 'local' }).catch(() => undefined)
  useSessionStore.getState().setUser(null)
}
