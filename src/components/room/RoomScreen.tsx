import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { MessageCircle, Users } from 'lucide-react'
import { Segmented } from '@/components/common/Controls'
import { PAGE } from '@/components/layout/page'
import { useMediaQuery } from '@/hooks/useMediaQuery'
import { cn } from '@/lib/utils'
import { selectOnlineCount, useRoomStore } from '@/stores/room-store'
import { useShellStore } from '@/stores/shell-store'
import { ChatView } from './ChatView'
import { ConnectionBanner } from './ConnectionBanner'
import { KeyboardHints, ListeningNow } from './ListeningNow'
import { PeopleView } from './PeopleView'
import { PlayerCard } from './PlayerCard'
import { QueueCard, type QueueCardHandle } from './QueueCard'
import { MobileRoomHeader, RoomHeader } from './RoomHeader'
import { RoomHero } from './RoomHero'

type Tab = 'queue' | 'chat' | 'people'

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

function Badge({ n }: { n: number }) {
  if (n <= 0) return null
  return <span className="rounded-full bg-brand px-1.5 text-[0.65rem] leading-4 font-bold text-brand-foreground">{n > 99 ? '99+' : n}</span>
}

/**
 * Two layouts, one at a time (only one <PlayerSlot> may exist):
 *   ≥1024px  hero + queue + listeners in the main panel; chat and people in
 *            the window's right-hand column
 *   <1024px  phone: player on top, Queue / Chat / People tabs below
 */
export function RoomScreen({ welcome }: { welcome: boolean }) {
  const desktop = useMediaQuery('(min-width: 1024px)')
  const rightPanel = useShellStore((s) => s.rightPanel)
  const queueRef = useRef<QueueCardHandle>(null)
  const online = useRoomStore(selectOnlineCount)
  const [tab, setTabState] = useState<Tab>(desktop ? 'chat' : 'queue')
  const { unread, markLeaving } = useUnread(tab)

  const setTab = (next: Tab) => {
    markLeaving(tab, next)
    setTabState(next)
  }
  const focusAdd = () => {
    if (!desktop) setTab('queue')
    window.requestAnimationFrame(() => {
      queueRef.current?.focusAdd()
    })
  }

  if (desktop) {
    const sideTab = tab === 'people' ? 'people' : 'chat'
    return (
      <>
        <div className={`${PAGE} pt-2 pb-6 lg:pt-4`}>
          <RoomHeader welcome={welcome} />
          <ConnectionBanner />
          <div className="mt-3">
            <RoomHero onAddTrack={focusAdd} />
          </div>
          <div className="mt-8 grid gap-8">
            <QueueCard ref={queueRef} />
            <ListeningNow onSeeAll={() => setTab('people')} />
          </div>
          <KeyboardHints />
        </div>
        {rightPanel &&
          createPortal(
            <div data-room-panel className="flex min-h-0 flex-1 flex-col p-4">
              <Segmented
                label="Room panels"
                value={sideTab}
                onChange={setTab}
                size="sm"
                options={[
                  {
                    value: 'chat',
                    label: (
                      <>
                        <MessageCircle className="size-4" aria-hidden />
                        Chat
                        <Badge n={unread} />
                      </>
                    ),
                  },
                  {
                    value: 'people',
                    label: (
                      <>
                        <Users className="size-4" aria-hidden />
                        People
                        <span className="text-subtle tabular-nums">{online}</span>
                      </>
                    ),
                  },
                ]}
              />
              <div className="mt-2 flex min-h-0 flex-1 flex-col px-1">
                {sideTab === 'chat' ? <ChatView /> : <PeopleView />}
              </div>
            </div>,
            rightPanel,
          )}
      </>
    )
  }

  return (
    <div className="flex h-full flex-col overflow-hidden">
      <MobileRoomHeader welcome={welcome} />
      <ConnectionBanner />
      {/* Player and queue scroll together, so the add box is always reachable.
          Chat and people fill what's left and scroll on their own. */}
      <div data-player-clip className="scroll-thin flex min-h-0 flex-1 flex-col overflow-y-auto">
        <div className="shrink-0 px-4 pt-3">
          <PlayerCard compact={tab !== 'queue'} mobile onAddTrack={focusAdd} />
        </div>
        <div className="shrink-0 px-4 pt-4">
          <Segmented
            label="Room panels"
            value={tab}
            onChange={setTab}
            size="sm"
            options={[
              { value: 'queue', label: 'Queue' },
              {
                value: 'chat',
                label: (
                  <>
                    Chat
                    <Badge n={unread} />
                  </>
                ),
              },
              { value: 'people', label: 'People' },
            ]}
          />
        </div>
        <div className={cn('flex flex-col px-4 pt-3 pb-1', tab === 'queue' ? 'shrink-0 grow' : 'min-h-44 flex-1')}>
          {tab === 'queue' && <QueueCard ref={queueRef} className="shrink-0 grow" />}
          {tab === 'chat' && <ChatView active />}
          {tab === 'people' && <PeopleView />}
        </div>
      </div>
    </div>
  )
}
