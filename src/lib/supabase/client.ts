import { createClient, type SupabaseClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
// Prefer the new publishable key; fall back to the legacy anon key.
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || import.meta.env.VITE_SUPABASE_ANON_KEY

export const isSupabaseConfigured = Boolean(url && key)

export class BackendNotConfiguredError extends Error {
  constructor() {
    super('Supabase is not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY.')
    this.name = 'BackendNotConfiguredError'
  }
}

let client: SupabaseClient | null = null

/** The browser client. Only ever uses the public (anon/publishable) key. */
export function getSupabase(): SupabaseClient {
  if (!url || !key) throw new BackendNotConfiguredError()
  client ??= createClient(url, key, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: false,
      storageKey: 'lt.auth',
    },
    realtime: { params: { eventsPerSecond: 20 } },
  })
  return client
}
