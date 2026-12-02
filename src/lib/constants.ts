export const APP_NAME = 'Listen Together'
export const BRAND_NAME = 'VibeShare'
export const APP_TAGLINE = 'Music is better together.'
export const SITE_URL = 'https://vibestogether.vercel.app'
export const REPO_URL = 'https://github.com/Miftah-Fentaw/Listen_Together'
export const LICENSE_URL = 'https://github.com/Miftah-Fentaw/Listen_Together/blob/main/LICENSE'

export const CAPACITY_PRESETS = [10, 25, 50] as const
/** "No limit" in the UI; the backend still caps rooms at this size. */
export const CAPACITY_NO_LIMIT = 500
export const DEFAULT_CAPACITY = 25

export const ROOM_NAME_MAX = 40
export const ROOM_DESCRIPTION_MAX = 160

export const GENRES = [
  { value: 'lofi', label: 'Lo-fi' },
  { value: 'indie', label: 'Indie' },
  { value: 'jazz', label: 'Jazz' },
  { value: 'hiphop', label: 'Hip-hop' },
  { value: 'electronic', label: 'Electronic' },
  { value: 'pop', label: 'Pop' },
  { value: 'rnb', label: 'R&B' },
  { value: 'rock', label: 'Rock' },
  { value: 'ambient', label: 'Ambient' },
  { value: 'afrobeats', label: 'Afrobeats' },
  { value: 'classical', label: 'Classical' },
  { value: 'latin', label: 'Latin' },
  { value: 'kpop', label: 'K-pop' },
  { value: 'metal', label: 'Metal' },
  { value: 'other', label: 'Other' },
] as const

export function genreLabel(value: string | null | undefined): string | null {
  return GENRES.find((g) => g.value === value)?.label ?? null
}

export function capacityLabel(n: number): string {
  return n >= CAPACITY_NO_LIMIT ? 'No limit' : String(n)
}
