// Human-readable explanations for "couldn't talk to the backend" failures.
// A failed request usually is NOT the visitor's internet: it's a wrong project
// URL or a database that hasn't been set up. Say which, at least in dev.

const url = import.meta.env.VITE_SUPABASE_URL ?? ''

function host(): string {
  try {
    return new URL(url).host
  } catch {
    return url || '(not set)'
  }
}

const offline = () => typeof navigator !== 'undefined' && navigator.onLine === false

/** The Supabase project itself could not be reached. */
export function unreachableMessage(): string {
  if (offline()) return 'You appear to be offline. Reconnect and try again.'
  if (import.meta.env.DEV) {
    return `Can’t reach the Supabase project at ${host()}. Check VITE_SUPABASE_URL in .env.local and that the project isn’t paused, then restart the dev server.`
  }
  return 'The server isn’t responding right now. Please try again in a moment.'
}

/** Auth reached Supabase but the key was refused. */
export function badKeyMessage(): string {
  return import.meta.env.DEV
    ? 'Supabase rejected the API key. Check VITE_SUPABASE_PUBLISHABLE_KEY (or VITE_SUPABASE_ANON_KEY) in .env.local, then restart the dev server.'
    : 'Could not start a session. Please try again later.'
}

/** The tables / functions don't exist: migrations were never applied. */
export function databaseNotReadyMessage(): string {
  return import.meta.env.DEV
    ? `The database on ${host()} isn’t set up yet. Apply the migrations: npx supabase db push (or paste supabase/migrations/*.sql into the SQL editor in order).`
    : 'This app isn’t fully set up yet. Please try again later.'
}
