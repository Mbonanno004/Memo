import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { MenuIcon } from './icons.tsx'
import { useWide } from './useWide.ts'

export function Page({ title, actions, children, className = '' }: {
  title: string
  actions?: ReactNode
  children: ReactNode
  className?: string
}) {
  const wide = useWide()
  return (
    <main className={`page ${className}`}>
      <header className="page-header">
        {!wide && (
          <Link to="/all" aria-label="All lists" className="icon-button">
            <MenuIcon size={24} />
          </Link>
        )}
        <h1>{title}</h1>
        <div className="page-actions">{actions}</div>
      </header>
      {children}
    </main>
  )
}
