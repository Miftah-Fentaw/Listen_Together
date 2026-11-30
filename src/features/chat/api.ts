import { getSupabase } from '@/lib/supabase/client'
import { useRoomStore } from '@/stores/room-store'
import type { ChatMessage, Participant } from '@/types/domain'

export const MESSAGE_MAX_LENGTH = 500

const FRIENDLY: Record<string, string> = {
  slow_mode: 'Slow mode is on. Wait a few seconds between messages.',
  chat_muted: 'The host muted you in chat.',
  chat_disabled: 'The host turned chat off.',
  rate_limited: 'You are sending messages too quickly. Wait a few seconds.',
  empty_message: 'Message is empty.',
  message_too_long: `Messages can be at most ${MESSAGE_MAX_LENGTH} characters.`,
  not_a_member: 'You are no longer in this room.',
}

/**
 * Inserts the message directly (RLS + a database trigger enforce membership,
 * length and rate limits). The client picks the id so the optimistic bubble is
 * replaced in place when the broadcast comes back.
 */
export async function sendMessage(me: Participant, content: string): Promise<void> {
  const text = content.trim()
  if (!text) return
  const id = crypto.randomUUID()
  const store = useRoomStore.getState()

  const optimistic: ChatMessage = {
    id,
    roomId: me.roomId,
    participantId: me.id,
    userId: me.userId,
    kind: 'user',
    nickname: me.nickname,
    content: text,
    meta: {},
    createdAt: new Date().toISOString(),
  }
  store.addMessage({ ...optimistic, pending: true })

  const { error } = await getSupabase()
    .from('messages')
    .insert({ id, room_id: me.roomId, participant_id: me.id, content: text.slice(0, MESSAGE_MAX_LENGTH) })

  if (error) {
    store.markMessageFailed(id)
    const key = Object.keys(FRIENDLY).find((k) => error.message.includes(k))
    throw new Error(key ? FRIENDLY[key] : 'Message could not be sent.')
  }

  // Stored. The broadcast normally replaces this first; if Realtime is
  // reconnecting, at least stop showing the message as pending.
  const current = useRoomStore.getState().messages.find((m) => m.id === id)
  if (current?.pending) store.addMessage({ ...optimistic, pending: false })
}
