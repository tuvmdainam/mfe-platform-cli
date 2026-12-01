import React from 'react'

type PageHeaderProps = {
  title: string
  subtitle?: string
  rightSlot?: React.ReactNode
}

export default function PageHeader({ title, subtitle, rightSlot }: PageHeaderProps) {
  return (
    <header className="mb-5 flex flex-wrap items-start justify-between gap-3">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">{title}</h1>
        {subtitle ? <p className="mt-1 text-sm text-slate-500">{subtitle}</p> : null}
      </div>
      {rightSlot ? <div>{rightSlot}</div> : null}
    </header>
  )
}
