import { useId, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { ArrowRight, Clock3, Crown, DoorOpen, Globe, Link2, ListMusic, Loader2, Lock, ShieldCheck } from 'lucide-react'
import { toast } from 'sonner'
import { ChoiceChip, Stepper } from '@/components/common/Controls'
import { NicknameInput } from '@/components/common/NicknameInput'
import { FieldLabel } from '@/components/common/Pills'
import { PAGE } from '@/components/layout/page'
import { RoomCard } from '@/components/rooms/RoomCard'
import { Button } from '@/components/ui/button'
import { normalizeNickname, validateNickname } from '@/features/authentication/nickname'
import { createRoom } from '@/features/rooms/api'
import { saveInvite } from '@/features/rooms/invite-storage'
import { usePageSeo } from '@/hooks/usePageSeo'
import {
  CAPACITY_NO_LIMIT,
  CAPACITY_PRESETS,
  capacityLabel,
  DEFAULT_CAPACITY,
  GENRES,
  ROOM_DESCRIPTION_MAX,
  ROOM_NAME_MAX,
} from '@/lib/constants'
import { isSupabaseConfigured } from '@/lib/supabase/client'
import { errorMessage } from '@/lib/supabase/rpc'
import { cn } from '@/lib/utils'
import { findVibe } from '@/lib/vibes'
import { useIdentityStore } from '@/stores/identity-store'
import { useSessionStore } from '@/stores/session-store'
import type { RoomVisibility } from '@/types/domain'

const VISIBILITY = [
  { value: 'public' as const, icon: Globe, title: 'Public', body: 'Listed on Explore. Anyone can join with a nickname.' },
  { value: 'private' as const, icon: Lock, title: 'Private', body: 'Hidden from Explore. Needs an invite code or link.' },
]

const NEXT_STEPS = [
  { icon: DoorOpen, title: 'You are taken straight into the room', body: 'As the creator, you start as the host.' },
  { icon: Link2, title: 'Share the room link', body: 'Public rooms also show up on Explore.' },
  { icon: ListMusic, title: 'Queue the first track', body: 'Search YouTube, or paste a link, to start the music.' },
  { icon: Clock3, title: 'Rooms tidy themselves up', body: 'Empty rooms close after a short grace period.' },
]

function Counter({ value, max }: { value: number; max: number }) {
  return (
    <span className={cn('text-xs tabular-nums', value >= max ? 'text-warn' : 'text-subtle')}>
      {value} / {max}
    </span>
  )
}

export function CreateRoomPage() {
  usePageSeo({
    title: 'Create a Music Room',
    description:
      'Start a public or private Listen Together room on VibeShare in seconds. Share your room link or invite code and queue YouTube tracks in real-time sync.',
    path: '/create',
  })
  const navigate = useNavigate()
  // Home's ready-made rooms link here with ?vibe=…
  const [params] = useSearchParams()
  const [vibe] = useState(() => findVibe(params.get('vibe')))
  const ids = { name: useId(), description: useId() }
  const savedNickname = useIdentityStore((s) => s.nickname)
  const suggestion = useIdentityStore((s) => s.suggestion)
  const setNickname = useIdentityStore((s) => s.setNickname)
  const userId = useSessionStore((s) => s.userId)

  const [name, setName] = useState(vibe?.name ?? '')
  const [description, setDescription] = useState(vibe?.line ?? '')
  const [genre, setGenre] = useState<string | null>(vibe?.genre ?? null)
  const [visibility, setVisibility] = useState<RoomVisibility>('public')
  const [capacity, setCapacity] = useState(DEFAULT_CAPACITY)
  const [nickname, setNicknameInput] = useState(savedNickname ?? '')
  const [errors, setErrors] = useState<{ name?: string; nickname?: string }>({})
  const [submitting, setSubmitting] = useState(false)

  const effectiveNickname = normalizeNickname(nickname) || suggestion

  const onSubmit = async (event: React.FormEvent) => {
    event.preventDefault()
    const next: typeof errors = {}
    if (!name.trim()) next.name = 'Give your room a name.'
    const nickError = nickname.trim() ? validateNickname(nickname) : null
    if (nickError) next.nickname = nickError
    setErrors(next)
    if (Object.keys(next).length) return

    setSubmitting(true)
    try {
      const result = await createRoom({
        name: name.trim(),
        description: description.trim() || undefined,
        visibility,
        genre,
        nickname: effectiveNickname,
        maxParticipants: capacity,
      })
      setNickname(effectiveNickname)
      if (result.inviteCode) {
        saveInvite(result.room.slug, result.inviteCode)
        navigate(`/r/${result.room.slug}/ready`)
      } else {
        navigate(`/r/${result.room.slug}`, { state: { justCreated: true } })
      }
    } catch (err) {
      toast.error('Could not create the room', { description: errorMessage(err) })
      setSubmitting(false)
    }
  }

  return (
    <div className={`${PAGE} pt-2 lg:pt-8 2xl:max-w-[76rem]`}>
      <h1 className="mt-4 text-3xl font-bold tracking-tight sm:text-[2.5rem] lg:mt-0">Create a room</h1>
      <p className="mt-2 text-muted-foreground">Takes about ten seconds. No account needed.</p>

      <div className="mt-7 grid grid-cols-1 gap-6 2xl:grid-cols-[minmax(0,1fr)_21rem]">
        <form onSubmit={onSubmit} noValidate className="flex flex-col gap-8 rounded-[1.75rem] bg-white/[0.045] p-5 shadow-[inset_0_1px_0_rgb(255_255_255/0.05)] sm:p-8">
          <div className="flex flex-col gap-2.5">
            <div className="flex items-center justify-between">
              <label htmlFor={ids.name} className="text-sm font-semibold">
                Room name
              </label>
              <Counter value={name.length} max={ROOM_NAME_MAX} />
            </div>
            <input
              id={ids.name}
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={ROOM_NAME_MAX}
              placeholder="Late Night Lo-fi"
              autoFocus
              aria-invalid={errors.name ? true : undefined}
              className={cn(
                'h-13 rounded-2xl border bg-surface px-4 text-[0.95rem] outline-none placeholder:text-subtle focus:ring-3',
                errors.name ? 'border-error/80 focus:ring-error/20' : 'border-border focus:border-brand focus:ring-brand/25',
              )}
            />
            {errors.name && <p className="text-xs text-error">{errors.name}</p>}
          </div>

          <div className="flex flex-col gap-2.5">
            <div className="flex items-center justify-between">
              <label htmlFor={ids.description} className="text-sm font-semibold">
                Description <span className="font-normal text-muted-foreground">(optional)</span>
              </label>
              <Counter value={description.length} max={ROOM_DESCRIPTION_MAX} />
            </div>
            <textarea
              id={ids.description}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              maxLength={ROOM_DESCRIPTION_MAX}
              rows={3}
              placeholder="Slow beats for coding, reading and winding down."
              className="resize-none rounded-2xl border border-border bg-surface px-4 py-3.5 text-[0.95rem] outline-none placeholder:text-subtle focus:border-brand focus:ring-3 focus:ring-brand/25"
            />
          </div>

          <fieldset className="flex flex-col gap-3">
            <legend className="mb-3 text-sm font-semibold">Visibility</legend>
            <div className="grid gap-4 sm:grid-cols-2" role="radiogroup">
              {VISIBILITY.map(({ value, icon: Icon, title, body }) => {
                const selected = visibility === value
                return (
                  <button
                    key={value}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => setVisibility(value)}
                    className={cn(
                      'relative flex flex-col items-start gap-2 rounded-2xl border p-5 text-left transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
                      selected ? 'border-brand/70 bg-brand/[0.09]' : 'border-border bg-surface hover:border-input',
                    )}
                  >
                    <span
                      className={cn(
                        'flex size-10 items-center justify-center rounded-xl',
                        selected ? 'bg-brand text-brand-foreground' : 'bg-raised text-muted-foreground',
                      )}
                    >
                      <Icon className="size-5" aria-hidden />
                    </span>
                    <span className="mt-1 text-lg font-semibold">{title}</span>
                    <span className="text-sm leading-snug text-muted-foreground">{body}</span>
                    <span
                      className={cn(
                        'absolute top-5 right-5 flex size-5 items-center justify-center rounded-full border-2',
                        selected ? 'border-brand' : 'border-white/30',
                      )}
                      aria-hidden
                    >
                      {selected && <span className="size-2.5 rounded-full bg-brand" />}
                    </span>
                  </button>
                )
              })}
            </div>
          </fieldset>

          <div className="flex flex-col gap-3">
            <p className="text-sm font-semibold">
              Genre <span className="font-normal text-muted-foreground">(optional)</span>
            </p>
            <div className="flex flex-wrap gap-2">
              {GENRES.map((g) => (
                <ChoiceChip key={g.value} selected={genre === g.value} onClick={() => setGenre(genre === g.value ? null : g.value)} className="h-9 px-3.5">
                  {g.label}
                </ChoiceChip>
              ))}
            </div>
          </div>

          <NicknameInput
            value={nickname}
            onChange={setNicknameInput}
            label="Your nickname"
            optional
            error={errors.nickname}
            hint={nickname.trim() ? 'Shown to everyone in the room. You can change it later.' : `Leave empty and we’ll call you “${suggestion}”.`}
          />

          <div className="flex flex-col gap-3">
            <p className="text-sm font-semibold">
              Room capacity <span className="font-normal text-muted-foreground">(optional)</span>
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <Stepper
                value={capacity}
                onChange={setCapacity}
                min={2}
                max={CAPACITY_NO_LIMIT}
                label="Room capacity"
                format={capacityLabel}
                className="w-40 justify-between"
              />
              {CAPACITY_PRESETS.map((n) => (
                <ChoiceChip key={n} selected={capacity === n} onClick={() => setCapacity(n)} className="px-4">
                  {n}
                </ChoiceChip>
              ))}
              <ChoiceChip selected={capacity === CAPACITY_NO_LIMIT} onClick={() => setCapacity(CAPACITY_NO_LIMIT)}>
                No limit
              </ChoiceChip>
            </div>
            <p className="text-xs text-subtle">People beyond the limit will see “Room is full”.</p>
          </div>

          <div className="flex flex-col gap-5 border-t border-border pt-7 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3">
              <span className="flex size-9 items-center justify-center rounded-full bg-warn/10 text-warn">
                <Crown className="size-4.5" aria-hidden />
              </span>
              <div>
                <p className="text-sm font-semibold">You will be the host</p>
                <p className="text-sm text-muted-foreground">Control playback and manage the room.</p>
              </div>
            </div>
            <Button type="submit" variant="brand" size="2xl" disabled={submitting || !isSupabaseConfigured}>
              {submitting ? <Loader2 className="animate-spin" data-icon="inline-start" /> : <ArrowRight data-icon="inline-start" />}
              {submitting ? 'Creating…' : 'Create Room'}
            </Button>
          </div>
          {!isSupabaseConfigured && <p className="-mt-4 text-right text-xs text-muted-foreground">Connect Supabase to create rooms.</p>}
        </form>

        <aside className="grid grid-cols-1 gap-4 md:grid-cols-2 2xl:flex 2xl:flex-col">
          <div className="md:col-span-2 2xl:col-span-1">
            <div className="mb-3 flex items-center justify-between">
              <FieldLabel>Live preview</FieldLabel>
              <span className="text-xs text-subtle">{visibility === 'private' ? 'Private rooms stay off Explore' : 'How it looks on Explore'}</span>
            </div>
            <RoomCard
              className={visibility === 'private' ? 'opacity-60' : undefined}
              room={{
                id: 'preview',
                name: name.trim() || 'Your room',
                description: description.trim() || null,
                hostNickname: effectiveNickname,
                hostUserId: userId ?? 'you',
                listenerCount: 1,
                maxParticipants: capacity,
                listenerPreview: [],
                currentTitle: null,
                currentArtist: null,
                currentThumbnailUrl: null,
                playing: false,
              }}
              onJoin={() => undefined}
            />
          </div>

          <div className="rounded-[1.5rem] bg-white/[0.045] p-6 shadow-[inset_0_1px_0_rgb(255_255_255/0.05)]">
            <h2 className="font-semibold">What happens next</h2>
            <ul className="mt-4 flex flex-col gap-4">
              {NEXT_STEPS.map(({ icon: Icon, title, body }) => (
                <li key={title} className="flex items-center gap-4">
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-white/10 text-foreground/85">
                    <Icon className="size-4.5" aria-hidden />
                  </span>
                  <div>
                    <p className="font-semibold">{title}</p>
                    <p className="text-sm text-muted-foreground">{body}</p>
                  </div>
                </li>
              ))}
            </ul>
          </div>

          <div className="flex items-start gap-4 rounded-[1.5rem] border border-brand/20 bg-brand/[0.06] p-6">
            <ShieldCheck className="mt-0.5 size-5 shrink-0 text-brand" aria-hidden />
            <p className="text-sm text-muted-foreground">
              No sign-up. We only keep an anonymous session so you stay in the room after a refresh.
            </p>
          </div>
        </aside>
      </div>
    </div>
  )
}
