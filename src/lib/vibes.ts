/** Ready-made rooms on Home. Picking one opens the create page filled in. */
export interface Vibe {
  id: string
  name: string
  /** A value from GENRES. */
  genre: string
  line: string
}

export const VIBES: Vibe[] = [
  { id: 'late-night', name: 'Late Night Lo-fi', genre: 'lofi', line: 'Soft beats for whoever is still up.' },
  { id: 'road-trip', name: 'Road Trip', genre: 'rock', line: 'Windows down. Everyone picks one.' },
  { id: 'house-party', name: 'House Party', genre: 'electronic', line: 'Loud. Add your track and wait your turn.' },
  { id: 'slow-sunday', name: 'Slow Sunday', genre: 'jazz', line: 'Coffee, vinyl, nowhere to be.' },
  { id: 'afrobeats-friday', name: 'Afrobeats Friday', genre: 'afrobeats', line: 'Start the weekend in the same room.' },
  { id: 'study-hall', name: 'Study Hall', genre: 'ambient', line: 'Heads down. No lyrics, no small talk.' },
  { id: 'heartbreak-club', name: 'Heartbreak Club', genre: 'rnb', line: 'Sad songs only. Bring tissues.' },
  { id: 'mixtape-swap', name: 'Mixtape Swap', genre: 'pop', line: 'One song each. Then defend it in chat.' },
]

export function findVibe(id: string | null): Vibe | null {
  return VIBES.find((v) => v.id === id) ?? null
}
