import { createBrowserRouter } from 'react-router'
import { AppShell } from '@/components/layout/AppShell'
import { CreateRoomPage } from './routes/CreateRoomPage'
import { ExplorePage } from './routes/ExplorePage'
import { JoinPage } from './routes/JoinPage'
import { LandingPage } from './routes/LandingPage'
import { MyRoomsPage } from './routes/MyRoomsPage'
import { NotFoundPage } from './routes/NotFoundPage'
import { RoomReadyPage } from './routes/RoomReadyPage'
import { LazyRoomPage, LegacyRoomRedirect, RootLayout } from './routes/RootLayout'
import { RouteError } from './routes/RouteError'

export const router = createBrowserRouter([
  {
    element: <RootLayout />,
    errorElement: <RouteError />,
    children: [
      {
        element: <AppShell />,
        children: [
          { index: true, element: <LandingPage /> },
          { path: 'explore', element: <ExplorePage /> },
          { path: 'create', element: <CreateRoomPage /> },
          { path: 'join', element: <JoinPage /> },
          { path: 'j/:code', element: <JoinPage /> },
          { path: 'join/:code', element: <JoinPage /> },
          { path: 'rooms', element: <MyRoomsPage /> },
          { path: 'r/:slug/ready', element: <RoomReadyPage /> },
          { path: 'r/:slug', element: <LazyRoomPage /> },
          { path: '*', element: <NotFoundPage /> },
        ],
      },
      { path: 'room/:slug', element: <LegacyRoomRedirect /> },
    ],
  },
])
