import { useState } from 'react'
import { cn } from '@/lib/utils'

export type ArtVariant = 'wave' | 'mountain' | 'vinyl' | 'rings' | 'stripes' | 'blobs'
const VARIANTS: ArtVariant[] = ['wave', 'mountain', 'vinyl', 'rings', 'stripes', 'blobs']

export function artVariant(seed: string): ArtVariant {
  let hash = 0
  for (let i = 0; i < seed.length; i++) hash = (hash * 33 + seed.charCodeAt(i)) | 0
  return VARIANTS[Math.abs(hash) % VARIANTS.length]
}

const BG: Record<ArtVariant, string> = {
  wave: '#1b1a3d',
  mountain: '#0d3b33',
  vinyl: '#4a0f2b',
  rings: '#0b1d3c',
  stripes: '#3a1d0f',
  blobs: '#4a1d8f',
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
                <stop offset="0" stopColor="#a78bfa" />
                <stop offset="1" stopColor="#60a5fa" />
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
            <path d="M14 48 L32 18 L50 48 Z" fill="#14b8a6" />
            <circle cx="45" cy="20" r="5" fill="#fde68a" />
          </>
        )}
        {variant === 'vinyl' && (
          <>
            <circle cx="32" cy="32" r="18" fill="#be185d" />
            <circle cx="32" cy="32" r="7" fill="#fbcfe8" />
            <circle cx="32" cy="32" r="2" fill="#831843" />
          </>
        )}
        {variant === 'rings' && (
          <>
            {[19, 14, 9].map((r) => (
              <circle key={r} cx="32" cy="32" r={r} fill="none" stroke="#60a5fa" strokeWidth="1.6" strokeOpacity={0.5 + (19 - r) / 30} />
            ))}
            <circle cx="32" cy="32" r="3.5" fill="#93c5fd" />
          </>
        )}
        {variant === 'stripes' && (
          <>
            <rect x="14" y="19" width="36" height="6" rx="3" fill="#f97316" />
            <rect x="14" y="29" width="28" height="6" rx="3" fill="#fb923c" />
            <rect x="14" y="39" width="22" height="6" rx="3" fill="#fde68a" />
          </>
        )}
        {variant === 'blobs' && (
          <>
            <circle cx="38" cy="25" r="14" fill="#f472b6" />
            <circle cx="24" cy="41" r="10" fill="#f97316" />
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
