import { useCallback, useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'

export function useCopy(timeout = 1600) {
  const [copied, setCopied] = useState<string | null>(null)
  const timer = useRef<number | undefined>(undefined)

  useEffect(() => () => window.clearTimeout(timer.current), [])

  const copy = useCallback(
    async (text: string, key = text) => {
      try {
        await navigator.clipboard.writeText(text)
        setCopied(key)
        window.clearTimeout(timer.current)
        timer.current = window.setTimeout(() => setCopied(null), timeout)
      } catch {
        toast.error('Could not copy. Select the text and copy it manually.')
      }
    },
    [timeout],
  )

  return { copied, copy }
}
