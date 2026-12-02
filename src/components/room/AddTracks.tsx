import { forwardRef, useState } from 'react'
import { Check, Loader2, Play, Plus, Search, X } from 'lucide-react'
import { toast } from 'sonner'
import { addTrack, playNow } from '@/features/queue/api'
import { readAddInput, type SearchResult } from '@/features/queue/search'
import type { AddTracksState, Search as TrackSearch } from '@/features/queue/useAddTracks'
import { formatDuration } from '@/lib/format'
import { errorMessage } from '@/lib/supabase/rpc'
import { cn } from '@/lib/utils'
import { thumbnailUrl, watchUrl } from '@/lib/youtube/parse'

const FIRST_PAGE = 6

export const AddTracksBox = forwardRef<HTMLInputElement, { state: AddTracksState }>(function AddTracksBox({ state }, ref) {
  const { text, error, adding, search, change, submit, clear } = state
  const busy = adding || (search != null && search.results == null)
  const isLink = readAddInput(text).kind === 'link'
  const Icon = isLink ? Plus : Search
  return (
    <form
      role="search"
      onSubmit={(event) => {
        event.preventDefault()
        if (!text.trim() || busy) return
        // Puts the phone keyboard away, so it doesn't cover the results.
        if (window.matchMedia('(pointer: coarse)').matches) (document.activeElement as HTMLElement | null)?.blur()
        void submit()
      }}
      className="flex flex-col gap-2"
    >
      <div
        className={cn(
          'flex h-12 items-center gap-2 rounded-full border bg-white/[0.07] pr-1.5 pl-4 focus-within:ring-3',
          error ? 'border-error/70 focus-within:ring-error/20' : 'border-white/[0.08] focus-within:border-brand/60 focus-within:ring-brand/20',
        )}
      >
        <input
          ref={ref}
          value={text}
          onChange={(e) => change(e.target.value)}
          placeholder="Search YouTube or paste a link"
          aria-label="Search YouTube or paste a link"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? 'add-tracks-error' : undefined}
          enterKeyHint={isLink ? 'done' : 'search'}
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
          // 16px on phones: iOS zooms the page in on anything smaller.
          className="h-full min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-subtle lg:text-[0.95rem]"
        />
        {text && (
          <button
            type="button"
            onClick={clear}
            className="flex size-8 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:text-foreground"
            aria-label="Clear"
          >
            <X className="size-4" />
          </button>
        )}
        <button
          type="submit"
          disabled={busy || !text.trim()}
          className="flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-brand px-4 text-sm font-semibold text-brand-foreground disabled:opacity-50"
        >
          {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Icon className="size-4" aria-hidden />}
          {isLink ? 'Add' : 'Search'}
        </button>
      </div>
      {error && (
        <p id="add-tracks-error" className="px-4 text-xs text-error" role="alert">
          {error}
        </p>
      )}
    </form>
  )
})

const PILL = 'flex h-9 items-center gap-1.5 rounded-full px-3.5 text-sm font-semibold transition-colors disabled:opacity-60'

interface ResultRowProps {
  result: SearchResult
  roomId: string
  canPlayNow: boolean
  /** Playing or up next already. */
  queued: boolean
  onPlayed: () => void
}

function ResultRow({ result, roomId, canPlayNow, queued, onPlayed }: ResultRowProps) {
  const [busy, setBusy] = useState<'play' | 'add' | null>(null)
  const [noArt, setNoArt] = useState(false)
  // Not a bare id: the server reads those too, but a link can't be mistaken.
  const url = watchUrl(result.videoId)

  const play = async () => {
    setBusy('play')
    try {
      await playNow(roomId, url)
      onPlayed()
    } catch (err) {
      toast.error(errorMessage(err, 'Could not play this track.'))
      setBusy(null)
    }
  }

  const add = async () => {
    setBusy('add')
    try {
      await addTrack(roomId, url)
    } catch (err) {
      toast.error(errorMessage(err, 'Could not add this track.'))
    } finally {
      setBusy(null)
    }
  }

  return (
    <li className="flex gap-3.5 rounded-2xl p-2.5 hover:bg-white/[0.06]">
      <span className="relative block aspect-video w-28 shrink-0 self-start overflow-hidden rounded-xl bg-raised sm:w-32">
        {!noArt && (
          <img src={thumbnailUrl(result.videoId, 'mq')} alt="" loading="lazy" decoding="async" onError={() => setNoArt(true)} className="size-full object-cover" />
        )}
        {result.durationSeconds ? (
          <span className="absolute right-1 bottom-1 rounded-md bg-black/80 px-1.5 py-0.5 text-[0.7rem] font-semibold text-white tabular-nums">
            {formatDuration(result.durationSeconds)}
          </span>
        ) : null}
      </span>
      <div className="min-w-0 flex-1">
        <p className="line-clamp-2 text-[0.95rem] leading-snug font-semibold break-words">{result.title}</p>
        {result.artist && <p className="mt-0.5 truncate text-xs text-muted-foreground">{result.artist}</p>}
        <div className="mt-2 flex flex-wrap gap-2">
          {canPlayNow && (
            <button type="button" onClick={play} disabled={busy != null} className={cn(PILL, 'bg-white text-ink hover:bg-white/90')} aria-label={`Play ${result.title} now`}>
              {busy === 'play' ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Play className="size-3.5 fill-current" aria-hidden />}
              Play now
            </button>
          )}
          <button
            type="button"
            onClick={add}
            disabled={busy != null || queued}
            className={cn(PILL, queued ? 'text-brand disabled:opacity-100' : 'bg-white/12 hover:bg-white/20')}
            aria-label={queued ? `${result.title} is in the queue` : `Add ${result.title} to the queue`}
          >
            {busy === 'add' ? <Loader2 className="size-4 animate-spin" aria-hidden /> : queued ? <Check className="size-4" aria-hidden /> : <Plus className="size-4" aria-hidden />}
            {queued ? 'In queue' : 'Add to queue'}
          </button>
        </div>
      </div>
    </li>
  )
}

/** Takes the queue's place while someone is choosing. */
export function SearchResults({
  search,
  roomId,
  canPlayNow,
  queuedIds,
  onDone,
}: {
  search: TrackSearch
  roomId: string
  canPlayNow: boolean
  queuedIds: Set<string>
  onDone: () => void
}) {
  const [showAll, setShowAll] = useState(false)
  const { query, results } = search
  const shown = showAll ? results : results?.slice(0, FIRST_PAGE)
  return (
    <div className="mt-4 flex min-h-0 flex-1 flex-col">
      <div className="flex items-center justify-between gap-3 pb-2 pl-2.5">
        <p className="min-w-0 truncate text-sm text-muted-foreground" role="status">
          {results == null ? 'Searching YouTube…' : results.length ? 'Results from YouTube' : 'No results'}
        </p>
        <button type="button" onClick={onDone} className="flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3 text-sm font-semibold hover:bg-white/10">
          <X className="size-4" aria-hidden />
          Back to queue
        </button>
      </div>

      <div className="scroll-thin -mx-2 min-h-0 flex-1 overflow-y-auto px-2">
        {results == null ? (
          <ul className="flex flex-col gap-1" aria-hidden>
            {[0, 1, 2, 3].map((i) => (
              <li key={i} className="flex animate-pulse gap-3.5 p-2.5">
                <span className="aspect-video w-28 shrink-0 rounded-xl bg-white/10 sm:w-32" />
                <span className="flex flex-1 flex-col gap-2 pt-1">
                  <span className="h-3.5 w-4/5 rounded-full bg-white/10" />
                  <span className="h-3 w-2/5 rounded-full bg-white/10" />
                </span>
              </li>
            ))}
          </ul>
        ) : results.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-white/12 px-4 py-8 text-center text-sm text-muted-foreground">
            YouTube has nothing playable for “{query}”. Try the artist and song name.
          </p>
        ) : (
          <>
            <ul className="flex flex-col gap-1">
              {shown?.map((result) => (
                <ResultRow key={result.videoId} result={result} roomId={roomId} canPlayNow={canPlayNow} queued={queuedIds.has(result.videoId)} onPlayed={onDone} />
              ))}
            </ul>
            {!showAll && results.length > FIRST_PAGE && (
              <button type="button" onClick={() => setShowAll(true)} className="mt-2 mb-1 h-11 w-full rounded-full bg-white/[0.08] text-sm font-semibold hover:bg-white/15">
                Show {results.length - FIRST_PAGE} more
              </button>
            )}
          </>
        )}
      </div>
    </div>
  )
}
