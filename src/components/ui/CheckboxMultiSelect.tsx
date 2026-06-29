import { ChevronDown } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

interface CheckboxMultiSelectProps {
  label?: string
  options: { value: string; label: string }[]
  selectedIds: string[]
  onChange: (ids: string[]) => void
  placeholder?: string
  emptyMessage?: string
}

export function CheckboxMultiSelect({
  label,
  options,
  selectedIds,
  onChange,
  placeholder = 'Select options',
  emptyMessage = 'No options available',
}: CheckboxMultiSelectProps) {
  const [open, setOpen] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)
  const selectAllRef = useRef<HTMLInputElement>(null)

  const allSelected =
    options.length > 0 &&
    options.every((option) => selectedIds.includes(option.value))
  const someSelected = selectedIds.length > 0 && !allSelected

  useEffect(() => {
    if (selectAllRef.current) {
      selectAllRef.current.indeterminate = someSelected
    }
  }, [someSelected])

  useEffect(() => {
    const handleClick = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClick)
    return () => document.removeEventListener('mousedown', handleClick)
  }, [])

  const handleSelectAll = () => {
    if (allSelected) {
      onChange([])
      return
    }
    onChange(options.map((option) => option.value))
  }

  const toggleOption = (value: string) => {
    onChange(
      selectedIds.includes(value)
        ? selectedIds.filter((id) => id !== value)
        : [...selectedIds, value],
    )
  }

  const triggerLabel = (() => {
    if (selectedIds.length === 0) return placeholder
    if (selectedIds.length === 1) {
      return (
        options.find((option) => option.value === selectedIds[0])?.label ??
        placeholder
      )
    }
    return `${selectedIds.length} selected`
  })()

  return (
    <div ref={containerRef}>
      {label && (
        <span className='block text-sm font-medium text-text-secondary mb-2'>
          {label}
        </span>
      )}
      <div className='relative'>
        <button
          type='button'
          onClick={() => setOpen((value) => !value)}
          aria-expanded={open}
          aria-haspopup='listbox'
          className={`w-full px-4 pr-10 py-2.5 bg-background border border-border rounded-lg text-left text-sm transition-all duration-200 hover:border-primary/60 focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 ${
            selectedIds.length === 0 ? 'text-text-secondary/70' : 'text-text'
          }`}
        >
          {triggerLabel}
        </button>
        <ChevronDown
          size={16}
          className={`absolute right-3 top-1/2 -translate-y-1/2 text-text-secondary pointer-events-none transition-transform ${
            open ? 'rotate-180' : ''
          }`}
          aria-hidden
        />

        {open && (
          <div className='absolute z-50 w-full mt-1 bg-card border border-border rounded-lg shadow-xl overflow-hidden'>
            {options.length === 0 ? (
              <p className='px-4 py-3 text-sm text-text-secondary'>
                {emptyMessage}
              </p>
            ) : (
              <div className='max-h-60 overflow-y-auto py-2' role='listbox'>
                <label className='flex items-center gap-3 cursor-pointer px-4 py-2 hover:bg-white/[0.03]'>
                  <input
                    ref={selectAllRef}
                    type='checkbox'
                    checked={allSelected}
                    onChange={handleSelectAll}
                    className='w-5 h-5 rounded accent-primary'
                    aria-label='Select all'
                  />
                  <span className='text-sm text-text-secondary'>
                    Select all
                  </span>
                </label>
                <div className='border-t border-border/60 mt-1 pt-1'>
                  {options.map((option) => (
                    <label
                      key={option.value}
                      className='flex items-center gap-3 cursor-pointer px-4 py-2 hover:bg-white/[0.03]'
                    >
                      <input
                        type='checkbox'
                        checked={selectedIds.includes(option.value)}
                        onChange={() => toggleOption(option.value)}
                        className='w-5 h-5 rounded accent-primary'
                      />
                      <span className='text-sm text-text'>{option.label}</span>
                    </label>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
