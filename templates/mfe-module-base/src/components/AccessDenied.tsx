import React from 'react'
import { useShellI18n } from '../hooks/useShellI18n'

type AccessDeniedProps = {
  scope: string
}

export default function AccessDenied({ scope }: AccessDeniedProps) {
  const { t } = useShellI18n()

  return (
    <div className="flex min-h-screen items-center justify-center px-4">
      <div className="w-full max-w-lg rounded-xl border border-rose-100 bg-white p-8 text-center shadow-sm">
        <p className="text-sm font-semibold uppercase tracking-wider text-rose-500">403</p>
        <h2 className="mt-2 text-2xl font-semibold text-slate-900">{t(`${scope}.error.403.title`)}</h2>
        <p className="mt-2 text-sm text-slate-600">
          {t(`${scope}.error.403.description`, { scope })}
        </p>
      </div>
    </div>
  )
}
