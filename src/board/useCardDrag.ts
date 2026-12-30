import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import type { Task } from '../domain/types.ts'

const THRESHOLD = 6
const EDGE = 48

export interface Drag {
  task: Task
  x: number
  y: number
  /** The class under the pointer. */
  over: string | null
}

const classAt = (x: number, y: number) =>
  document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-class]')?.dataset.class ?? null

/** Dragging cards with a mouse or pen. Touch keeps scrolling, and uses the card's menu to move. */
export function useCardDrag(onDrop: (task: Task, sectionId: string) => void) {
  const [drag, setDrag] = useState<Drag | null>(null)
  const drop = useRef(onDrop)
  drop.current = onDrop
  const stop = useRef<(() => void) | null>(null)
  useEffect(() => () => stop.current?.(), [])

  const onPointerDown = (event: ReactPointerEvent, task: Task) => {
    if (event.button !== 0 || event.pointerType === 'touch') return
    if ((event.target as Element).closest('button, select')) return
    const from = { x: event.clientX, y: event.clientY }
    let latest: Drag | null = null

    const move = (e: PointerEvent) => {
      if (!latest && Math.hypot(e.clientX - from.x, e.clientY - from.y) < THRESHOLD) return
      latest = { task, x: e.clientX, y: e.clientY, over: classAt(e.clientX, e.clientY) }
      setDrag(latest)
      const columns = document.querySelector('.columns')
      const box = columns?.getBoundingClientRect()
      if (columns && box) columns.scrollLeft += e.clientX > box.right - EDGE ? 14 : e.clientX < box.left + EDGE ? -14 : 0
    }
    // The browser still sends a click after a drag, which would open the task.
    const swallowClick = () => {
      const swallow = (e: MouseEvent) => {
        e.preventDefault()
        e.stopPropagation()
      }
      window.addEventListener('click', swallow, { capture: true, once: true })
      setTimeout(() => window.removeEventListener('click', swallow, { capture: true }), 0)
    }
    const end = () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', end)
      window.removeEventListener('keydown', key, { capture: true })
      stop.current = null
      setDrag(null)
    }
    const up = () => {
      if (latest) swallowClick()
      if (latest?.over && latest.over !== task.section_id) drop.current(task, latest.over)
      end()
    }
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || !latest) return
      e.preventDefault()
      end()
      window.addEventListener('pointerup', swallowClick, { once: true })
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', end)
    window.addEventListener('keydown', key, { capture: true })
    stop.current = end
  }

  return { drag, onPointerDown }
}
