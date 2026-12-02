import { useEffect, useRef, useState } from 'react'
import { Check, Dices } from 'lucide-react'
import { toast } from 'sonner'
import { avatarColor } from '@/components/common/Avatar'
import { Button } from '@/components/ui/button'
import { randomNickname } from '@/features/authentication/nickname'
import { cn } from '@/lib/utils'
import { useIdentityStore } from '@/stores/identity-store'
import { HomeSection } from './HomeSection'

const SPIN_STEPS = 12

/** Roll a nickname and keep it: the join and create forms start with it. */
export function NameRoller() {
  const saved = useIdentityStore((s) => s.nickname)
  const suggestion = useIdentityStore((s) => s.suggestion)
  const reroll = useIdentityStore((s) => s.reroll)
  const save = useIdentityStore((s) => s.setNickname)
  const [name, setName] = useState(saved ?? suggestion)
  const [spinning, setSpinning] = useState(false)
  const timer = useRef<number | undefined>(undefined)
  useEffect(() => () => window.clearTimeout(timer.current), [])

  const roll = () => {
    setSpinning(true)
    let step = 0
    const tick = () => {
      step += 1
      if (step >= SPIN_STEPS) {
        setName(reroll())
        setSpinning(false)
        return
      }
      setName(randomNickname())
      timer.current = window.setTimeout(tick, 35 + step * 9)
    }
    tick()
  }

  const mine = !spinning && name === saved

  return (
    <HomeSection title="Who are you tonight?" intro="No account, no email. Just a name people see in the room.">
      <div
        className="flex flex-col items-center gap-8 overflow-hidden rounded-[1.75rem] px-5 py-10 text-center transition-colors duration-500 sm:py-14"
        style={{ background: `color-mix(in oklab, ${avatarColor(name)} 38%, #171612)` }}
      >
        <p
          className={cn('max-w-full text-[clamp(2rem,9vw,5rem)] leading-none font-extrabold tracking-[-0.04em] break-all transition-[filter]', spinning && 'blur-[2px]')}
          aria-live="polite"
          aria-busy={spinning}
        >
          {name}
        </p>
        <div className="flex flex-wrap justify-center gap-3">
          <Button variant="white" size="xl" onClick={roll} disabled={spinning}>
            <Dices data-icon="inline-start" className={cn(spinning && 'animate-spin')} />
            Roll again
          </Button>
          <Button
            variant="glass"
            size="xl"
            disabled={spinning || mine}
            onClick={() => {
              save(name)
              toast.success(`You’re ${name}`, { description: 'We’ll fill it in when you join or start a room.' })
            }}
          >
            <Check data-icon="inline-start" />
            {mine ? 'This is you' : 'Use this name'}
          </Button>
        </div>
      </div>
    </HomeSection>
  )
}
