import React from 'react'
import { useNavigate } from 'react-router-dom'
import Badge from '@sth87/shadcn-design-system/badge'
import Button from '@sth87/shadcn-design-system/button'
import Input from '@sth87/shadcn-design-system/input'
import PageHeader from '../components/PageHeader'
import { SHELL_EVENTS } from '../contracts/shell.events'
import { MODULE_SCOPE, MODULE_TITLE } from '../lib/moduleMeta'
import { useShellI18n } from '../hooks/useShellI18n'
import { resolveShellEventBus } from '../services/shellEventBus'

type SampleUser = {
  id: string
  name: string
  role: string
}

const SAMPLE_USERS: SampleUser[] = [
  { id: 'u-001', name: 'Alex Carter', role: 'admin' },
  { id: 'u-002', name: 'Jamie Nguyen', role: 'developer' },
  { id: 'u-003', name: 'Taylor Pham', role: 'viewer' },
]

export default function HomePage() {
  const navigate = useNavigate()
  const eventBus = resolveShellEventBus()
  const { t } = useShellI18n()

  const handleOpenProfile = (userId: string) => {
    navigate(`profile/${userId}`)
  }

  const handleNavigateOrders = () => {
    eventBus.emit(SHELL_EVENTS.NAVIGATE, { path: '/orders' })
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('mfe:shell:navigate', { detail: { path: '/orders' } }))
    }
  }

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-6">
      <PageHeader
        title={MODULE_TITLE}
        subtitle={t(`${MODULE_SCOPE}.home.subtitle`)}
        rightSlot={<Badge>Design System: module package</Badge>}
      />

      <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="text-lg font-semibold text-slate-900">{t(`${MODULE_SCOPE}.home.section.users`)}</h2>
          <div className="w-full max-w-xs">
            <Input placeholder={t(`${MODULE_SCOPE}.home.section.users.search`)} />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-left text-xs uppercase tracking-wide text-slate-500">
                <th className="px-2 py-2">ID</th>
                <th className="px-2 py-2">Name</th>
                <th className="px-2 py-2">Role</th>
                <th className="px-2 py-2 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {SAMPLE_USERS.map((user) => (
                <tr key={user.id} className="border-b border-slate-100">
                  <td className="px-2 py-3 font-medium text-slate-700">{user.id}</td>
                  <td className="px-2 py-3 text-slate-700">{user.name}</td>
                  <td className="px-2 py-3">
                    <Badge>{user.role}</Badge>
                  </td>
                  <td className="px-2 py-3 text-right">
                    <Button onClick={() => handleOpenProfile(user.id)}>
                      {t(`${MODULE_SCOPE}.home.section.users.action`)}
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="mt-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <h2 className="text-lg font-semibold text-slate-900">{t(`${MODULE_SCOPE}.home.section.cross.title`)}</h2>
        <p className="mt-1 text-sm text-slate-600">
          {t(`${MODULE_SCOPE}.home.section.cross.description`)}
        </p>
        <div className="mt-3">
          <Button onClick={handleNavigateOrders}>{t(`${MODULE_SCOPE}.home.section.cross.action`)}</Button>
        </div>
      </section>
    </div>
  )
}
