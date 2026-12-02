import { useEffect } from 'react'
import { APP_NAME, BRAND_NAME, SITE_URL } from '@/lib/constants'

export interface PageSeoOptions {
  /** Page title; omit to use the default VibeShare — Listen Together title. */
  title?: string
  description: string
  /** Route path starting with '/' for canonical and og:url. */
  path?: string
  /** Set true on private, transient, or non-public routes. */
  noindex?: boolean
}

const DEFAULT_TITLE = `${BRAND_NAME} — ${APP_NAME} | Real-Time Social Music Rooms`

function upsertMeta(selector: string, attrs: Record<string, string>, content: string) {
  let el = document.head.querySelector<HTMLMetaElement>(selector)
  if (!el) {
    el = document.createElement('meta')
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v)
    document.head.appendChild(el)
  }
  el.setAttribute('content', content)
}

function upsertCanonical(href: string) {
  let el = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]')
  if (!el) {
    el = document.createElement('link')
    el.setAttribute('rel', 'canonical')
    document.head.appendChild(el)
  }
  el.setAttribute('href', href)
}

/** Updates document title, meta description, robots, canonical, and social tags per route. */
export function usePageSeo({ title, description, path = '/', noindex = false }: PageSeoOptions) {
  useEffect(() => {
    const fullTitle = title ? `${title} · ${BRAND_NAME}` : DEFAULT_TITLE
    const canonicalUrl = `${SITE_URL}${path.startsWith('/') ? path : `/${path}`}`

    document.title = fullTitle
    upsertCanonical(canonicalUrl)
    upsertMeta('meta[name="description"]', { name: 'description' }, description)
    upsertMeta('meta[name="robots"]', { name: 'robots' }, noindex ? 'noindex, nofollow' : 'index, follow')
    upsertMeta('meta[property="og:title"]', { property: 'og:title' }, fullTitle)
    upsertMeta('meta[property="og:description"]', { property: 'og:description' }, description)
    upsertMeta('meta[property="og:url"]', { property: 'og:url' }, canonicalUrl)
    upsertMeta('meta[name="twitter:title"]', { name: 'twitter:title' }, fullTitle)
    upsertMeta('meta[name="twitter:description"]', { name: 'twitter:description' }, description)
  }, [title, description, path, noindex])
}
