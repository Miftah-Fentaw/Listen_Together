import { useEffect, useRef, useState } from 'react'
import { MessageCircle, Users } from 'lucide-react'
import { Segmented } from '@/components/common/Controls'
import { useMediaQuery } from '@/hooks/useMediaQuery'
import { selectOnlineCount, useRoomStore } from '@/stores/room-store'
import { ChatView } from './ChatView'
import { ConnectionBanner } from './ConnectionBanner'
import { KeyboardHints, ListeningNow } from './ListeningNow'
import { PeopleView } from './PeopleView'
import { PlayerCard } from './PlayerCard'
import { QueueCard, type QueueCardHandle } from './QueueCard'
import { MobileRoomHeader, RoomHeader } from './RoomHeader'

type Tab = 'queue' | 'chat' | 'people'

const CARD = 'rounded-[1.75rem] border border-white/[0.07] bg-surface'

function useUnread(tab: Tab) {
  const count = useRoomStore((s) => s.messages.length)
  const [seen, setSeen] = useState(count)
  // History loaded on entry isn't "unread": start counting after the first load.
  const primed = useRef(count > 0)
  useEffect(() => {
    if (!primed.current && count > 0) {
      primed.current = true
      setSeen(count)
    }
  }, [count])
  const unread = tab === 'chat' ? 0 : Math.max(0, count - seen)
  const markLeaving = (from: Tab, to: Tab) => {
    if (from === 'chat' && to !== 'chat') setSeen(count)
  }
  return { unread, markLeaving }
}

function TabLabel({ icon: Icon, label, badge }: { icon: typeof Users; label: string; badge?: number | string }) {
  return (
    <>
      <Icon className="size-4" aria-hidden />
      {label}
      {badge ? <span className="text-subtle">· {badge}</span> : null}
    </>
  )
}

/**
 * Three layouts, one at a time (only one <PlayerSlot> may exist):
 *   ≥1280px  queue | player | chat/people
 *   ≥1024px  player | queue/chat/people
 *   <1024px  mobile: player on top, tabs below
 */
export function RoomScreen({ welcome }: { welcome: boolean }) {
  const wide = useMediaQuery('(min-width: 1280px)')
  const medium = useMediaQuery('(min-width: 1024px)')
  const queueRef = useRef<QueueCardHandle>(null)
  const online = useRoomStore(selectOnlineCount)
  const [tab, setTabState] = useState<Tab>(wide ? 'chat' : 'queue')
  const { unread, markLeaving } = useUnread(tab)

  const setTab = (next: Tab) => {
    markLeaving(tab, next)
    setTabState(next)
  }
  const focusAdd = () => {
    if (!wide) setTab('queue')
    window.requestAnimationFrame(() => queueRef.current?.focusAdd())
  }

  const chatLabel = <TabLabel icon={MessageCircle} label="Chat" badge={unread > 0 ? (unread > 99 ? '99+' : unread) : undefined} />
  const peopleLabel = <TabLabel icon={Users} label="People" badge={online || undefined} />

  if (wide || medium) {
    const sideTabs = wide
      ? [
          { value: 'chat' as Tab, label: chatLabel },
          { value: 'people' as Tab, label: peopleLabel },
        ]
      : [
          // Three tabs in a narrower panel: text only.
          { value: 'queue' as Tab, label: 'Queue' },
          { value: 'chat' as Tab, label: <>Chat{unread > 0 && <span className="text-subtle">· {unread > 99 ? '99+' : unread}</span>}</> },
          { value: 'people' as Tab, label: <>People<span className="text-subtle">· {online}</span></> },
        ]
    const sideTab = sideTabs.some((t) => t.value === tab) ? tab : sideTabs[0].value

    return (
      <div className="flex h-dvh flex-col overflow-hidden bg-background">
        <RoomHeader welcome={welcome} />
        <ConnectionBanner />
        <div
          className={
            wide
              ? 'grid min-h-0 flex-1 grid-cols-[minmax(19rem,22rem)_minmax(0,1fr)_minmax(20rem,23rem)] gap-4 p-6'
              : 'grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)_minmax(21rem,24rem)] gap-4 p-5'
          }
        >
          {wide && <QueueCard ref={queueRef} className={`${CARD} p-5`} />}

          <main className={`${CARD} scroll-thin min-h-0 overflow-y-auto p-5`} data-player-clip>
            <div className="mx-auto max-w-3xl">
              <PlayerCard onAddTrack={focusAdd} />
              <div className="mt-6">
                <ListeningNow onSeeAll={() => setTab('people')} />
              </div>
              <KeyboardHints />
            </div>
          </main>

          <aside className={`${CARD} flex min-h-0 flex-col p-4`}>
            <Segmented label="Room panels" value={sideTab} onChange={setTab} options={sideTabs} />
            <div className="mt-2 flex min-h-0 flex-1 flex-col px-1 pb-1">
              {sideTab === 'queue' && <QueueCard ref={queueRef} className="mt-3 flex-1" />}
              {sideTab === 'chat' && <ChatView />}
              {sideTab === 'people' && <PeopleView />}
            </div>
          </aside>
        </div>
      </div>
    )
  }

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-background">
      <MobileRoomHeader welcome={welcome} />
      <ConnectionBanner />
      <div className="px-4 pt-1">
        <PlayerCard compact={tab !== 'queue'} mobile onAddTrack={focusAdd} />
      </div>
      <div className="px-4 pt-4">
        <Segmented
          label="Room panels"
          value={tab}
          onChange={setTab}
          size="sm"
          options={[
            { value: 'queue', label: 'Queue' },
            { value: 'chat', label: <>Chat{unread > 0 && <span className="rounded-full bg-brand px-1.5 text-[0.65rem] text-white">{unread > 99 ? '99+' : unread}</span>}</> },
            { value: 'people', label: 'People' },
          ]}
        />
      </div>
      <div className="flex min-h-0 flex-1 flex-col px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        {tab === 'queue' && <QueueCard ref={queueRef} className="flex-1" />}
        {tab === 'chat' && <ChatView active />}
        {tab === 'people' && <PeopleView />}
      </div>
    </div>
  )
}
