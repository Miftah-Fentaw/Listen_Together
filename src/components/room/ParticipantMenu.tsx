import { useState, type ReactNode } from 'react'
import { BellOff, Crown, ListX, MessageSquare, UserMinus } from 'lucide-react'
import { toast } from 'sonner'
import { Avatar } from '@/components/common/Avatar'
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { clearTracks, kickParticipant, setChatMuted, transferHost } from '@/features/participants/api'
import { useNow } from '@/hooks/useNow'
import { errorMessage } from '@/lib/supabase/rpc'
import { useRoomStore } from '@/stores/room-store'
import type { Participant } from '@/types/domain'
import { joinedAgo } from './status'

/** Host actions for one listener (Make host, Mute in chat, Clear tracks, Remove). */
export function ParticipantMenu({ participant, children }: { participant: Participant; children: ReactNode }) {
  const roomId = useRoomStore((s) => s.room!.id)
  const now = useNow()
  const [confirm, setConfirm] = useState<'kick' | 'host' | null>(null)

  const run = async (fn: () => Promise<unknown>, success: { title: string; description?: string }) => {
    try {
      await fn()
      toast.success(success.title, { description: success.description })
    } catch (err) {
      toast.error(errorMessage(err))
    }
  }

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>{children}</DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-60 rounded-2xl border border-white/[0.08] bg-card p-1.5">
          <div className="flex items-center gap-3 px-2.5 py-2.5">
            <Avatar name={participant.nickname} seed={participant.userId} size="md" />
            <div className="min-w-0">
              <p className="truncate font-semibold">{participant.nickname}</p>
              <p className="text-xs text-muted-foreground">{joinedAgo(participant.joinedAt, now)}</p>
            </div>
          </div>
          <DropdownMenuSeparator />
          <DropdownMenuItem className="h-10 rounded-xl" onSelect={() => setConfirm('host')}>
            <Crown className="text-amber-400" />
            Make host
          </DropdownMenuItem>
          <DropdownMenuItem
            className="h-10 rounded-xl"
            onSelect={() =>
              run(() => setChatMuted(roomId, participant.id, !participant.chatMuted), {
                title: participant.chatMuted ? `${participant.nickname} can chat again` : `${participant.nickname} is muted in chat`,
              })
            }
          >
            {participant.chatMuted ? <MessageSquare /> : <BellOff />}
            {participant.chatMuted ? 'Unmute in chat' : 'Mute in chat'}
          </DropdownMenuItem>
          <DropdownMenuItem
            className="h-10 rounded-xl"
            onSelect={() => run(() => clearTracks(roomId, participant.id), { title: `Cleared ${participant.nickname}’s tracks` })}
          >
            <ListX />
            Clear their tracks
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem variant="destructive" className="h-10 rounded-xl" onSelect={() => setConfirm('kick')}>
            <UserMinus />
            Remove from room
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <AlertDialog open={confirm !== null} onOpenChange={(o) => !o && setConfirm(null)}>
        <AlertDialogContent className="rounded-3xl border border-white/[0.08] bg-card">
          <AlertDialogHeader>
            <AlertDialogTitle>{confirm === 'kick' ? `Remove ${participant.nickname}?` : `Make ${participant.nickname} the host?`}</AlertDialogTitle>
            <AlertDialogDescription>
              {confirm === 'kick'
                ? 'They will be disconnected and cannot rejoin this room with the same session.'
                : 'They will control playback and room settings. You’ll become a listener.'}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="rounded-full">Cancel</AlertDialogCancel>
            <AlertDialogAction
              className={confirm === 'kick' ? 'rounded-full bg-error text-white hover:bg-error/90' : 'rounded-full'}
              onClick={() =>
                confirm === 'kick'
                  ? run(() => kickParticipant(roomId, participant.id), { title: `${participant.nickname} was removed` })
                  : run(() => transferHost(roomId, participant.id), {
                      title: `${participant.nickname} is now the host`,
                      description: 'You handed over playback controls.',
                    })
              }
            >
              {confirm === 'kick' ? 'Remove' : 'Make host'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
