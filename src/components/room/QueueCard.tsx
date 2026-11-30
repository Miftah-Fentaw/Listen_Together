import { forwardRef, useImperativeHandle, useMemo, useRef, useState } from 'react'
import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core'
import { arrayMove, SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { BarChart3, ChevronDown, GripVertical, History, Link2, ListMusic, Loader2, Play, Plus, ShieldCheck, Shuffle, X } from 'lucide-react'
import { toast } from 'sonner'
import { TrackArt } from '@/components/common/Art'
import { FieldLabel } from '@/components/common/Pills'
import { updatePlayback } from '@/features/playback/api'
import { addTrack, removeTrack, reorderQueue, splitQueue } from '@/features/queue/api'
import { fetchQueue } from '@/features/rooms/api'
import { formatDuration } from '@/lib/format'
import { extractVideoId } from '@/lib/youtube/parse'
import { errorMessage } from '@/lib/supabase/rpc'
import { cn } from '@/lib/utils'
import { selectCanQueue, selectCanReorder, selectCanSkip, selectIsHost, useRoomStore } from '@/stores/room-store'
import type { QueueItem } from '@/types/domain'

export interface QueueCardHandle {
  focusAdd: () => void
}

const AddTrack = forwardRef<HTMLInputElement, { roomId: string; large?: boolean }>(function AddTrack({ roomId, large }, ref) {
  const [url, setUrl] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!url.trim()) return
    if (!extractVideoId(url)) {
      setError('That doesn’t look like a YouTube link.')
      return
    }
    setPending(true)
    setError(null)
    try {
      const item = await addTrack(roomId, url)
      setUrl('')
      toast.success('Added to the queue', { description: item.title })
    } catch (err) {
      setError(errorMessage(err, 'Could not add this track.'))
    } finally {
      setPending(false)
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-2">
      <div
        className={cn(
          'flex items-center gap-2 rounded-2xl border bg-black/30 pr-1.5 pl-3.5 focus-within:ring-3',
          large ? 'h-13' : 'h-12',
          error ? 'border-error/70 focus-within:ring-error/20' : 'border-white/10 focus-within:border-brand focus-within:ring-brand/25',
        )}
      >
        <Link2 className="size-4.5 shrink-0 text-muted-foreground" aria-hidden />
        <input
          ref={ref}
          value={url}
          onChange={(e) => {
            setUrl(e.target.value)
            setError(null)
          }}
          placeholder="Paste a YouTube link…"
          aria-label="YouTube link to add"
          aria-invalid={error ? true : undefined}
          inputMode="url"
          autoComplete="off"
          className="h-full min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-subtle"
        />
        <button
          type="submit"
          disabled={pending || !url.trim()}
          className="flex h-9 shrink-0 items-center gap-1.5 rounded-xl bg-brand px-3.5 text-sm font-semibold text-white disabled:opacity-50"
        >
          {pending ? <Loader2 className="size-4 animate-spin" /> : <Plus className="size-4" />}
          Add
        </button>
      </div>
      <p className={cn('px-1 text-xs', error ? 'text-red-300' : 'text-subtle')} role={error ? 'alert' : undefined}>
        {error ?? 'youtube.com/watch, youtu.be, Shorts or a video ID'}
      </p>
    </form>
  )
})

function Row({
  item,
  draggable,
  canPlay,
  canRemove,
  mine,
  roomId,
}: {
  item: QueueItem
  draggable: boolean
  canPlay: boolean
  canRemove: boolean
  mine: boolean
  roomId: string
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: item.id, disabled: !draggable })
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn(
        'group flex items-center gap-3 rounded-2xl border px-2 py-2 transition-colors',
        mine ? 'border-brand/50 bg-white/[0.03]' : 'border-transparent hover:bg-white/[0.03]',
        isDragging && 'relative z-10 border-brand bg-raised shadow-2xl',
      )}
    >
      {draggable ? (
        <button
          type="button"
          className="flex h-9 w-4 shrink-0 cursor-grab touch-none items-center justify-center text-subtle hover:text-foreground focus-visible:outline-none active:cursor-grabbing"
          aria-label={`Reorder ${item.title}`}
          {...attributes}
          {...listeners}
        >
          <GripVertical className="size-4" />
        </button>
      ) : (
        <span className="w-1" />
      )}
      <TrackArt seed={item.id} thumbnailUrl={item.thumbnailUrl} className="size-11 shrink-0 rounded-lg" />
      <button
        type="button"
        disabled={!canPlay}
        onClick={() => updatePlayback(roomId, 'play_item', { itemId: item.id }).catch((err) => toast.error(errorMessage(err)))}
        className="min-w-0 flex-1 text-left disabled:cursor-default"
        title={canPlay ? 'Play now' : undefined}
      >
        <span className="block truncate text-sm font-semibold">{item.title}</span>
        <span className="block truncate text-xs text-muted-foreground">
          {item.artist ?? 'YouTube'} · {mine ? 'you' : item.addedByNickname}
        </span>
      </button>
      {item.durationSeconds && <span className="text-xs text-subtle tabular-nums">{formatDuration(item.durationSeconds)}</span>}
      {canRemove && (
        <button
          type="button"
          onClick={() => removeTrack(roomId, item.id).catch((err) => toast.error(errorMessage(err)))}
          className="flex size-7 shrink-0 items-center justify-center rounded-full text-subtle hover:bg-white/10 hover:text-foreground"
          aria-label={`Remove ${item.title}`}
        >
          <X className="size-4" />
        </button>
      )}
    </li>
  )
}

function permissionNote(queue: boolean, reorder: boolean, skip: boolean) {
  const add = queue ? 'Everyone can add tracks.' : 'Only the host can add tracks.'
  if (reorder && skip) return `${add} Listeners can also reorder and skip.`
  if (reorder) return `${add} Listeners can reorder; only the host can skip.`
  return `${add} Only the host can reorder or remove.`
}

export const QueueCard = forwardRef<QueueCardHandle, { className?: string }>(function QueueCard({ className }, ref) {
  const room = useRoomStore((s) => s.room)!
  const queue = useRoomStore((s) => s.queue)
  const me = useRoomStore((s) => s.me)
  const isHost = useRoomStore(selectIsHost)
  const canQueue = useRoomStore(selectCanQueue)
  const canReorder = useRoomStore(selectCanReorder)
  const canSkip = useRoomStore(selectCanSkip)
  const inputRef = useRef<HTMLInputElement>(null)
  const [showHistory, setShowHistory] = useState(false)

  useImperativeHandle(ref, () => ({ focusAdd: () => inputRef.current?.focus() }), [])

  const { history, current, upcoming } = useMemo(() => splitQueue(queue, room.currentItemId), [queue, room.currentItemId])
  const idle = room.playbackStatus === 'idle'
  const total = upcoming.length + (current && !idle ? 1 : 0)
  const remaining = [...upcoming, ...(current && !idle ? [current] : [])]
  const minutesLeft = remaining.every((q) => q.durationSeconds) ? Math.round(remaining.reduce((s, q) => s + (q.durationSeconds ?? 0), 0) / 60) : null

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 180, tolerance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )

  const applyOrder = async (ordered: QueueItem[]) => {
    const base = current?.position ?? 0
    useRoomStore.getState().setQueue([...history, ...(current ? [current] : []), ...ordered.map((q, i) => ({ ...q, position: base + i + 1 }))])
    try {
      await reorderQueue(room.id, ordered.map((q) => q.id))
    } catch (err) {
      toast.error(errorMessage(err, 'Could not reorder the queue.'))
      fetchQueue(room.id).then((q) => useRoomStore.getState().setQueue(q), () => undefined)
    }
  }

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return
    const from = upcoming.findIndex((q) => q.id === active.id)
    const to = upcoming.findIndex((q) => q.id === over.id)
    if (from >= 0 && to >= 0) void applyOrder(arrayMove(upcoming, from, to))
  }

  const shuffle = () => {
    if (upcoming.length < 2) return
    const next = [...upcoming]
    for (let i = next.length - 1; i > 0; i--) {
      const j = crypto.getRandomValues(new Uint32Array(1))[0] % (i + 1)
      ;[next[i], next[j]] = [next[j], next[i]]
    }
    void applyOrder(next)
    toast('Queue shuffled')
  }

  const empty = queue.length === 0

  return (
    <section aria-label="Shared queue" className={cn('flex min-h-0 flex-col', className)}>
      <header className="flex items-start justify-between gap-3 pb-4">
        <div>
          <h2 className="text-lg font-bold">Shared queue</h2>
          <p className="text-sm text-muted-foreground">
            {total} track{total === 1 ? '' : 's'}
            {minutesLeft !== null && total > 0 ? ` · ${minutesLeft} min left` : ''}
          </p>
        </div>
        {canReorder && (
          <button
            type="button"
            onClick={shuffle}
            disabled={upcoming.length < 2}
            className="flex size-10 items-center justify-center rounded-full bg-white/[0.06] text-muted-foreground hover:text-foreground disabled:opacity-40"
            aria-label="Shuffle up next"
          >
            <Shuffle className="size-4.5" />
          </button>
        )}
      </header>

      {empty ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-4 px-2 py-10 text-center">
          <span className="flex size-20 items-center justify-center rounded-full border border-white/[0.07] bg-card text-violet-400">
            <ListMusic className="size-8" aria-hidden />
          </span>
          <div>
            <p className="text-lg font-bold">The queue is empty</p>
            <p className="mt-1 text-sm text-muted-foreground">
              {canQueue ? 'Paste a YouTube link to get the music started for everyone.' : 'The host hasn’t added any tracks yet.'}
            </p>
          </div>
          {canQueue && (
            <div className="w-full text-left">
              <AddTrack ref={inputRef} roomId={room.id} large />
            </div>
          )}
        </div>
      ) : (
        <>
          {canQueue ? (
            <AddTrack ref={inputRef} roomId={room.id} />
          ) : (
            <p className="rounded-xl bg-white/[0.04] px-3 py-2.5 text-xs text-muted-foreground">The host has turned off adding tracks.</p>
          )}

          <div className="scroll-thin -mx-2 mt-4 min-h-0 flex-1 overflow-y-auto px-2">
            {current && !idle && (
              <>
                <FieldLabel className="mb-2 text-violet-400">Now playing</FieldLabel>
                <div className="flex items-center gap-3 rounded-2xl border border-brand/30 bg-brand/[0.08] p-2.5">
                  <TrackArt seed={current.id} thumbnailUrl={current.thumbnailUrl} className="size-12 shrink-0 rounded-lg" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">{current.title}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      {current.artist ?? 'YouTube'} · added by {current.addedBy === me?.id ? 'you' : current.addedByNickname}
                    </p>
                  </div>
                  <BarChart3 className={cn('size-5 shrink-0 text-violet-400', room.playbackStatus === 'playing' && 'animate-pulse')} aria-hidden />
                </div>
              </>
            )}

            <div className="mt-5 mb-2 flex items-center justify-between">
              <FieldLabel>Up next</FieldLabel>
              {canReorder && upcoming.length > 1 && <span className="text-xs text-subtle">Drag to reorder</span>}
            </div>
            {upcoming.length === 0 ? (
              <p className="rounded-2xl border border-dashed border-white/10 px-4 py-6 text-center text-sm text-muted-foreground">
                Nothing up next. {canQueue ? 'Add a link above.' : ''}
              </p>
            ) : (
              <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
                <SortableContext items={upcoming.map((q) => q.id)} strategy={verticalListSortingStrategy}>
                  <ol className="flex flex-col gap-1">
                    {upcoming.map((item) => (
                      <Row
                        key={item.id}
                        item={item}
                        roomId={room.id}
                        draggable={canReorder && upcoming.length > 1}
                        canPlay={canSkip}
                        canRemove={isHost || item.addedBy === me?.id}
                        mine={item.addedBy === me?.id}
                      />
                    ))}
                  </ol>
                </SortableContext>
              </DndContext>
            )}

            {(history.length > 0 || (idle && current)) && (
              <div className="mt-4">
                <button
                  type="button"
                  onClick={() => setShowHistory((v) => !v)}
                  className="flex w-full items-center gap-2 py-1.5 text-[0.7rem] font-semibold tracking-wider text-muted-foreground uppercase hover:text-foreground"
                  aria-expanded={showHistory}
                >
                  <History className="size-3.5" aria-hidden />
                  Played ({history.length + (idle && current ? 1 : 0)})
                  <ChevronDown className={cn('ml-auto size-3.5 transition-transform', showHistory && 'rotate-180')} aria-hidden />
                </button>
                {showHistory && (
                  <ol className="mt-1 flex flex-col gap-1 opacity-70">
                    {[...(idle && current ? [current] : []), ...[...history].reverse()].map((item) => (
                      <li key={item.id} className="flex items-center gap-3 rounded-2xl px-2 py-1.5">
                        <TrackArt seed={item.id} thumbnailUrl={item.thumbnailUrl} className="size-9 shrink-0 rounded-lg" />
                        <span className="min-w-0 flex-1 truncate text-sm">{item.title}</span>
                        {canSkip && (
                          <button
                            type="button"
                            onClick={() => updatePlayback(room.id, 'play_item', { itemId: item.id }).catch((err) => toast.error(errorMessage(err)))}
                            className="flex size-7 items-center justify-center rounded-full hover:bg-white/10"
                            aria-label={`Play ${item.title} again`}
                          >
                            <Play className="size-3.5 fill-current" />
                          </button>
                        )}
                      </li>
                    ))}
                  </ol>
                )}
              </div>
            )}
          </div>
        </>
      )}

      <p className="mt-3 flex items-start gap-2.5 border-t border-white/[0.07] pt-4 text-xs text-muted-foreground max-lg:hidden">
        <ShieldCheck className="mt-px size-4 shrink-0" aria-hidden />
        {permissionNote(room.allowGuestQueue, room.allowGuestReorder, room.allowGuestSkip)}
      </p>
    </section>
  )
})
