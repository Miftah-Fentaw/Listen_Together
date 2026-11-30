import { Outlet } from 'react-router'
import { BackendNotice } from './BackendNotice'
import { SiteFooter } from './SiteFooter'
import { SiteHeader } from './SiteHeader'

export function MarketingLayout() {
  return (
    <div className="flex min-h-dvh flex-col">
      <SiteHeader />
      <BackendNotice />
      <main className="flex-1">
        <Outlet />
      </main>
      <SiteFooter />
    </div>
  )
}
