import type { ReactNode } from 'react'
import type { Section, Task } from '../domain/types.ts'
import { useCardDrag } from './useCardDrag.ts'

export type StartDrag = ReturnType<typeof useCardDrag>['onPointerDown']

/** Every class side by side. */
export function DesktopColumns({ sections, countOpen, onMove, children }: {
  sections: Section[]
  countOpen: (section: Section) => number
  onMove: (task: Task, sectionId: string) => void
  children: (section: Section, startDrag: StartDrag) => ReactNode
}) {
  const { drag, onPointerDown } = useCardDrag(onMove)
  return (
    <div className={drag ? 'columns dragging' : 'columns'}>
      {sections.map((s) => (
        <section key={s.id} aria-label={s.name} data-class={s.id} className={drag?.over === s.id ? 'column over' : 'column'}>
          <div className="column-title" style={{ background: `var(--class-${s.color}-tint)`, color: `var(--class-${s.color}-strong)` }}>
            <h2>{s.name}</h2>
            <span aria-label={`${countOpen(s)} open`}>{countOpen(s)}</span>
          </div>
          <div className="column-body">{children(s, onPointerDown)}</div>
        </section>
      ))}
      {drag && (
        <div className="drag-card" style={{ transform: `translate(${drag.x + 8}px, ${drag.y + 8}px)` }}>{drag.task.title}</div>
      )}
    </div>
  )
}
