import { useEffect, useRef, useState } from 'react'
import { ChevronDown, Calendar } from 'lucide-react'

type CustomerDateRangePreset = '15d' | '30d' | 'all'

const OPTIONS: { value: CustomerDateRangePreset; label: string }[] = [
  { value: '15d', label: 'Last 15 Days' },
  { value: '30d', label: 'Last 30 Days' },
  { value: 'all', label: 'All Time' },
]

export default function DateRangeDropdown({
  value,
  onChange,
}: {
  value: CustomerDateRangePreset
  onChange: (v: CustomerDateRangePreset) => void
}) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (!ref.current) return
      if (!ref.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('click', handleClickOutside)
    return () => document.removeEventListener('click', handleClickOutside)
  }, [])

  const label = OPTIONS.find((o) => o.value === value)?.label ?? 'Select range'

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-card text-white border border-border text-sm"
        onClick={() => setOpen((s) => !s)}
        aria-expanded={open}
      >
        <Calendar size={14} className="text-primary" />
        <span>{label}</span>
        <ChevronDown size={14} />
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-56 rounded-xl border border-border bg-card shadow-xl z-40">
          <div className="p-2">
            {OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => {
                  onChange(opt.value)
                  setOpen(false)
                }}
                className={`w-full text-left rounded-md px-3 py-2 text-sm transition-colors ${value === opt.value ? 'bg-primary/10' : 'hover:bg-primary/5'}`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
