const ADJECTIVES = [
  'Velvet', 'Neon', 'Midnight', 'Golden', 'Lunar', 'Electric', 'Cosmic', 'Mellow', 'Hazy', 'Crimson',
  'Silver', 'Sunny', 'Wild', 'Quiet', 'Lucky', 'Indigo', 'Analog', 'Echo', 'Retro', 'Solar',
  'Dreamy', 'Funky', 'Jazzy', 'Breezy', 'Stellar', 'Mystic', 'Amber', 'Arctic', 'Swift', 'Gentle',
]

const NOUNS = [
  'Otter', 'Falcon', 'Panda', 'Fox', 'Koala', 'Lynx', 'Heron', 'Raven', 'Tiger', 'Dolphin',
  'Comet', 'Cassette', 'Vinyl', 'Synth', 'Bass', 'Groove', 'Rhythm', 'Tempo', 'Chord', 'Melody',
  'Wave', 'Owl', 'Moth', 'Badger', 'Sparrow', 'Gecko', 'Orca', 'Bison', 'Ferret', 'Puffin',
]

function pick<T>(list: readonly T[]): T {
  const index = crypto.getRandomValues(new Uint32Array(1))[0] % list.length
  return list[index]
}

/** Handle-style suggestion, e.g. "velvetotter". */
export function randomNickname(): string {
  return `${pick(ADJECTIVES)}${pick(NOUNS)}`.toLowerCase()
}

export const NICKNAME_MIN = 2
export const NICKNAME_MAX = 20

/** Same rules as the server (supabase/functions/_shared/validation.ts). */
export function validateNickname(raw: string): string | null {
  const value = raw.replace(/\s+/g, ' ').trim()
  if (value.length < NICKNAME_MIN) return `Use at least ${NICKNAME_MIN} characters.`
  if (value.length > NICKNAME_MAX) return `Use at most ${NICKNAME_MAX} characters.`
  if (!/^[\p{L}\p{N}][\p{L}\p{N} ._'-]*$/u.test(value)) return "Letters, numbers, spaces and . _ ' - only."
  return null
}

export function normalizeNickname(raw: string): string {
  return raw.replace(/\s+/g, ' ').trim()
}
