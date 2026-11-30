// Private-room invitation codes are only stored hashed on the server, so the
// browser keeps the plain code it used (or received) to show it in the share
// dialog and to rejoin after its membership expires.

const KEY = 'lt.invites'

interface StoredInvite {
  code: string
  savedAt: number
}

function readAll(): Record<string, StoredInvite> {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '{}') as Record<string, StoredInvite>
  } catch {
    return {}
  }
}

function writeAll(all: Record<string, StoredInvite>) {
  try {
    localStorage.setItem(KEY, JSON.stringify(all))
  } catch {
    /* storage may be unavailable (private mode); sharing still works for this page view */
  }
}

export function saveInvite(slug: string, code: string): void {
  const all = readAll()
  all[slug] = { code, savedAt: Date.now() }
  // Keep the 30 most recent.
  const trimmed = Object.fromEntries(
    Object.entries(all)
      .sort(([, a], [, b]) => b.savedAt - a.savedAt)
      .slice(0, 30),
  )
  writeAll(trimmed)
}

export function getInvite(slug: string): string | null {
  return readAll()[slug]?.code ?? null
}

export function forgetInvite(slug: string): void {
  const all = readAll()
  delete all[slug]
  writeAll(all)
}

/** Accepts a bare code ("K7Q4-ZP9M"), or a full invite link, and returns "K7Q4-ZP9M". */
export function parseInviteInput(input: string): string | null {
  const trimmed = input.trim()
  const fromUrl = trimmed.match(/\/(?:j|join|r)\/([A-Za-z0-9-]{8,9})(?:[/?#]|$)/)
  const raw = (fromUrl?.[1] ?? trimmed).toUpperCase().replace(/[^A-Z0-9]/g, '')
  if (raw.length !== 8) return null
  return `${raw.slice(0, 4)}-${raw.slice(4)}`
}

/** Short invite link, e.g. listen-together.app/j/K7Q4ZP9M */
export function inviteLink(code: string): string {
  return `${window.location.origin}/j/${code.replace('-', '')}`
}

export function roomLink(slug: string): string {
  return `${window.location.origin}/r/${slug}`
}

/** Room code as displayed: lofi-7k2q → LOFI-7K2Q */
export function roomCode(slug: string): string {
  return slug.toUpperCase()
}

export function displayLink(url: string): string {
  return url.replace(/^https?:\/\//, '')
}
