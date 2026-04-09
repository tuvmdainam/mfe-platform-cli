import React from 'react'

export default function PageHeader({ title, subtitle }) {
  return (
    <header className="module-header">
      <h1>{title}</h1>
      {subtitle ? <p>{subtitle}</p> : null}
    </header>
  )
}
