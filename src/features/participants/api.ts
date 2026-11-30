import { callRpc } from '@/lib/supabase/rpc'

type Action = 'leave' | 'rename' | 'kick' | 'transfer_host' | 'mute' | 'unmute' | 'clear_tracks'

function act(roomId: string, action: Action, participantId: string | null = null, nickname: string | null = null) {
  return callRpc('participant_action', {
    p_room_id: roomId,
    p_action: action,
    p_participant_id: participantId,
    p_nickname: nickname,
  })
}

export const leaveRoom = (roomId: string) => act(roomId, 'leave')
export const kickParticipant = (roomId: string, participantId: string) => act(roomId, 'kick', participantId)
export const transferHost = (roomId: string, participantId: string) => act(roomId, 'transfer_host', participantId)
export const setChatMuted = (roomId: string, participantId: string, muted: boolean) =>
  act(roomId, muted ? 'mute' : 'unmute', participantId)
export const clearTracks = (roomId: string, participantId: string) => act(roomId, 'clear_tracks', participantId)
export const renameSelf = (roomId: string, nickname: string) => act(roomId, 'rename', null, nickname)
