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
import { ChevronDown, GripVertical, History, ListMusic, Play, ShieldCheck, Shuffle, X } from 'lucide-react'
import { toast } from 'sonner'
import { TrackArt } from '@/components/common/Art'
import { Equalizer } from '@/components/common/Equalizer'
import { FieldLabel } from '@/components/common/Pills'
import { updatePlayback } from '@/features/playback/api'
import { removeTrack, reorderQueue, splitQueue } from '@/features/queue/api'
import { useAddTracks } from '@/features/queue/useAddTracks'
import { fetchQueue } from '@/features/rooms/api'
import { formatDuration } from '@/lib/format'
import { errorMessage } from '@/lib/supabase/rpc'
import { cn } from '@/lib/utils'
import { selectCanQueue, selectCanReorder, selectCanSkip, selectIsHost, useRoomStore } from '@/stores/room-store'
import type { QueueItem } from '@/types/domain'
import { AddTracksBox, SearchResults } from './AddTracks'

export interface QueueCardHandle {
  focusAdd: () => void
}

const ROW = 'grid grid-cols-[1.5rem_2.75rem_minmax(0,1fr)_auto] items-center gap-3 rounded-2xl px-2.5 py-2 transition-colors'

function Row({
  item,
  index,
  draggable,
  canPlay,
  canRemove,
  mine,
  roomId,
}: {
  item: QueueItem
  index: number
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
      className={cn(ROW, 'group hover:bg-white/[0.06]', isDragging && 'relative z-10 bg-raised shadow-2xl')}
    >
      {draggable ? (
        <button
          type="button"
          className="flex h-9 cursor-grab touch-none items-center justify-center text-sm text-muted-foreground tabular-nums hover:text-foreground focus-visible:outline-none active:cursor-grabbing"
          aria-label={`Reorder ${item.title}`}
          {...attributes}
          {...listeners}
        >
          <span className="group-hover:hidden">{index}</span>
          <GripVertical className="hidden size-4 group-hover:block" />
        </button>
      ) : (
        <span className="text-center text-sm text-muted-foreground tabular-nums">{index}</span>
      )}
      <TrackArt seed={item.id} thumbnailUrl={item.thumbnailUrl} className="size-11 rounded-lg" />
      <button
        type="button"
        disabled={!canPlay}
        onClick={() => updatePlayback(roomId, 'play_item', { itemId: item.id }).catch((err) => toast.error(errorMessage(err)))}
        className="min-w-0 text-left disabled:cursor-default"
        title={canPlay ? 'Play now' : undefined}
      >
        <span className="block truncate text-[0.95rem] font-medium">{item.title}</span>
        <span className="block truncate text-xs text-muted-foreground">
          {item.artist ?? 'YouTube'} · added by {mine ? 'you' : item.addedByNickname}
        </span>
      </button>
      <span className="flex items-center gap-2">
        {item.durationSeconds ? <span className="text-sm text-muted-foreground tabular-nums">{formatDuration(item.durationSeconds)}</span> : null}
        {canRemove ? (
          <button
            type="button"
            onClick={() => removeTrack(roomId, item.id).catch((err) => toast.error(errorMessage(err)))}
            className="flex size-8 items-center justify-center rounded-full text-subtle hover:bg-white/10 hover:text-foreground"
            aria-label={`Remove ${item.title}`}
          >
            <X className="size-4" />
          </button>
        ) : (
          <span className="w-8" />
        )}
      </span>
    </li>
  )
}

function permissionNote(queue: boolean, reorder: boolean, skip: boolean) {
  const add = queue ? 'Everyone can add tracks.' : 'Only the host can add tracks.'
  if (reorder && skip) return `${add} Listeners can also reorder and skip.`
  if (reorder) return `${add} Listeners can reorder; only the host can skip.`
  if (skip) return `${add} Listeners can skip; only the host can reorder.`
  return `${add} Only the host can reorder or skip.`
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
  const add = useAddTracks(room.id)
  const [showHistory, setShowHistory] = useState(false)

  useImperativeHandle(ref, () => ({ focusAdd: () => inputRef.current?.focus() }), [])

  const { history, current, upcoming } = useMemo(() => splitQueue(queue, room.currentItemId), [queue, room.currentItemId])
  const idle = room.playbackStatus === 'idle'
  const total = upcoming.length + (current && !idle ? 1 : 0)
  const remaining = useMemo(() => [...upcoming, ...(current && !idle ? [current] : [])], [upcoming, current, idle])
  const minutesLeft = remaining.every((q) => q.durationSeconds) ? Math.round(remaining.reduce((s, q) => s + (q.durationSeconds ?? 0), 0) / 60) : null

  const queuedIds = useMemo(() => new Set(remaining.map((q) => q.videoId)), [remaining])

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
          <h2 className="text-xl font-bold tracking-tight">Queue</h2>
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
            className="flex size-10 items-center justify-center rounded-full bg-white/[0.08] text-muted-foreground hover:text-foreground disabled:opacity-40"
            aria-label="Shuffle up next"
          >
            <Shuffle className="size-4.5" />
          </button>
        )}
      </header>

      {/* One box for every state, so results stay open when the first track arrives. */}
      {canQueue ? (
        <AddTracksBox ref={inputRef} state={add} />
      ) : (
        !empty && <p className="rounded-full bg-white/[0.06] px-4 py-2.5 text-xs text-muted-foreground">The host has turned off adding tracks.</p>
      )}

      {canQueue && add.search ? (
        <SearchResults key={add.search.query} search={add.search} roomId={room.id} canPlayNow={canSkip} queuedIds={queuedIds} onDone={add.clear} />
      ) : empty ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-4 px-2 py-10 text-center">
          <span className="flex size-20 items-center justify-center rounded-full bg-white/[0.08]">
            <ListMusic className="size-8" aria-hidden />
          </span>
          <div>
            <p className="text-lg font-bold">The queue is empty</p>
            <p className="mt-1 text-sm text-muted-foreground">
              {canQueue ? 'Search for a song to get the music started for everyone.' : 'The host hasn’t added any tracks yet.'}
            </p>
          </div>
        </div>
      ) : (
        <div className="scroll-thin -mx-2 mt-4 min-h-0 flex-1 overflow-y-auto px-2">
          {current && !idle && (
            <div className={cn(ROW, 'bg-white/[0.1] shadow-[inset_0_1px_0_rgb(255_255_255/0.06)]')} aria-label="Now playing">
              <span className="flex justify-center text-brand">
                <Equalizer playing={room.playbackStatus === 'playing'} className="h-3.5" />
              </span>
              <TrackArt seed={current.id} thumbnailUrl={current.thumbnailUrl} className="size-11 rounded-lg" />
              <div className="min-w-0">
                <p className="truncate text-[0.95rem] font-semibold">{current.title}</p>
                <p className="truncate text-xs text-muted-foreground">
                  Now playing · added by {current.addedBy === me?.id ? 'you' : current.addedByNickname}
                </p>
              </div>
              <span className="pr-10 text-sm text-muted-foreground tabular-nums">
                {current.durationSeconds ? formatDuration(current.durationSeconds) : ''}
              </span>
            </div>
          )}

          <div className="mt-5 mb-1.5 flex items-center justify-between px-2.5">
            <FieldLabel>Up next</FieldLabel>
            {canReorder && upcoming.length > 1 && <span className="text-xs text-subtle">Drag to reorder</span>}
          </div>
          {upcoming.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-white/12 px-4 py-6 text-center text-sm text-muted-foreground">
              Nothing up next. {canQueue ? 'Find something above.' : ''}
            </p>
          ) : (
            <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
              <SortableContext items={upcoming.map((q) => q.id)} strategy={verticalListSortingStrategy}>
                <ol className="flex flex-col gap-0.5">
                  {upcoming.map((item, i) => (
                    <Row
                      key={item.id}
                      index={i + 1}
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
                className="flex w-full items-center gap-2 px-2.5 py-1.5 text-[0.7rem] font-semibold tracking-wider text-muted-foreground uppercase hover:text-foreground"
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
      )}

      <p className="mt-3 flex items-start gap-2.5 px-2.5 pt-3 text-xs text-subtle max-lg:hidden">
        <ShieldCheck className="mt-px size-4 shrink-0" aria-hidden />
        {permissionNote(room.allowGuestQueue, room.allowGuestReorder, room.allowGuestSkip)}
      </p>
    </section>
  )
})
