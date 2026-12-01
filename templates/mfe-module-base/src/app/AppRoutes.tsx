import { Navigate, useRoutes } from 'react-router-dom'
import DetailPage from '../pages/DetailPage'
import HomePage from '../pages/HomePage'
import { MODULE_SCOPE } from '../lib/moduleMeta'

export default function AppRoutes({ hostedByShell = false }: { hostedByShell?: boolean }) {
  const routes = [
    { index: true, element: <HomePage /> },
    { path: 'profile/:id', element: <DetailPage /> },
  ]
  return useRoutes(hostedByShell ? routes : [
    { path: '/' + MODULE_SCOPE, children: routes },
    { path: '*', element: <Navigate to={'/' + MODULE_SCOPE} replace /> },
  ])
}
