import React from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import PageHeader from '../components/PageHeader'

export default function DetailPage() {
  const navigate = useNavigate()
  const { id } = useParams()

  return (
    <div className="module-page">
      <PageHeader title="Profile Detail" subtitle={`Route param id = ${id || 'unknown'}`} />

      <div className="module-card">
        <p>
          This page demonstrates a hardcoded internal route in module code:
          <code> profile/:id </code>
        </p>
        <button type="button" className="module-button" onClick={() => navigate('..')}>
          Back
        </button>
      </div>
    </div>
  )
}
