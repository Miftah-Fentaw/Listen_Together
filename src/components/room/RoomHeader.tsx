import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { ChevronDown, Globe, Link2, Loader2, Lock, LogOut, MoreHorizontal, Settings, Share2 } from 'lucide-react'
import { toast } from 'sonner'
import { SyncPill, type SyncState } from '@/components/common/Pills'
import { LogoMark } from '@/components/layout/Logo'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { leaveRoom } from '@/features/participants/api'
import { getInvite, roomCode } from '@/features/rooms/invite-storage'
import { errorMessage } from '@/lib/supabase/rpc'
import { usePlayerRuntime } from '@/stores/player-runtime'
import { selectIsHost, selectOnlineCount, useRoomStore } from '@/stores/room-store'
import { SettingsSheet } from './SettingsSheet'
import { ShareDialog } from './ShareDialog'

function useSyncState(): SyncState {
  const connection = useRoomStore((s) => s.connection)
  const status = usePlayerRuntime((s) => s.status)
  if (connection === 'offline') return 'offline'
  if (connection === 'reconnecting') return 'reconnecting'
  if (status === 'buffering' || status === 'loading' || status === 'blocked') return 'syncing'
  return 'synced'
}

function useLeave() {
  const navigate = useNavigate()
  const roomId = useRoomStore((s) => s.room!.id)
  const [leaving, setLeaving] = useState(false)
  const leave = async () => {
    setLeaving(true)
    useRoomStore.getState().setExitReason('left')
    try {
      await leaveRoom(roomId)
    } catch (err) {
      toast.error(errorMessage(err, 'Could not leave the room.'))
    }
    navigate('/explore', { replace: true })
  }
  return { leaving, leave }
}

function LeaveDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const isHost = useRoomStore(selectIsHost)
  const isPrivate = useRoomStore((s) => s.room?.visibility === 'private')
  const { leaving, leave } = useLeave()
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent className="rounded-3xl border border-white/[0.08] bg-card">
        <AlertDialogHeader>
          <AlertDialogTitle>Leave this room?</AlertDialogTitle>
          <AlertDialogDescription>
            {isHost
              ? 'You’re the host. Hosting passes to the longest-connected listener and the room stays open.'
              : isPrivate
                ? 'You’ll need the invite code to come back.'
                : 'You can rejoin from Explore while the room is active.'}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel className="rounded-full" disabled={leaving}>
            Stay
          </AlertDialogCancel>
          <AlertDialogAction
            className="rounded-full bg-error text-white hover:bg-error/90"
            disabled={leaving}
            onClick={(e) => {
              e.preventDefault()
              void leave()
            }}
          >
            {leaving && <Loader2 className="animate-spin" />}
            Leave room
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

export function RoomHeader({ welcome }: { welcome: boolean }) {
  const room = useRoomStore((s) => s.room)!
  const isHost = useRoomStore(selectIsHost)
  const online = useRoomStore(selectOnlineCount)
  const hostName = useRoomStore((s) => s.participants.find((p) => p.role === 'host')?.nickname)
  const sync = useSyncState()
  const [shareOpen, setShareOpen] = useState(welcome)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [leaveOpen, setLeaveOpen] = useState(false)
  const code = room.visibility === 'private' ? getInvite(room.slug) : roomCode(room.slug)
  const VisIcon = room.visibility === 'private' ? Lock : Globe

  return (
    <header className="flex h-20 shrink-0 items-center gap-4 border-b border-white/[0.07] px-6">
      <Link to="/explore" aria-label="Back to Explore (keeps listening)" className="rounded-lg outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
        <LogoMark className="size-9" />
      </Link>
      <span className="h-9 w-px bg-white/10" aria-hidden />
      <div className="min-w-0 flex-1">
        <h1 className="truncate text-xl font-bold tracking-tight">{room.name}</h1>
        <p className="mt-0.5 flex items-center gap-2 text-sm text-muted-foreground">
          <VisIcon className="size-3.5" aria-hidden />
          {room.visibility === 'private' ? 'Private room' : 'Public room'}
          <span aria-hidden>·</span>
          <span className="size-1.5 rounded-full bg-live" aria-hidden />
          {online} listening
          {hostName && (
            <>
              <span aria-hidden>·</span>
              <span className="truncate">Hosted by {hostName}</span>
            </>
          )}
        </p>
      </div>

      <SyncPill state={sync} className="w-[7.5rem] justify-center" />
      <button
        type="button"
        onClick={() => setShareOpen(true)}
        className="flex h-10 items-center rounded-full border border-white/10 bg-card text-sm transition-colors hover:border-white/20"
      >
        {code && (
          <span className="flex items-center gap-2 border-r border-white/10 pr-4 pl-4">
            <span className="text-xs text-subtle">Code</span>
            <span className="font-semibold tracking-wide">{code}</span>
          </span>
        )}
        <span className="flex items-center gap-1.5 px-4 font-semibold text-violet-400">
          <Link2 className="size-4" aria-hidden />
          Share
        </span>
      </button>
      {isHost && (
        <button
          type="button"
          onClick={() => setSettingsOpen(true)}
          className="flex size-10 items-center justify-center rounded-full border border-white/10 bg-card text-muted-foreground transition-colors hover:text-foreground"
          aria-label="Room settings"
        >
          <Settings className="size-4.5" />
        </button>
      )}
      <button
        type="button"
        onClick={() => setLeaveOpen(true)}
        className="flex h-10 items-center gap-2 rounded-full border border-error/40 bg-error/[0.06] px-4 text-sm font-semibold text-red-300 transition-colors hover:bg-error/12"
      >
        <LogOut className="size-4" aria-hidden />
        Leave
      </button>

      <ShareDialog open={shareOpen} onOpenChange={setShareOpen} welcome={welcome} />
      {isHost && <SettingsSheet open={settingsOpen} onOpenChange={setSettingsOpen} />}
      <LeaveDialog open={leaveOpen} onOpenChange={setLeaveOpen} />
    </header>
  )
}

export function MobileRoomHeader({ welcome }: { welcome: boolean }) {
  const navigate = useNavigate()
  const room = useRoomStore((s) => s.room)!
  const isHost = useRoomStore(selectIsHost)
  const online = useRoomStore(selectOnlineCount)
  const [shareOpen, setShareOpen] = useState(welcome)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [leaveOpen, setLeaveOpen] = useState(false)

  return (
    <header className="grid h-16 shrink-0 grid-cols-[5.5rem_1fr_5.5rem] items-center px-2">
      <button
        type="button"
        onClick={() => navigate('/explore')}
        className="flex size-11 items-center justify-center rounded-full text-foreground"
        aria-label="Minimise room (keeps playing)"
      >
        <ChevronDown className="size-6" />
      </button>
      <div className="min-w-0 text-center">
        <h1 className="truncate font-bold">{room.name}</h1>
        <p className="flex items-center justify-center gap-1.5 text-xs text-muted-foreground">
          <span className="size-1.5 rounded-full bg-live" aria-hidden />
          {online} listening
        </p>
      </div>
      <div className="flex justify-end">
        <button type="button" onClick={() => setShareOpen(true)} className="flex size-11 items-center justify-center rounded-full" aria-label="Share room">
          <Share2 className="size-5" />
        </button>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button type="button" className="flex size-11 items-center justify-center rounded-full" aria-label="More room options">
              <MoreHorizontal className="size-5" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-52 rounded-2xl border border-white/[0.08] bg-card p-1.5">
            {isHost && (
              <DropdownMenuItem className="h-10 rounded-xl" onSelect={() => setSettingsOpen(true)}>
                <Settings />
                Room settings
              </DropdownMenuItem>
            )}
            <DropdownMenuItem variant="destructive" className="h-10 rounded-xl" onSelect={() => setLeaveOpen(true)}>
              <LogOut />
              Leave room
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      <ShareDialog open={shareOpen} onOpenChange={setShareOpen} welcome={welcome} />
      {isHost && <SettingsSheet open={settingsOpen} onOpenChange={setSettingsOpen} />}
      <LeaveDialog open={leaveOpen} onOpenChange={setLeaveOpen} />
    </header>
  )
}
