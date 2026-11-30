import { useEffect, useState } from 'react'
import { Check, Copy, Link2, Mail, MessageCircle, QrCode, Share2 } from 'lucide-react'
import { toast } from 'sonner'
import { CodeDisplay } from '@/components/common/CodeInput'
import { FieldLabel } from '@/components/common/Pills'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { useCopy } from '@/hooks/useCopy'
import { displayLink } from '@/features/rooms/invite-storage'
import { cn } from '@/lib/utils'

function QrDialog({ url, open, onOpenChange }: { url: string; open: boolean; onOpenChange: (o: boolean) => void }) {
  const [svg, setSvg] = useState<string | null>(null)
  useEffect(() => {
    if (!open) return
    let cancelled = false
    import('qrcode')
      .then(({ default: QRCode }) =>
        QRCode.toString(url, { type: 'svg', margin: 1, errorCorrectionLevel: 'M', color: { dark: '#090909', light: '#ffffff' } }),
      )
      .then((s) => !cancelled && setSvg(s))
      .catch(() => !cancelled && setSvg(null))
    return () => {
      cancelled = true
    }
  }, [url, open])
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="rounded-3xl border border-white/[0.08] bg-card p-7 sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>Scan to join</DialogTitle>
          <DialogDescription>Point a phone camera at the code to open the invite.</DialogDescription>
        </DialogHeader>
        <div className="mx-auto mt-2 size-64 overflow-hidden rounded-2xl bg-white p-3 [&>svg]:size-full">
          {/* SVG produced locally by the qrcode library from our own URL. */}
          {svg && <div className="size-full [&>svg]:size-full" dangerouslySetInnerHTML={{ __html: svg }} />}
        </div>
        <p className="text-center text-sm break-all text-muted-foreground">{displayLink(url)}</p>
      </DialogContent>
    </Dialog>
  )
}

/** Code boxes, copyable link and share targets (Private room ready / Share dialog). */
export function InviteShare({
  code,
  url,
  roomName,
  codeLabel = 'Invite code',
  linkLabel = 'Invite link',
}: {
  code: string | null
  url: string
  roomName: string
  codeLabel?: string
  linkLabel?: string
}) {
  const { copied, copy } = useCopy(2500)
  const [qrOpen, setQrOpen] = useState(false)
  const message = `Listen with me in “${roomName}”: ${url}`

  const copyLink = async () => {
    await copy(url, 'link')
    toast.success('Invite link copied', { description: 'Paste it anywhere to invite friends.' })
  }

  const shareTargets = [
    { label: 'Message', icon: MessageCircle, href: `sms:?&body=${encodeURIComponent(message)}` },
    { label: 'Email', icon: Mail, href: `mailto:?subject=${encodeURIComponent(`Join me in ${roomName}`)}&body=${encodeURIComponent(message)}` },
  ]

  return (
    <div className="flex flex-col gap-6">
      {code && (
        <div className="flex flex-col gap-3">
          <FieldLabel>{codeLabel}</FieldLabel>
          <div className="flex items-center justify-between gap-3">
            <CodeDisplay code={code} />
            <button
              type="button"
              onClick={() => {
                void copy(code, 'code')
                toast.success('Code copied')
              }}
              className="flex size-14 shrink-0 items-center justify-center rounded-2xl border border-white/10 bg-raised transition-colors hover:bg-white/15 sm:size-[4.5rem]"
              aria-label="Copy invite code"
            >
              {copied === 'code' ? <Check className="size-5 text-green-400" /> : <Copy className="size-5" />}
            </button>
          </div>
        </div>
      )}

      <div className="flex flex-col gap-3">
        <FieldLabel>{linkLabel}</FieldLabel>
        <div className="flex h-14 items-center gap-3 rounded-2xl border border-white/10 bg-black/30 pr-1.5 pl-4">
          <Link2 className="size-4.5 shrink-0 text-muted-foreground" aria-hidden />
          <span className="min-w-0 flex-1 truncate text-[0.95rem]">{displayLink(url)}</span>
          <button
            type="button"
            onClick={copyLink}
            className={cn(
              'flex h-10 shrink-0 items-center gap-2 rounded-xl px-4 text-sm font-semibold transition-colors',
              copied === 'link' ? 'border border-live/30 bg-live/10 text-green-400' : 'bg-raised hover:bg-white/15',
            )}
          >
            {copied === 'link' ? <Check className="size-4" /> : <Copy className="size-4" />}
            {copied === 'link' ? 'Copied' : 'Copy'}
          </button>
        </div>
      </div>

      <div className="flex flex-col gap-3">
        <p className="text-sm text-muted-foreground">Or share via</p>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {shareTargets.map(({ label, icon: Icon, href }) => (
            <a
              key={label}
              href={href}
              className="flex h-12 items-center justify-center gap-2 rounded-2xl border border-white/10 bg-raised/60 text-sm font-semibold transition-colors hover:bg-raised"
            >
              <Icon className="size-4.5" aria-hidden />
              {label}
            </a>
          ))}
          <button
            type="button"
            onClick={() => setQrOpen(true)}
            className="flex h-12 items-center justify-center gap-2 rounded-2xl border border-white/10 bg-raised/60 text-sm font-semibold transition-colors hover:bg-raised"
          >
            <QrCode className="size-4.5" aria-hidden />
            QR code
          </button>
          <button
            type="button"
            onClick={() => {
              if (typeof navigator.share === 'function') {
                navigator.share({ title: roomName, text: `Listen with me in “${roomName}”`, url }).catch(() => undefined)
              } else void copyLink()
            }}
            className="flex h-12 items-center justify-center gap-2 rounded-2xl border border-white/10 bg-raised/60 text-sm font-semibold transition-colors hover:bg-raised"
          >
            <Share2 className="size-4.5" aria-hidden />
            More
          </button>
        </div>
      </div>
      <QrDialog url={url} open={qrOpen} onOpenChange={setQrOpen} />
    </div>
  )
}
