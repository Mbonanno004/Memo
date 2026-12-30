import { useEffect, useRef } from 'react'

/**
 * A native date or time field. It passes on only complete values: browsers report an
 * empty one while a new date is half typed, and that must not erase the old date.
 */
export function WhenInput({ type, label, value, onChange }: {
  type: 'date' | 'time'
  label: string
  value: string | null
  onChange: (value: string) => void
}) {
  const ref = useRef<HTMLInputElement>(null)
  const show = () => {
    if (ref.current && ref.current.value !== (value ?? '')) ref.current.value = value ?? ''
  }
  useEffect(() => {
    if (document.activeElement !== ref.current) show()
  }, [value])
  return (
    <label className="field">
      <span>{label}</span>
      <input
        ref={ref}
        type={type}
        defaultValue={value ?? ''}
        onChange={(e) => e.target.value && e.target.value !== value && onChange(e.target.value.slice(0, 10))}
        onBlur={show}
      />
    </label>
  )
}
