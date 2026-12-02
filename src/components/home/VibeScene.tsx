import type { ReactElement } from 'react'

// Small poster illustrations, one per vibe. The lower third sits under the
// card's text, so the subject is always in the upper part of the 200×260 frame.

const STARS = [[24, 30], [58, 18], [150, 78], [30, 84], [176, 108], [104, 18], [70, 112], [182, 30]]
const WINDOWS = [[22, 168], [36, 168], [22, 184], [84, 150], [98, 166], [84, 182], [150, 172], [164, 188]]

const SCENES: Record<string, ReactElement> = {
  'late-night': (
    <>
      <rect width="200" height="260" fill="#232a4d" />
      <rect y="110" width="200" height="150" fill="#3a3562" />
      {STARS.map(([x, y]) => (
        <circle key={`${x}-${y}`} cx={x} cy={y} r="1.6" fill="#f7f0d8" />
      ))}
      <circle cx="108" cy="70" r="30" fill="#f4e3b2" />
      <circle cx="95" cy="62" r="27" fill="#232a4d" />
      <path d="M0 260V158h14v-10h36v112zM66 260V138h22v-14h4v14h22v122zM130 260V160h56v100z" fill="#151a33" />
      {WINDOWS.map(([x, y], i) => (
        <rect key={`${x}-${y}`} x={x} y={y} width="7" height="9" rx="1" fill={i % 3 === 0 ? '#f2c063' : '#f7e3a8'} opacity={i % 2 ? 0.55 : 0.95} />
      ))}
    </>
  ),
  'road-trip': (
    <>
      <rect width="200" height="260" fill="#e07a45" />
      <rect width="200" height="72" fill="#c25a3c" />
      <circle cx="100" cy="112" r="46" fill="#fbd07c" />
      <path d="M0 140l38-36 30 24 34-40 40 46 22-18 36 30v114H0z" fill="#7c3a33" />
      <rect y="146" width="200" height="114" fill="#55302c" />
      <path d="M92 146h16l68 114H24z" fill="#2a2221" />
      <path d="M99 152h2l1 14h-4zM98 174h4l2 22h-8zM95 206h10l3 34H92z" fill="#fbd07c" />
    </>
  ),
  'house-party': (
    <>
      <rect width="200" height="260" fill="#3d1140" />
      <path d="M100 96L-30 260h70z" fill="#e0457b" opacity="0.55" />
      <path d="M100 96l-20 164h56z" fill="#f2c063" opacity="0.45" />
      <path d="M100 96l130 164h-72z" fill="#5bb8d4" opacity="0.5" />
      <rect x="98.5" width="3" height="54" fill="#d9c7dd" />
      <circle cx="100" cy="92" r="40" fill="#cfd3e6" />
      <g fill="none" stroke="#6f6690" strokeWidth="2">
        <ellipse cx="100" cy="92" rx="14" ry="40" />
        <ellipse cx="100" cy="92" rx="29" ry="40" />
        <path d="M100 52v80M61 82h78M61 102h78M70 66h60M70 118h60" />
      </g>
      <path d="M78 72l10-3v10l-12 2zM112 84h12v14h-12z" fill="#fff" />
      <path d="M88 104h10v12H88z" fill="#f2a0bd" />
    </>
  ),
  'slow-sunday': (
    <>
      <rect width="200" height="260" fill="#cfa77b" />
      <path d="M0 0h84v150H0z" fill="#e6c79c" />
      <path d="M40 0h4v150h-4zM0 70h84v4H0z" fill="#b98c5f" />
      <rect y="168" width="200" height="92" fill="#7a4a33" />
      <circle cx="146" cy="104" r="46" fill="#2b2320" />
      <g fill="none" stroke="#4a3d37" strokeWidth="1.5">
        <circle cx="146" cy="104" r="38" />
        <circle cx="146" cy="104" r="30" />
        <circle cx="146" cy="104" r="22" />
      </g>
      <circle cx="146" cy="104" r="14" fill="#c9553a" />
      <circle cx="146" cy="104" r="2.5" fill="#2b2320" />
      <path d="M34 124h52v22a24 24 0 0 1-24 24h-4a24 24 0 0 1-24-24z" fill="#fbf3e4" />
      <path d="M86 130h6a10 10 0 0 1 0 20h-8" fill="none" stroke="#fbf3e4" strokeWidth="6" />
      <path d="M50 112c-6-10 6-14 0-26M68 112c-6-10 6-14 0-26" fill="none" stroke="#fff" strokeWidth="3.5" strokeLinecap="round" opacity="0.75" />
    </>
  ),
  'afrobeats-friday': (
    <>
      <rect width="200" height="260" fill="#0f6a52" />
      <path d="M0 40l25-28 25 28 25-28 25 28 25-28 25 28 25-28 25 28v20l-25-28-25 28-25-28-25 28-25-28-25 28-25-28L0 60z" fill="#f4b942" />
      <path d="M0 72l25-28 25 28 25-28 25 28 25-28 25 28 25-28 25 28v8l-25-28-25 28-25-28-25 28-25-28-25 28-25-28L0 80z" fill="#e2552f" />
      <path d="M62 96h76l-10 46 12 40H60l12-40z" fill="#7a3a22" />
      <ellipse cx="100" cy="97" rx="38" ry="12" fill="#f6e6c8" />
      <path d="M66 106l10 34 10-32 14 34 14-34 10 32 10-34" fill="none" stroke="#f4b942" strokeWidth="3" strokeLinejoin="round" />
      <path d="M70 142h60" stroke="#e2552f" strokeWidth="5" />
      <path d="M0 200l20-20 20 20 20-20 20 20 20-20 20 20 20-20 20 20 20-20 20 20v60H0z" fill="#0a4a3a" />
    </>
  ),
  'study-hall': (
    <>
      <rect width="200" height="260" fill="#25352f" />
      <path d="M66 74l-46 108h128z" fill="#f2d98b" opacity="0.38" />
      <path d="M44 74a26 26 0 0 1 48-8l-40 22z" fill="#e98e5b" />
      <path d="M78 62l66 34-14 80" fill="none" stroke="#d8d2c4" strokeWidth="5" strokeLinejoin="round" strokeLinecap="round" />
      <circle cx="144" cy="96" r="6" fill="#d8d2c4" />
      <path d="M112 176h38v8h-38z" fill="#d8d2c4" />
      <path d="M30 160h62v12H30z" fill="#7fb59a" />
      <path d="M36 148h54v12H36z" fill="#d4674b" />
      <path d="M28 172h68v12H28z" fill="#e6dcc4" />
      <rect y="184" width="200" height="76" fill="#5d4030" />
    </>
  ),
  'heartbreak-club': (
    <>
      <rect width="200" height="260" fill="#6a1f35" />
      <g stroke="#b5677d" strokeWidth="2.5" strokeLinecap="round" opacity="0.7">
        <path d="M20 20l-6 18M52 8l-6 18M86 26l-6 18M160 14l-6 18M186 46l-6 18M24 92l-6 18M176 118l-6 18M44 150l-6 18M152 168l-6 18M100 182l-6 18" />
      </g>
      <path d="M96 60C84 36 46 40 44 74c-1 30 30 48 50 66l8-26-14-18 14-16z" fill="#f2849b" />
      <path d="M108 58c14-20 48-14 48 18 0 28-30 46-48 64l8-28-14-18 14-16z" fill="#e0557a" />
    </>
  ),
  'mixtape-swap': (
    <>
      <rect width="200" height="260" fill="#28516e" />
      <circle cx="170" cy="30" r="54" fill="#3a6f8f" />
      <g transform="rotate(-9 100 106)">
        <rect x="30" y="60" width="140" height="92" rx="10" fill="#f4ead2" />
        <rect x="40" y="70" width="120" height="50" rx="5" fill="#e2683f" />
        <rect x="40" y="70" width="120" height="13" rx="5" fill="#f2c063" />
        <rect x="64" y="90" width="72" height="24" rx="12" fill="#28241f" />
        <circle cx="78" cy="102" r="8" fill="#f4ead2" />
        <circle cx="122" cy="102" r="8" fill="#f4ead2" />
        <circle cx="78" cy="102" r="3" fill="#28241f" />
        <circle cx="122" cy="102" r="3" fill="#28241f" />
        <path d="M62 152l8-20h60l8 20z" fill="#cfc2a4" />
      </g>
    </>
  ),
}

export function VibeScene({ id, className }: { id: string; className?: string }) {
  return (
    <svg viewBox="0 0 200 260" preserveAspectRatio="xMidYMin slice" className={className} aria-hidden>
      {SCENES[id]}
    </svg>
  )
}
