import { useEffect, useRef } from 'react'

// Some browsers add seconds.
const LENGTH = { date: 10, time: 5, 'datetime-local': 16 }

/**
 * A native date or time field. It passes on only complete values: browsers report an
 * empty one while a new date is half typed, and that must not erase the old date.
 */
export function WhenInput({ type, label, value, bare, onChange }: {
  type: keyof typeof LENGTH
  label: string
  value: string | null
  /** Without the visible label, which screen readers still get. */
  bare?: boolean
  onChange: (value: string) => void
}) {
  const ref = useRef<HTMLInputElement>(null)
  const show = () => {
    if (ref.current && ref.current.value !== (value ?? '')) ref.current.value = value ?? ''
  }
  useEffect(() => {
    if (document.activeElement !== ref.current) show()
  }, [value])
  const input = (
    <input
      ref={ref}
      type={type}
      aria-label={bare ? label : undefined}
      defaultValue={value ?? ''}
      onChange={(e) => e.target.value && e.target.value !== value && onChange(e.target.value.slice(0, LENGTH[type]))}
      onBlur={show}
    />
  )
  if (bare) return input
  return (
    <label className="field">
      <span>{label}</span>
      {input}
    </label>
  )
}
