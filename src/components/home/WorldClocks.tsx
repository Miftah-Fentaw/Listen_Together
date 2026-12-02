import { useNow } from '@/hooks/useNow'
import { HomeSection } from './HomeSection'

const CITIES = [
  { name: 'Los Angeles', zone: 'America/Los_Angeles' },
  { name: 'São Paulo', zone: 'America/Sao_Paulo' },
  { name: 'London', zone: 'Europe/London' },
  { name: 'Addis Ababa', zone: 'Africa/Addis_Ababa' },
  { name: 'Mumbai', zone: 'Asia/Kolkata' },
  { name: 'Tokyo', zone: 'Asia/Tokyo' },
].map((c) => ({
  ...c,
  label: new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit', timeZone: c.zone }),
  parts: new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: c.zone }),
}))

/** Hour of the day in that city, 0–24 with a fraction. */
function hourIn(parts: Intl.DateTimeFormat, now: number): number {
  const [h, m] = parts.format(now).split(':').map(Number)
  return h + m / 60
}

function sky(hour: number): string {
  if (hour < 5 || hour >= 21) return 'linear-gradient(#10142b, #2b2f5a)'
  if (hour < 8) return 'linear-gradient(#3b4a80, #d98a6a)'
  if (hour < 17) return 'linear-gradient(#2a6f9e, #6aa9c4)'
  return 'linear-gradient(#3c2f63, #d0653f)'
}

/** The same moment in six cities, each with its own sky. Times are real. */
export function WorldClocks() {
  const now = useNow(15_000)
  return (
    <HomeSection title="Same second, different sky" intro="It’s right now everywhere. The beat lands at the same moment, whatever the clock says.">
      <ul className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3 lg:grid-cols-6">
        {CITIES.map(({ name, label, parts }) => {
          const hour = hourIn(parts, now)
          const day = hour >= 6 && hour < 18
          // Sun from 6 to 18, moon from 18 to 6: left to right on an arc.
          const t = ((hour + (day ? -6 : 6)) % 12) / 12
          return (
            <li key={name} className="relative h-44 overflow-hidden rounded-[1.35rem] sm:h-52" style={{ background: sky(hour) }}>
              <span
                className={day ? 'absolute size-9 rounded-full bg-[#ffe08a] shadow-[0_0_40px_8px_rgb(255_224_138/0.5)]' : 'absolute size-7 rounded-full bg-[#f1ecd9] shadow-[0_0_30px_4px_rgb(241_236_217/0.35)]'}
                style={{ left: `${8 + t * 66}%`, top: `${44 - 34 * Math.sin(Math.PI * t)}%` }}
                aria-hidden
              />
              <span className="absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black/60 to-transparent" aria-hidden />
              <p className="absolute inset-x-4 bottom-4 text-white">
                <span className="block text-sm text-white/85">{name}</span>
                <span className="block text-xl font-bold whitespace-nowrap tabular-nums">{label.format(now)}</span>
              </p>
            </li>
          )
        })}
      </ul>
    </HomeSection>
  )
}
