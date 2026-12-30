import { startTransition, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import type { Section } from '../domain/types.ts'

const KEY = (placeId: string) => `memo.class.${placeId}`

/** The class last looked at in a semester, on this device. */
export function rememberedClass(placeId: string, sections: Section[]): Section | undefined {
  const id = localStorage.getItem(KEY(placeId))
  return sections.find((s) => s.id === id) ?? sections[0]
}

/** One class fills the screen. Swiping is the browser's own scrolling, stopping at each class. */
export function SemesterPager({ placeId, sections, onClass, children }: {
  placeId: string
  sections: Section[]
  onClass?: (section: Section) => void
  children: (section: Section) => ReactNode
}) {
  const [current, setCurrent] = useState(() => rememberedClass(placeId, sections)?.id)
  const pager = useRef<HTMLDivElement>(null)
  const pills = useRef<HTMLDivElement>(null)
  /** Where a tap is scrolling to. Classes passed on the way don't count. */
  const heading = useRef<number | null>(null)
  const index = Math.max(0, sections.findIndex((s) => s.id === current))
  const section = sections[index]

  // The class on screen comes first, and the rest right after, so a full semester opens fast.
  const [showAll, setShowAll] = useState(false)
  useEffect(() => startTransition(() => setShowAll(true)), [])

  const latest = useRef(index)
  latest.current = index

  // Keep the class in view when the screen turns or classes are added or moved.
  useLayoutEffect(() => {
    const el = pager.current
    if (!el) return
    const align = () => {
      heading.current = null
      el.scrollLeft = latest.current * el.clientWidth
    }
    align()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(align)
    observer.observe(el)
    return () => observer.disconnect()
  }, [sections.map((s) => s.id).join()])

  useEffect(() => {
    if (!section) return
    localStorage.setItem(KEY(placeId), section.id)
    onClass?.(section)
    const row = pills.current
    const pill = row?.children[index] as HTMLElement | undefined
    if (row && pill) row.scrollLeft = pill.offsetLeft - (row.clientWidth - pill.offsetWidth) / 2
  }, [placeId, section?.id, index])

  const go = (to: number) => {
    const el = pager.current
    if (!el || !sections[to]) return
    setCurrent(sections[to].id)
    heading.current = to
    const calm = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    el.scrollTo?.({ left: to * el.clientWidth, behavior: calm ? 'auto' : 'smooth' })
  }

  const onScroll = () => {
    const el = pager.current!
    if (!el.clientWidth) return
    const at = el.scrollLeft / el.clientWidth
    const nearest = Math.round(at)
    if (heading.current !== null) {
      if (Math.abs(at - heading.current) < 0.02) heading.current = null
      return
    }
    if (nearest !== index && sections[nearest]) setCurrent(sections[nearest].id)
  }

  const onKeyDown = (event: KeyboardEvent) => {
    const to = event.key === 'ArrowRight' ? index + 1 : event.key === 'ArrowLeft' ? index - 1 : -1
    if (!sections[to]) return
    event.preventDefault()
    go(to)
    ;(pills.current?.children[to] as HTMLElement | undefined)?.focus()
  }

  return (
    <>
      <div ref={pills} className="pills" role="group" aria-label="Classes" onKeyDown={onKeyDown}>
        {sections.map((s, i) => (
          <button
            key={s.id}
            aria-pressed={i === index}
            style={{ '--c': `var(--class-${s.color}-strong)`, '--tint': `var(--class-${s.color}-tint)` } as React.CSSProperties}
            onClick={() => go(i)}
          >
            {s.name}
          </button>
        ))}
      </div>
      <div
        ref={pager}
        className="pager"
        onScroll={onScroll}
        onTouchStart={() => {
          heading.current = null
        }}
      >
        {sections.map((s, i) => (
          <section key={s.id} aria-label={s.name} className="pager-page" inert={i !== index}>
            {(showAll || i === index) && children(s)}
          </section>
        ))}
      </div>
    </>
  )
}
