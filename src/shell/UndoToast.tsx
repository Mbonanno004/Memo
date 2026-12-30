import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { Undo } from '../data/actions.ts'

const SHOW_FOR = 6000

interface Toast {
  showUndo(message: string, undo: Undo): void
}
const ToastContext = createContext<Toast | null>(null)

export function useToast(): Toast {
  const toast = useContext(ToastContext)
  if (!toast) throw new Error('no toast')
  return toast
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [current, setCurrent] = useState<{ message: string; undo: Undo } | null>(null)
  const showUndo = useCallback((message: string, undo: Undo) => setCurrent({ message, undo }), [])
  const toast = useMemo(() => ({ showUndo }), [showUndo])
  useEffect(() => {
    if (!current) return
    const timer = setTimeout(() => setCurrent(null), SHOW_FOR)
    return () => clearTimeout(timer)
  }, [current])
  return (
    <ToastContext value={toast}>
      {children}
      <div className="toast-space" role="status">
        {current && (
          <div className="toast">
            <span>{current.message}</span>
            <button
              onClick={() => {
                void current.undo()
                setCurrent(null)
              }}
            >
              Undo
            </button>
          </div>
        )}
      </div>
    </ToastContext>
  )
}
