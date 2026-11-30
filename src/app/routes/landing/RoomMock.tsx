// Static, decorative picture of a listening room for the landing page hero.
// Mirrors the real room UI; hidden from assistive tech.

import { Crown, Link2, LogOut, MessageCircle, Pause, Plus, SendHorizontal, Settings, Shield, Shuffle, SkipBack, SkipForward, Users, Volume2 } from 'lucide-react'
import { Art, type ArtVariant } from '@/components/common/Art'
import { Avatar } from '@/components/common/Avatar'
import { LogoMark } from '@/components/layout/Logo'

const QUEUE: [string, string, ArtVariant, string][] = [
  ['Paper Lanterns', 'The Quiet Fields · sam', 'blobs', '3:41'],
  ['Neon Coastline', 'Arcadia 84 · kai', 'vinyl', '4:12'],
  ['Rain on Glass', 'Soft Static · you', 'mountain', '2:58'],
  ['Blue Hour Waltz', 'Marlow Trio · leo', 'rings', '5:06'],
  ['Golden Hour', 'Ayo & The Tide · tobi', 'stripes', '3:27'],
]

const PEOPLE: [string, string, string][] = [
  ['maya', 'Host', 'bg-amber-400'],
  ['sam', 'Listening', 'bg-live'],
  ['kai', 'Listening', 'bg-live'],
  ['jun', 'Buffering…', 'bg-amber-400'],
  ['theo', 'Joined now', 'bg-violet-400'],
]

function Bubble({ name, time, text, host }: { name: string; time: string; text: string; host?: boolean }) {
  return (
    <div className="flex gap-2">
      <Avatar name={name} seed={name} size="xs" />
      <div className="min-w-0">
        <p className="flex items-center gap-1 text-[0.6rem]">
          <span className="font-semibold">{name}</span>
          {host && <Crown className="size-2.5 text-amber-400" />}
          <span className="text-subtle">{time}</span>
        </p>
        <p className="mt-1 rounded-xl bg-raised px-2.5 py-1.5 text-[0.62rem] leading-snug">{text}</p>
      </div>
    </div>
  )
}

export function RoomMock() {
  return (
    <div className="overflow-hidden rounded-2xl border border-white/[0.08] bg-[#0d0d0e] shadow-[0_50px_140px_-40px_rgb(139_92_246/0.45)]" aria-hidden>
      {/* Browser chrome */}
      <div className="flex items-center gap-2 border-b border-white/[0.06] px-4 py-2.5">
        <span className="size-2.5 rounded-full bg-[#ff5f57]" />
        <span className="size-2.5 rounded-full bg-[#febc2e]" />
        <span className="size-2.5 rounded-full bg-[#28c840]" />
        <span className="mx-auto rounded-md bg-white/[0.05] px-16 py-1 text-[0.62rem] text-subtle">listen-together.app/r/lofi-7k2q</span>
      </div>

      {/* Room header */}
      <div className="flex items-center gap-3 border-b border-white/[0.06] px-4 py-3">
        <LogoMark className="size-6" />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold">Late Night Lo-fi</p>
          <p className="text-[0.6rem] text-muted-foreground">Public room · <span className="text-live">●</span> 24 listening · Hosted by maya</p>
        </div>
        <span className="rounded-full border border-live/30 bg-live/10 px-3 py-1 text-[0.62rem] font-semibold text-green-400">✓ In sync</span>
        <span className="flex items-center gap-2 rounded-full border border-white/10 bg-card px-3 py-1 text-[0.62rem]">
          <span className="text-subtle">Code</span> <b>LOFI-7K2Q</b> <Link2 className="size-3 text-violet-400" />
        </span>
        <span className="flex size-6 items-center justify-center rounded-full bg-card"><Settings className="size-3" /></span>
        <span className="flex items-center gap-1 rounded-full border border-error/40 px-2.5 py-1 text-[0.62rem] text-red-300"><LogOut className="size-3" />Leave</span>
      </div>

      <div className="grid grid-cols-[1fr_1.55fr_1.05fr] gap-3 p-3">
        {/* Queue */}
        <div className="rounded-xl border border-white/[0.06] bg-surface p-3">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold">Shared queue</p>
              <p className="text-[0.58rem] text-muted-foreground">7 tracks · 26 min left</p>
            </div>
            <span className="flex size-6 items-center justify-center rounded-full bg-card"><Shuffle className="size-3" /></span>
          </div>
          <div className="mt-2.5 flex items-center justify-between rounded-lg border border-white/10 px-2 py-1.5 text-[0.58rem] text-subtle">
            Paste a YouTube link… <span className="flex items-center gap-0.5 rounded-md bg-brand px-1.5 py-0.5 text-white"><Plus className="size-2.5" />Add</span>
          </div>
          <p className="mt-3 text-[0.52rem] font-semibold tracking-wider text-violet-400">NOW PLAYING</p>
          <div className="mt-1.5 flex items-center gap-2 rounded-lg border border-brand/30 bg-brand/10 p-1.5">
            <Art variant="wave" className="size-7 rounded-md" />
            <div><p className="text-[0.62rem] font-semibold">Midnight Drive</p><p className="text-[0.52rem] text-muted-foreground">Nova Lane · added by maya</p></div>
          </div>
          <p className="mt-3 text-[0.52rem] font-semibold tracking-wider text-subtle">UP NEXT</p>
          <div className="mt-1 flex flex-col">
            {QUEUE.map(([title, sub, art, len], i) => (
              <div key={title} className={`flex items-center gap-2 rounded-lg p-1.5 ${i === 2 ? 'border border-brand/40 bg-white/[0.03]' : ''}`}>
                <Art variant={art} className="size-6 rounded-md" />
                <div className="min-w-0 flex-1"><p className="truncate text-[0.6rem] font-semibold">{title}</p><p className="truncate text-[0.5rem] text-muted-foreground">{sub}</p></div>
                <span className="text-[0.5rem] text-subtle">{len}</span>
              </div>
            ))}
          </div>
          <p className="mt-2 flex gap-1 border-t border-white/[0.06] pt-2 text-[0.5rem] text-muted-foreground"><Shield className="size-2.5 shrink-0" />Everyone can add tracks. Only the host can reorder or remove.</p>
        </div>

        {/* Player */}
        <div className="rounded-xl border border-white/[0.06] bg-surface p-3">
          <div className="relative flex aspect-[16/8.5] items-center justify-center overflow-hidden rounded-lg bg-[radial-gradient(60%_70%_at_50%_55%,#3b2a7a,#1a1636_60%,#121027)]">
            <span className="absolute top-2 left-2 rounded-full bg-error/20 px-2 py-0.5 text-[0.5rem] font-semibold text-red-300">● LIVE</span>
            <Art variant="wave" className="size-24 rounded-2xl" />
            <span className="absolute right-2 bottom-2 rounded-full bg-black/60 px-2 py-0.5 text-[0.5rem]">♛ Host is playing</span>
          </div>
          <p className="mt-3 text-base font-bold">Midnight Drive</p>
          <p className="text-[0.6rem] text-muted-foreground">Nova Lane · Midnight Tapes, Vol. 2</p>
          <div className="mt-3 h-1 rounded-full bg-white/10"><div className="h-full w-[43%] rounded-full bg-white" /></div>
          <div className="mt-1 flex justify-between text-[0.5rem] text-subtle"><span>1:38</span><span>3:52</span></div>
          <div className="mt-1 flex items-center justify-center gap-5">
            <SkipBack className="size-3.5 fill-current" />
            <span className="flex size-9 items-center justify-center rounded-full bg-white text-black"><Pause className="size-4 fill-current" /></span>
            <SkipForward className="size-3.5 fill-current" />
          </div>
          <div className="mt-2 flex items-center justify-between text-[0.52rem]">
            <span className="flex items-center gap-1 text-muted-foreground"><Volume2 className="size-3" /><span className="h-0.5 w-12 rounded bg-white/40" /></span>
            <span className="rounded-full bg-live/10 px-2 py-0.5 font-semibold text-green-400">● Synced · 18 ms drift</span>
          </div>
          <p className="mt-3 border-t border-white/[0.06] pt-2 text-[0.62rem] font-semibold">Listening now <span className="text-subtle">24</span></p>
          <div className="mt-1.5 grid grid-cols-5 gap-1.5">
            {PEOPLE.map(([name, status, dot], i) => (
              <div key={name} className="flex flex-col items-center gap-1 rounded-lg border border-white/[0.06] bg-card py-2">
                <Avatar name={name} seed={name} size="sm" host={i === 0} />
                <p className="text-[0.55rem] font-semibold">{name}</p>
                <p className="flex items-center gap-1 text-[0.45rem] text-muted-foreground"><span className={`size-1 rounded-full ${dot}`} />{status}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Chat */}
        <div className="flex flex-col rounded-xl border border-white/[0.06] bg-surface p-3">
          <div className="flex rounded-full bg-black/40 p-0.5 text-[0.6rem]">
            <span className="flex flex-1 items-center justify-center gap-1 rounded-full bg-raised py-1 font-semibold"><MessageCircle className="size-3" />Chat</span>
            <span className="flex flex-1 items-center justify-center gap-1 py-1 text-muted-foreground"><Users className="size-3" />People · 24</span>
          </div>
          <div className="mt-3 flex flex-1 flex-col gap-2.5">
            <p className="mx-auto rounded-full bg-white/[0.04] px-2 py-0.5 text-[0.5rem] text-muted-foreground">maya started the room · 9:02 PM</p>
            <Bubble name="maya" time="9:41 PM" host text="Welcome in! Drop your favourite late-night tracks in the queue." />
            <Bubble name="sam" time="9:42 PM" text="Added Paper Lanterns, it fits the vibe perfectly" />
            <p className="mx-auto rounded-full bg-white/[0.04] px-2 py-0.5 text-[0.5rem] text-muted-foreground"><span className="text-live">●</span> theo joined the room</p>
            <p className="ml-auto max-w-[85%] rounded-xl bg-brand px-2.5 py-1.5 text-[0.62rem]">This drum loop is so good. Who made it?</p>
            <Bubble name="kai" time="9:43 PM" text="Nova Lane! The whole Midnight Tapes EP is great" />
          </div>
          <div className="mt-2 flex items-center justify-between rounded-full border border-white/10 px-3 py-1.5 text-[0.55rem] text-subtle">
            Message the room… <span className="flex size-5 items-center justify-center rounded-full bg-brand text-white"><SendHorizontal className="size-2.5" /></span>
          </div>
        </div>
      </div>
    </div>
  )
}
