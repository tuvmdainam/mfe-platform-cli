import React from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import Badge from '@sth87/shadcn-design-system/badge'
import Button from '@sth87/shadcn-design-system/button'
import PageHeader from '../components/PageHeader'

export default function DetailPage() {
  const navigate = useNavigate()
  const { id } = useParams<{ id?: string }>()

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-6">
      <PageHeader title="Profile Detail" subtitle={`Route param id = ${id || 'unknown'}`} />

      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <p className="text-sm text-slate-700">
          This page demonstrates a hardcoded internal route in module code:
          <code className="mx-1 rounded bg-slate-100 px-1.5 py-0.5">profile/:id</code>
        </p>
        <div className="mt-4 flex items-center gap-3">
          <Badge>User ID: {id || 'unknown'}</Badge>
          <Button onClick={() => navigate('..')}>Back</Button>
        </div>
      </div>
    </div>
  )
}
