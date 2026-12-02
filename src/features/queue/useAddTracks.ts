import { useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { errorMessage } from '@/lib/supabase/rpc'
import { addTrack } from './api'
import { readAddInput, SEARCH_MAX, SEARCH_MIN, searchYouTube, type SearchResult } from './search'

export interface Search {
  query: string
  /** null while loading */
  results: SearchResult[] | null
}

/** The add box: search YouTube by name, or paste a link to add it straight away. */
export function useAddTracks(roomId: string) {
  const [text, setText] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [adding, setAdding] = useState(false)
  const [search, setSearch] = useState<Search | null>(null)
  // Only the newest search may show its results.
  const latest = useRef(0)
  useEffect(() => () => void (latest.current += 1), [])

  const close = () => {
    latest.current += 1
    setSearch(null)
  }

  const change = (value: string) => {
    setText(value)
    setError(null)
    if (!value) close()
  }

  const submit = async () => {
    const input = readAddInput(text)
    if (input.kind === 'bad-link') return setError('Only YouTube links work here. You can also search by name.')

    if (input.kind === 'link') {
      setAdding(true)
      setError(null)
      try {
        const item = await addTrack(roomId, input.url)
        setText('')
        close()
        toast.success('Added to the queue', { description: item.title })
      } catch (err) {
        setError(errorMessage(err, 'Could not add this track.'))
      } finally {
        setAdding(false)
      }
      return
    }

    const query = input.query.slice(0, SEARCH_MAX)
    if (query.length < SEARCH_MIN) return setError('Type at least 2 letters to search.')
    const id = ++latest.current
    setError(null)
    setSearch({ query, results: null })
    try {
      const results = await searchYouTube(roomId, query)
      if (id === latest.current) setSearch({ query, results })
    } catch (err) {
      if (id !== latest.current) return
      setSearch(null)
      setError(errorMessage(err, 'Search didn’t work. Try again.'))
    }
  }

  return { text, error, adding, search, change, submit, clear: () => change('') }
}

export type AddTracksState = ReturnType<typeof useAddTracks>
