import { useState } from 'react'
import { cn } from '@/lib/utils'

export type ArtVariant = 'wave' | 'mountain' | 'vinyl' | 'rings' | 'stripes' | 'blobs'
const VARIANTS: ArtVariant[] = ['wave', 'mountain', 'vinyl', 'rings', 'stripes', 'blobs']

export function artVariant(seed: string): ArtVariant {
  let hash = 0
  for (let i = 0; i < seed.length; i++) hash = (hash * 33 + seed.charCodeAt(i)) | 0
  return VARIANTS[Math.abs(hash) % VARIANTS.length]
}

// Muted covers that sit well on warm grey glass.
const BG: Record<ArtVariant, string> = {
  wave: '#1c1c19',
  mountain: '#7d8f69',
  vinyl: '#9a4a2b',
  rings: '#3a3f4a',
  stripes: '#4a3a2e',
  blobs: '#b5677d',
}

/** Abstract cover art used when a track has no thumbnail (and for empty rooms). */
export function Art({ variant, className }: { variant: ArtVariant; className?: string }) {
  return (
    <span className={cn('relative block overflow-hidden rounded-xl', className)} style={{ background: BG[variant] }} aria-hidden>
      <svg viewBox="0 0 64 64" className="absolute inset-0 size-full">
        {variant === 'wave' && (
          <>
            <defs>
              <linearGradient id="art-wave" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="#5bd48a" />
                <stop offset="1" stopColor="#f2c063" />
              </linearGradient>
            </defs>
            {[
              [17, 26, 12],
              [24, 20, 24],
              [31, 14, 36],
              [38, 20, 24],
              [45, 25, 14],
            ].map(([x, y, h]) => (
              <rect key={x} x={x} y={y} width="3.6" height={h} rx="1.8" fill="url(#art-wave)" />
            ))}
          </>
        )}
        {variant === 'mountain' && (
          <>
            <path d="M14 48 L32 18 L50 48 Z" fill="#f1ece7" />
            <circle cx="45" cy="20" r="5" fill="#e9a173" />
          </>
        )}
        {variant === 'vinyl' && (
          <>
            <circle cx="32" cy="32" r="18" fill="#2a2421" />
            <circle cx="32" cy="32" r="7" fill="#e9a173" />
            <circle cx="32" cy="32" r="2" fill="#2a2421" />
          </>
        )}
        {variant === 'rings' && (
          <>
            {[19, 14, 9].map((r) => (
              <circle key={r} cx="32" cy="32" r={r} fill="none" stroke="#9fb4d6" strokeWidth="1.6" strokeOpacity={0.45 + (19 - r) / 30} />
            ))}
            <circle cx="32" cy="32" r="3.5" fill="#dfe8f7" />
          </>
        )}
        {variant === 'stripes' && (
          <>
            <rect x="14" y="19" width="36" height="6" rx="3" fill="#b9603a" />
            <rect x="14" y="29" width="28" height="6" rx="3" fill="#c9973f" />
            <rect x="14" y="39" width="22" height="6" rx="3" fill="#7d8f69" />
          </>
        )}
        {variant === 'blobs' && (
          <>
            <circle cx="38" cy="25" r="14" fill="#f0c9b0" />
            <circle cx="24" cy="41" r="10" fill="#2a2421" />
          </>
        )}
      </svg>
    </span>
  )
}

/** Real YouTube thumbnail when available, generated art otherwise. */
export function TrackArt({
  seed,
  thumbnailUrl,
  className,
}: {
  seed: string
  thumbnailUrl?: string | null
  className?: string
}) {
  const [failed, setFailed] = useState(false)
  if (!thumbnailUrl || failed) return <Art variant={artVariant(seed)} className={className} />
  return (
    <span className={cn('relative block overflow-hidden rounded-xl bg-raised', className)}>
      <img
        src={thumbnailUrl}
        alt=""
        loading="lazy"
        decoding="async"
        onError={() => setFailed(true)}
        className="absolute inset-0 size-full scale-[1.34] object-cover"
      />
    </span>
  )
}
