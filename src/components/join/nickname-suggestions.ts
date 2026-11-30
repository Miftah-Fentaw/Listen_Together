/** "maya" is taken → ["maya2", "maya.wav"] */
export function nicknameSuggestions(name: string): string[] {
  const base = name.trim().slice(0, 16)
  return [`${base}2`, `${base}.wav`]
}
