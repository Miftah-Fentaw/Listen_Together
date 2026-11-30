import { lazy, Suspense } from 'react'
import { Navigate, Outlet, ScrollRestoration, useParams } from 'react-router'
import { RoomSkeleton } from '@/components/rooms/RoomExitScreen'
import { RoomSessionHost } from '@/features/session/RoomSession'

// The room bundles drag-and-drop and the room UI: load it on demand.
const RoomPage = lazy(() => import('./RoomPage'))

export function RootLayout() {
  return (
    <>
      {/* Fresh page loads all share the key "default"; key those by path instead. */}
      <ScrollRestoration getKey={(location) => (location.key === 'default' ? location.pathname : location.key)} />
      <Outlet />
      {/* Keeps the active room (and its player) alive across pages. */}
      <RoomSessionHost />
    </>
  )
}

export function LazyRoomPage() {
  const { slug } = useParams()
  return (
    <Suspense fallback={<RoomSkeleton />}>
      <RoomPage key={slug} />
    </Suspense>
  )
}

/** Old /room/:slug links. */
export function LegacyRoomRedirect() {
  const { slug } = useParams()
  return <Navigate to={`/r/${slug}`} replace />
}
