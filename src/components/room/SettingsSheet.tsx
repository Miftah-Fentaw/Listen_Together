import { useState } from 'react'
import { useNavigate } from 'react-router'
import { Copy, Globe, Loader2, Lock, Power } from 'lucide-react'
import { toast } from 'sonner'
import { Avatar } from '@/components/common/Avatar'
import { Segmented, Stepper } from '@/components/common/Controls'
import { FieldLabel } from '@/components/common/Pills'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Switch } from '@/components/ui/switch'
import { transferHost } from '@/features/participants/api'
import { closeRoom, rotateInvite, updateRoomSettings } from '@/features/rooms/api'
import { getInvite, roomCode, saveInvite } from '@/features/rooms/invite-storage'
import { useCopy } from '@/hooks/useCopy'
import { CAPACITY_NO_LIMIT, capacityLabel } from '@/lib/constants'
import { errorMessage } from '@/lib/supabase/rpc'
import { selectOnlineCount, useRoomStore } from '@/stores/room-store'
import type { Room, RoomVisibility } from '@/types/domain'

function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-4 border-b border-white/[0.06] py-3.5 last:border-0">
      <span className="text-[0.95rem]">{label}</span>
      <Switch checked={checked} onCheckedChange={onChange} />
    </label>
  )
}

function SettingsForm({ room, onDone }: { room: Room; onDone: () => void }) {
  const navigate = useNavigate()
  const participants = useRoomStore((s) => s.participants)
  const me = useRoomStore((s) => s.me)
  const here = useRoomStore(selectOnlineCount)
  const { copy } = useCopy()

  const [visibility, setVisibility] = useState<RoomVisibility>(room.visibility)
  const [capacity, setCapacity] = useState(room.maxParticipants)
  const [guestQueue, setGuestQueue] = useState(room.allowGuestQueue)
  const [guestReorder, setGuestReorder] = useState(room.allowGuestReorder)
  const [guestSkip, setGuestSkip] = useState(room.allowGuestSkip)
  const [chatEnabled, setChatEnabled] = useState(room.chatEnabled)
  const [slowMode, setSlowMode] = useState(room.slowModeSeconds > 0)
  const others = participants.filter((p) => p.id !== me?.id)
  const [nextHost, setNextHost] = useState(others[0]?.id ?? '')
  const [invite, setInvite] = useState(() => getInvite(room.slug))
  const [saving, setSaving] = useState(false)
  const [busy, setBusy] = useState<string | null>(null)

  const save = async () => {
    setSaving(true)
    try {
      const { room: updated, inviteCode } = await updateRoomSettings(room.id, {
        visibility,
        maxParticipants: capacity,
        allowGuestQueue: guestQueue,
        allowGuestReorder: guestReorder,
        allowGuestSkip: guestSkip,
        chatEnabled,
        slowModeSeconds: slowMode ? 3 : 0,
      })
      useRoomStore.getState().setRoom(updated)
      if (inviteCode) {
        saveInvite(updated.slug, inviteCode)
        toast.success('Room is now private', { description: `New invite code ${inviteCode}. Share it from “Share”.` })
      } else toast.success('Room settings saved')
      onDone()
    } catch (err) {
      toast.error(errorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  const resetCode = async () => {
    setBusy('reset')
    try {
      const code = await rotateInvite(room.id)
      saveInvite(room.slug, code)
      setInvite(code)
      toast.success('Invite code reset', { description: 'The old code no longer works.' })
    } catch (err) {
      toast.error(errorMessage(err))
    } finally {
      setBusy(null)
    }
  }

  const transfer = async () => {
    const target = others.find((p) => p.id === nextHost)
    if (!target) return
    setBusy('transfer')
    try {
      await transferHost(room.id, target.id)
      toast.success(`${target.nickname} is now the host`, { description: 'You handed over playback controls.' })
      onDone()
    } catch (err) {
      toast.error(errorMessage(err))
    } finally {
      setBusy(null)
    }
  }

  const end = async () => {
    setBusy('end')
    try {
      useRoomStore.getState().setExitReason('left')
      await closeRoom(room.id)
      toast.success('Room ended for everyone')
      navigate('/', { replace: true })
    } catch (err) {
      toast.error(errorMessage(err))
      setBusy(null)
    }
  }

  const shownCode = room.visibility === 'private' ? invite : roomCode(room.slug)

  return (
    <>
      <div className="scroll-thin flex min-h-0 flex-1 flex-col gap-7 overflow-y-auto px-6 pb-6">
        <section className="flex flex-col gap-2.5">
          <FieldLabel>Visibility</FieldLabel>
          <Segmented
            label="Visibility"
            value={visibility}
            onChange={setVisibility}
            options={[
              { value: 'public', label: <><Globe className="size-4" />Public</> },
              { value: 'private', label: <><Lock className="size-4" />Private</> },
            ]}
          />
          <p className="text-xs text-subtle">Switching to private hides the room from Explore and creates a new invite code.</p>
        </section>

        <section className="flex flex-col gap-2.5">
          <FieldLabel>Capacity</FieldLabel>
          <div className="flex items-center gap-4">
            <Stepper value={capacity} onChange={setCapacity} min={2} max={CAPACITY_NO_LIMIT} label="Capacity" format={capacityLabel} className="w-36 justify-between" />
            <span className="text-sm text-muted-foreground">listeners max · {here} here now</span>
          </div>
        </section>

        <section className="flex flex-col gap-2.5">
          <FieldLabel>Permissions</FieldLabel>
          <p className="text-[0.95rem]">Who can add tracks to the queue</p>
          <Segmented
            label="Who can add tracks"
            size="sm"
            value={guestQueue ? 'everyone' : 'host'}
            onChange={(v) => setGuestQueue(v === 'everyone')}
            options={[
              { value: 'everyone', label: 'Everyone' },
              { value: 'host', label: 'Host only' },
            ]}
          />
          <div className="mt-1">
            <Toggle label="Listeners can reorder the queue" checked={guestReorder} onChange={setGuestReorder} />
            <Toggle label="Listeners can skip tracks" checked={guestSkip} onChange={setGuestSkip} />
            <Toggle label="Chat enabled" checked={chatEnabled} onChange={setChatEnabled} />
            <Toggle label="Slow mode · 1 message every 3 s" checked={slowMode} onChange={setSlowMode} />
          </div>
        </section>

        <section className="flex flex-col gap-2.5">
          <FieldLabel>Host</FieldLabel>
          <div className="flex gap-3">
            <Select value={nextHost} onValueChange={setNextHost} disabled={others.length === 0}>
              <SelectTrigger className="h-12 flex-1 rounded-2xl" aria-label="New host">
                <SelectValue placeholder="No one else is here yet" />
              </SelectTrigger>
              <SelectContent>
                {others.map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    <Avatar name={p.nickname} seed={p.userId} size="xs" />
                    {p.nickname}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button variant="dark" className="h-12 rounded-2xl px-6" onClick={transfer} disabled={!nextHost || busy === 'transfer'}>
              {busy === 'transfer' ? <Loader2 className="animate-spin" /> : 'Transfer'}
            </Button>
          </div>
          <p className="text-xs text-subtle">If you leave, host passes to the longest-connected listener.</p>
        </section>

        <section className="flex flex-col gap-2.5">
          <FieldLabel>{room.visibility === 'private' ? 'Invite' : 'Room code'}</FieldLabel>
          <div className="flex h-13 items-center gap-3 rounded-2xl border border-white/10 bg-black/30 pr-2 pl-4">
            <span className="flex-1 font-semibold tracking-wide">{shownCode ?? 'Hidden — reset to get a new one'}</span>
            {shownCode && (
              <button type="button" onClick={() => copy(shownCode)} className="text-muted-foreground hover:text-foreground" aria-label="Copy code">
                <Copy className="size-4.5" />
              </button>
            )}
            {room.visibility === 'private' && (
              <button type="button" onClick={resetCode} disabled={busy === 'reset'} className="px-2 text-sm font-semibold text-violet-400 hover:text-violet-300">
                {busy === 'reset' ? 'Resetting…' : 'Reset code'}
              </button>
            )}
          </div>
        </section>

        <AlertDialog>
          <AlertDialogTrigger asChild>
            <button
              type="button"
              className="flex h-14 items-center gap-3 rounded-2xl border border-error/40 bg-error/[0.07] px-5 font-semibold text-red-300 transition-colors hover:bg-error/12"
            >
              <Power className="size-5" aria-hidden />
              End room for everyone
            </button>
          </AlertDialogTrigger>
          <AlertDialogContent className="rounded-3xl border border-white/[0.08] bg-card">
            <AlertDialogHeader>
              <AlertDialogTitle>End “{room.name}”?</AlertDialogTitle>
              <AlertDialogDescription>
                Everyone is disconnected and the queue and chat are deleted. This can’t be undone.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel className="rounded-full">Cancel</AlertDialogCancel>
              <AlertDialogAction
                className="rounded-full bg-error text-white hover:bg-error/90"
                onClick={(e) => {
                  e.preventDefault()
                  void end()
                }}
                disabled={busy === 'end'}
              >
                End room
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
      <div className="flex gap-3 border-t border-white/[0.07] p-6">
        <Button variant="dark" size="2xl" className="flex-1" onClick={onDone}>
          Cancel
        </Button>
        <Button size="2xl" className="flex-1" onClick={save} disabled={saving}>
          {saving && <Loader2 className="animate-spin" data-icon="inline-start" />}
          Save changes
        </Button>
      </div>
    </>
  )
}

export function SettingsSheet({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const room = useRoomStore((s) => s.room)
  if (!room) return null
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="flex w-full flex-col gap-0 border-white/[0.08] bg-card p-0 sm:max-w-[26.5rem] sm:rounded-l-3xl">
        <SheetHeader className="px-6 pt-7 pb-5">
          <SheetTitle className="text-2xl font-bold">Room settings</SheetTitle>
          <SheetDescription>Only you, the host, can see this.</SheetDescription>
        </SheetHeader>
        {open && <SettingsForm room={room} onDone={() => onOpenChange(false)} />}
      </SheetContent>
    </Sheet>
  )
}
