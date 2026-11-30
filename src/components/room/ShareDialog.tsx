import { useState } from 'react'
import { KeyRound, Loader2, RefreshCw } from 'lucide-react'
import { toast } from 'sonner'
import { InviteShare } from '@/components/share/InviteShare'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { rotateInvite } from '@/features/rooms/api'
import { getInvite, inviteLink, roomLink, saveInvite } from '@/features/rooms/invite-storage'
import { errorMessage } from '@/lib/supabase/rpc'
import { selectIsHost, useRoomStore } from '@/stores/room-store'

export function ShareDialog({ open, onOpenChange, welcome }: { open: boolean; onOpenChange: (o: boolean) => void; welcome?: boolean }) {
  const room = useRoomStore((s) => s.room)!
  const isHost = useRoomStore(selectIsHost)
  const [code, setCode] = useState(() => getInvite(room.slug))
  const [rotating, setRotating] = useState(false)
  const isPrivate = room.visibility === 'private'

  const rotate = async () => {
    setRotating(true)
    try {
      const next = await rotateInvite(room.id)
      saveInvite(room.slug, next)
      setCode(next)
      toast.success('New invite code created', { description: 'The old code no longer works.' })
    } catch (err) {
      toast.error(errorMessage(err))
    } finally {
      setRotating(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto rounded-3xl border border-white/[0.08] bg-card p-6 sm:max-w-xl sm:p-8">
        <DialogHeader>
          <DialogTitle className="text-2xl font-bold">{welcome ? 'Your room is ready' : 'Invite friends'}</DialogTitle>
          <DialogDescription>
            {isPrivate
              ? 'Only people with the invite can find and join this room.'
              : 'Anyone with the link or room code can join. This room is also listed on Explore.'}
          </DialogDescription>
        </DialogHeader>
        {isPrivate && !code ? (
          <div className="flex flex-col gap-4">
            <div className="flex items-start gap-3 rounded-2xl bg-raised/60 p-4 text-sm text-muted-foreground">
              <KeyRound className="mt-0.5 size-4 shrink-0" aria-hidden />
              {isHost
                ? 'Invite codes are stored hashed, so this device can’t show the current one. Create a new code to share (the old one stops working).'
                : 'Ask the host for the invite code. Codes are never readable from the server.'}
            </div>
            {isHost && (
              <Button onClick={rotate} disabled={rotating} size="xl">
                {rotating ? <Loader2 className="animate-spin" data-icon="inline-start" /> : <RefreshCw data-icon="inline-start" />}
                Create new code
              </Button>
            )}
          </div>
        ) : (
          <InviteShare
            code={isPrivate ? code : room.slug.replace('-', '')}
            codeLabel={isPrivate ? 'Invite code' : 'Room code'}
            linkLabel={isPrivate ? 'Invite link' : 'Room link'}
            url={isPrivate && code ? inviteLink(code) : roomLink(room.slug)}
            roomName={room.name}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}
