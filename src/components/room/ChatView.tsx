import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { ArrowDown, Crown, Radio, RotateCcw, SendHorizontal, Smile } from 'lucide-react'
import { toast } from 'sonner'
import { useShallow } from 'zustand/react/shallow'
import { TrackArt } from '@/components/common/Art'
import { Avatar } from '@/components/common/Avatar'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { MESSAGE_MAX_LENGTH, sendMessage } from '@/features/chat/api'
import { formatTime } from '@/lib/format'
import { cn } from '@/lib/utils'
import { useRoomStore } from '@/stores/room-store'
import type { ChatMessage } from '@/types/domain'

const GROUP_WINDOW_MS = 4 * 60_000
const EMOJI = ['🔥', '🎶', '😍', '😂', '👏', '🙌', '💜', '🤯', '😎', '🥹', '👀', '🎧', '💃', '🕺', '✨', '🎉', '😴', '🤘']

type Item =
  | { kind: 'system'; message: ChatMessage }
  | { kind: 'group'; key: string; senderId: string; nickname: string; mine: boolean; messages: ChatMessage[] }

function buildItems(messages: ChatMessage[], myUserId: string | null): Item[] {
  const items: Item[] = []
  for (const m of messages) {
    // A queue addition renders as a message from the person who added it.
    const isTrackCard = m.kind === 'system' && m.meta.type === 'queue_add'
    if (m.kind === 'system' && !isTrackCard) {
      items.push({ kind: 'system', message: m })
      continue
    }
    const senderId = (isTrackCard ? m.meta.user_id : m.userId) ?? m.id
    const nickname = (isTrackCard ? m.meta.nickname : m.nickname) ?? 'Someone'
    const last = items[items.length - 1]
    const lastMsg = last?.kind === 'group' ? last.messages[last.messages.length - 1] : null
    if (last?.kind === 'group' && last.senderId === senderId && lastMsg && Date.parse(m.createdAt) - Date.parse(lastMsg.createdAt) < GROUP_WINDOW_MS) {
      last.messages.push(m)
    } else {
      items.push({ kind: 'group', key: m.id, senderId, nickname, mine: senderId === myUserId, messages: [m] })
    }
  }
  return items
}

function SystemPill({ message }: { message: ChatMessage }) {
  const type = message.meta.type
  return (
    <div className="flex justify-center py-1">
      <p className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.06] bg-white/[0.03] px-3 py-1 text-xs text-muted-foreground">
        {type === 'created' ? (
          <Radio className="size-3" aria-hidden />
        ) : type === 'host' ? (
          <Crown className="size-3 text-amber-400" aria-hidden />
        ) : (
          <span className={cn('size-1.5 rounded-full', type === 'joined' ? 'bg-live' : 'bg-zinc-500')} aria-hidden />
        )}
        {message.content}
        {type === 'created' && <span className="text-subtle">· {formatTime(message.createdAt)}</span>}
      </p>
    </div>
  )
}

function Body({ m, mine, onRetry }: { m: ChatMessage; mine: boolean; onRetry: (m: ChatMessage) => void }) {
  if (m.kind === 'system' && m.meta.type === 'queue_add') {
    return (
      <div className={cn('flex w-fit max-w-[85%] items-center gap-3 rounded-2xl p-2.5 pr-5', mine ? 'ml-auto bg-brand/25' : 'bg-raised/70')}>
        <TrackArt seed={m.meta.item_id ?? m.id} thumbnailUrl={m.meta.thumbnail_url} className="size-10 shrink-0 rounded-lg" />
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold">{m.meta.title}</p>
          <p className="text-xs text-muted-foreground">added to the queue</p>
        </div>
      </div>
    )
  }
  return (
    <div className={cn('flex items-end gap-2', mine && 'flex-row-reverse')}>
      <p
        className={cn(
          'w-fit max-w-[85%] rounded-2xl px-3.5 py-2 text-[0.95rem] leading-snug break-words whitespace-pre-wrap',
          mine ? 'ml-auto bg-brand text-white' : 'bg-raised/70',
          m.pending && 'opacity-60',
          m.failed && 'bg-error/20 text-red-200',
        )}
      >
        {m.content}
      </p>
      {m.failed && (
        <button type="button" onClick={() => onRetry(m)} className="mb-1 inline-flex shrink-0 items-center gap-1 text-xs text-red-300 hover:underline">
          <RotateCcw className="size-3" aria-hidden />
          Retry
        </button>
      )}
    </div>
  )
}

function Group({ item, hostUserId, onRetry }: { item: Extract<Item, { kind: 'group' }>; hostUserId: string | null; onRetry: (m: ChatMessage) => void }) {
  const first = item.messages[0]
  if (item.mine) {
    return (
      <div className="flex flex-col gap-1 py-1">
        <p className="text-right text-xs text-subtle">
          {formatTime(first.createdAt)} · You
        </p>
        {item.messages.map((m) => (
          <Body key={m.id} m={m} mine onRetry={onRetry} />
        ))}
      </div>
    )
  }
  return (
    <div className="flex gap-3 py-1">
      <Avatar name={item.nickname} seed={item.senderId} size="sm" className="mt-0.5" />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <p className="flex items-center gap-1.5 text-sm">
          <span className="truncate font-semibold">{item.nickname}</span>
          {item.senderId === hostUserId && <Crown className="size-3.5 shrink-0 text-amber-400" aria-label="Host" />}
          <time dateTime={first.createdAt} className="shrink-0 text-xs text-subtle">
            {formatTime(first.createdAt)}
          </time>
        </p>
        {item.messages.map((m) => (
          <Body key={m.id} m={m} mine={false} onRetry={onRetry} />
        ))}
      </div>
    </div>
  )
}

function Composer() {
  const me = useRoomStore((s) => s.me)
  const room = useRoomStore((s) => s.room)!
  const [text, setText] = useState('')
  const ref = useRef<HTMLTextAreaElement>(null)
  const typingTimer = useRef<number | undefined>(undefined)
  const isHost = me?.role === 'host'
  const blockedReason = !me
    ? 'Joining…'
    : me.chatMuted
      ? 'The host muted you in chat'
      : !room.chatEnabled && !isHost
        ? 'The host turned chat off'
        : null

  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    el.style.height = '0px'
    el.style.height = `${Math.min(el.scrollHeight, 112)}px`
  }, [text])

  useEffect(() => () => window.clearTimeout(typingTimer.current), [])

  const setTyping = (typing: boolean) => useRoomStore.getState().updatePresence({ typing })

  const submit = () => {
    const value = text.trim()
    if (!value || !me || blockedReason) return
    if (value.length > MESSAGE_MAX_LENGTH) {
      toast.error(`Messages can be up to ${MESSAGE_MAX_LENGTH} characters.`)
      return
    }
    setText('')
    window.clearTimeout(typingTimer.current)
    setTyping(false)
    sendMessage(me, value).catch((err: Error) =>
      toast.error(err.message.includes('Slow mode') ? 'Slow down a little' : 'Message not sent', { description: err.message }),
    )
  }

  const over = text.length > MESSAGE_MAX_LENGTH

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        submit()
      }}
      className="flex flex-col gap-1.5 pt-3"
    >
      <div
        className={cn(
          'flex items-end gap-2 rounded-[1.6rem] border bg-black/30 p-1.5 pl-2 focus-within:ring-3',
          over ? 'border-error/80 focus-within:ring-error/20' : 'border-white/10 focus-within:border-brand/60 focus-within:ring-brand/15',
        )}
      >
        <Popover>
          <PopoverTrigger asChild>
            <button type="button" disabled={Boolean(blockedReason)} className="flex size-9 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:text-foreground disabled:opacity-40" aria-label="Add emoji">
              <Smile className="size-5" />
            </button>
          </PopoverTrigger>
          <PopoverContent side="top" align="start" className="w-64 rounded-2xl border border-white/[0.08] bg-card p-2">
            <div className="grid grid-cols-6 gap-1">
              {EMOJI.map((e) => (
                <button
                  key={e}
                  type="button"
                  onClick={() => {
                    setText((t) => t + e)
                    ref.current?.focus()
                  }}
                  className="flex size-9 items-center justify-center rounded-lg text-xl hover:bg-white/10"
                >
                  {e}
                </button>
              ))}
            </div>
          </PopoverContent>
        </Popover>
        <textarea
          ref={ref}
          value={text}
          onChange={(e) => {
            setText(e.target.value)
            setTyping(e.target.value.length > 0)
            window.clearTimeout(typingTimer.current)
            typingTimer.current = window.setTimeout(() => setTyping(false), 3000)
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault()
              submit()
            }
          }}
          rows={1}
          disabled={Boolean(blockedReason)}
          placeholder={blockedReason ?? 'Message the room…'}
          aria-label="Chat message"
          className="max-h-28 min-h-9 flex-1 resize-none bg-transparent py-2 text-[0.95rem] outline-none placeholder:text-subtle disabled:cursor-not-allowed"
        />
        <span className={cn('shrink-0 pb-2.5 text-xs tabular-nums', over ? 'text-red-300' : 'text-subtle')}>
          {text.length}/{MESSAGE_MAX_LENGTH}
        </span>
        <button
          type="submit"
          disabled={!text.trim() || over || Boolean(blockedReason)}
          className="flex size-10 shrink-0 items-center justify-center rounded-full bg-brand text-white disabled:opacity-40"
          aria-label="Send message"
        >
          <SendHorizontal className="size-4.5" />
        </button>
      </div>
      {over && <p className="px-3 text-xs text-red-300">Messages can be up to {MESSAGE_MAX_LENGTH} characters.</p>}
      {room.slowModeSeconds > 0 && !isHost && !over && <p className="px-3 text-xs text-subtle">Slow mode: 1 message every {room.slowModeSeconds} seconds</p>}
    </form>
  )
}

export function ChatView({ active = true }: { active?: boolean }) {
  const messages = useRoomStore((s) => s.messages)
  const userId = useRoomStore((s) => s.userId)
  const me = useRoomStore((s) => s.me)
  const hostUserId = useRoomStore((s) => s.participants.find((p) => p.role === 'host')?.userId ?? null)
  const typing = useRoomStore(
    useShallow((s) => s.participants.filter((p) => p.userId !== s.userId && s.presence[p.userId]?.typing).map((p) => p.nickname)),
  )
  const scrollRef = useRef<HTMLDivElement>(null)
  const [atBottom, setAtBottom] = useState(true)
  const [unseen, setUnseen] = useState(0)
  const lastCount = useRef(messages.length)

  const items = useMemo(() => buildItems(messages, userId), [messages, userId])

  useLayoutEffect(() => {
    const el = scrollRef.current
    if (!el) return
    const added = messages.length - lastCount.current
    lastCount.current = messages.length
    const last = messages[messages.length - 1]
    if (atBottom || (last && last.userId === userId)) {
      el.scrollTop = el.scrollHeight
      setUnseen(0)
    } else if (added > 0) setUnseen((n) => n + added)
  }, [messages, atBottom, userId])

  useEffect(() => {
    if (active && scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight
  }, [active])

  const onRetry = (m: ChatMessage) => {
    if (!me) return
    useRoomStore.getState().removeMessage(m.id)
    sendMessage(me, m.content).catch((err: Error) => toast.error(err.message))
  }

  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      <div
        ref={scrollRef}
        onScroll={(e) => {
          const el = e.currentTarget
          const bottom = el.scrollHeight - el.scrollTop - el.clientHeight < 48
          setAtBottom(bottom)
          if (bottom) setUnseen(0)
        }}
        className="scroll-thin -mx-1 flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto px-1 pt-2"
        role="log"
        aria-live="polite"
        aria-relevant="additions"
        aria-label="Chat messages"
      >
        {items.length === 0 ? (
          <p className="m-auto text-sm text-muted-foreground">No messages yet. Say hi!</p>
        ) : (
          items.map((item) =>
            item.kind === 'system' ? (
              <SystemPill key={item.message.id} message={item.message} />
            ) : (
              <Group key={item.key} item={item} hostUserId={hostUserId} onRetry={onRetry} />
            ),
          )
        )}
      </div>
      {unseen > 0 && !atBottom && (
        <button
          type="button"
          onClick={() => scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' })}
          className="absolute bottom-24 left-1/2 inline-flex -translate-x-1/2 items-center gap-1.5 rounded-full bg-brand px-3 py-1.5 text-xs font-semibold shadow-lg"
        >
          <ArrowDown className="size-3.5" aria-hidden />
          {unseen} new
        </button>
      )}
      <p className={cn('flex h-6 items-center gap-2 pt-2 text-xs text-subtle', typing.length === 0 && 'invisible')} aria-live="polite">
        <span className="tracking-[0.2em]" aria-hidden>
          •••
        </span>
        {typing.length === 1 ? `${typing[0]} is typing…` : typing.length > 1 ? `${typing.length} people are typing…` : ''}
      </p>
      <Composer />
    </div>
  )
}
