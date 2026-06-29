import { Calendar, ChevronLeft, ChevronRight } from 'lucide-react'
import { useEffect, useId, useMemo, useRef, useState } from 'react'

interface DateTimeParts {
  year: number
  month: number
  day: number
  hour: number
  minute: number
}

interface DateTimePickerProps {
  label?: string
  value: string
  onChange: (value: string) => void
  placeholder?: string
  id?: string
}

const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'] as const

function pad2(n: number): string {
  return String(n).padStart(2, '0')
}

function parseDateTimeLocal(value: string): DateTimeParts | null {
  if (!value) return null
  const [datePart, timePart = '00:00'] = value.split('T')
  const [year, month, day] = datePart.split('-').map(Number)
  const [hour, minute] = timePart.split(':').map(Number)
  if (
    !Number.isFinite(year) ||
    !Number.isFinite(month) ||
    !Number.isFinite(day) ||
    !Number.isFinite(hour) ||
    !Number.isFinite(minute)
  ) {
    return null
  }
  return { year, month, day, hour, minute }
}

function toDateTimeLocal(parts: DateTimeParts): string {
  return `${parts.year}-${pad2(parts.month)}-${pad2(parts.day)}T${pad2(parts.hour)}:${pad2(parts.minute)}`
}

type AmPm = 'AM' | 'PM'

function to12Hour(hour24: number): { hour12: number; period: AmPm } {
  if (hour24 === 0) return { hour12: 12, period: 'AM' }
  if (hour24 < 12) return { hour12: hour24, period: 'AM' }
  if (hour24 === 12) return { hour12: 12, period: 'PM' }
  return { hour12: hour24 - 12, period: 'PM' }
}

function to24Hour(hour12: number, period: AmPm): number {
  if (period === 'AM') return hour12 === 12 ? 0 : hour12
  return hour12 === 12 ? 12 : hour12 + 12
}

function formatDisplay(value: string): string {
  const parts = parseDateTimeLocal(value)
  if (!parts) return ''
  const date = new Date(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute)
  return date.toLocaleString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  })
}

function getCalendarDays(year: number, month: number): (number | null)[] {
  const firstWeekday = new Date(year, month - 1, 1).getDay()
  const daysInMonth = new Date(year, month, 0).getDate()
  const days: (number | null)[] = Array.from({ length: firstWeekday }, () => null)
  for (let day = 1; day <= daysInMonth; day += 1) {
    days.push(day)
  }
  while (days.length % 7 !== 0) {
    days.push(null)
  }
  return days
}

function defaultParts(): DateTimeParts {
  const now = new Date()
  return {
    year: now.getFullYear(),
    month: now.getMonth() + 1,
    day: now.getDate(),
    hour: 0,
    minute: 0,
  }
}

export function DateTimePicker({
  label,
  value,
  onChange,
  placeholder = 'Select date & time',
  id: idProp,
}: DateTimePickerProps) {
  const generatedId = useId()
  const inputId = idProp ?? generatedId
  const containerRef = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(false)

  const parsed = parseDateTimeLocal(value)
  const [viewYear, setViewYear] = useState(parsed?.year ?? new Date().getFullYear())
  const [viewMonth, setViewMonth] = useState(parsed?.month ?? new Date().getMonth() + 1)

  const syncViewToValue = () => {
    const parts = parseDateTimeLocal(value)
    if (parts) {
      setViewYear(parts.year)
      setViewMonth(parts.month)
      return
    }
    const now = new Date()
    setViewYear(now.getFullYear())
    setViewMonth(now.getMonth() + 1)
  }

  const toggleOpen = () => {
    if (open) {
      setOpen(false)
      return
    }
    syncViewToValue()
    setOpen(true)
  }

  useEffect(() => {
    const handleClick = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false)
      }
    }
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }
    if (open) {
      document.addEventListener('mousedown', handleClick)
      document.addEventListener('keydown', handleEscape)
    }
    return () => {
      document.removeEventListener('mousedown', handleClick)
      document.removeEventListener('keydown', handleEscape)
    }
  }, [open])

  const calendarDays = useMemo(
    () => getCalendarDays(viewYear, viewMonth),
    [viewYear, viewMonth],
  )

  const monthLabel = useMemo(
    () =>
      new Date(viewYear, viewMonth - 1, 1).toLocaleString('en-GB', {
        month: 'long',
        year: 'numeric',
      }),
    [viewYear, viewMonth],
  )

  const selectedParts = parsed ?? defaultParts()
  const displayValue = formatDisplay(value)

  const updateParts = (next: Partial<DateTimeParts>) => {
    const merged = { ...selectedParts, ...next }
    onChange(toDateTimeLocal(merged))
  }

  const goToPreviousMonth = () => {
    if (viewMonth === 1) {
      setViewYear((y) => y - 1)
      setViewMonth(12)
      return
    }
    setViewMonth((m) => m - 1)
  }

  const goToNextMonth = () => {
    if (viewMonth === 12) {
      setViewYear((y) => y + 1)
      setViewMonth(1)
      return
    }
    setViewMonth((m) => m + 1)
  }

  const isSelectedDay = (day: number) =>
    parsed?.year === viewYear && parsed?.month === viewMonth && parsed?.day === day

  const isToday = (day: number) => {
    const today = new Date()
    return (
      today.getFullYear() === viewYear &&
      today.getMonth() + 1 === viewMonth &&
      today.getDate() === day
    )
  }

  const { hour12, period } = to12Hour(selectedParts.hour)

  const hourOptions = Array.from({ length: 12 }, (_, index) => {
    const hour = index + 1
    return { value: String(hour), label: String(hour) }
  })

  const minuteOptions = Array.from({ length: 60 }, (_, minute) => ({
    value: String(minute),
    label: pad2(minute),
  }))

  const periodOptions: { value: AmPm; label: AmPm }[] = [
    { value: 'AM', label: 'AM' },
    { value: 'PM', label: 'PM' },
  ]

  return (
    <div ref={containerRef}>
      {label ? (
        <label htmlFor={inputId} className="block text-base font-semibold text-text mb-2">
          {label}
        </label>
      ) : null}
      <button
        id={inputId}
        type="button"
        onClick={toggleOpen}
        aria-expanded={open}
        aria-haspopup="dialog"
        className={`relative w-full pl-10 pr-4 py-3 bg-card border rounded-lg text-left transition-all duration-200 focus:outline-none focus:ring-1 focus:ring-primary/30 ${
          open
            ? 'border-primary ring-1 ring-primary/30'
            : 'border-primary/30 hover:border-primary/60'
        }`}
      >
        <Calendar
          size={18}
          className="absolute left-3 top-1/2 -translate-y-1/2 text-primary pointer-events-none"
          aria-hidden
        />
        {displayValue ? (
          <span className="text-gray-300">{displayValue}</span>
        ) : (
          <span className="text-text-secondary">{placeholder}</span>
        )}
      </button>

      {open ? (
        <div
          role="dialog"
          aria-label={label ? `${label} calendar` : 'Date and time picker'}
          className="mt-2 p-4 rounded-lg border border-border bg-background shadow-xl shadow-black/40"
        >
          <div className="flex items-center justify-between mb-4">
            <button
              type="button"
              onClick={goToPreviousMonth}
              className="p-1.5 rounded-lg text-text-secondary hover:text-primary hover:bg-primary/10 transition-colors"
              aria-label="Previous month"
            >
              <ChevronLeft size={18} />
            </button>
            <span className="text-sm font-semibold text-text">{monthLabel}</span>
            <button
              type="button"
              onClick={goToNextMonth}
              className="p-1.5 rounded-lg text-text-secondary hover:text-primary hover:bg-primary/10 transition-colors"
              aria-label="Next month"
            >
              <ChevronRight size={18} />
            </button>
          </div>

          <div className="grid grid-cols-7 gap-1 mb-2">
            {WEEKDAYS.map((day) => (
              <div
                key={day}
                className="text-center text-xs font-medium text-text-secondary py-1"
              >
                {day}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1 mb-4">
            {calendarDays.map((day, index) => {
              if (day === null) {
                return <div key={`empty-${index}`} className="h-9" aria-hidden />
              }

              const selected = isSelectedDay(day)
              const today = isToday(day)

              return (
                <button
                  key={day}
                  type="button"
                  onClick={() => updateParts({ year: viewYear, month: viewMonth, day })}
                  className={`h-9 rounded-lg text-sm font-medium transition-colors ${
                    selected
                      ? 'bg-primary text-white shadow-md shadow-primary/30'
                      : today
                        ? 'text-primary border border-primary/40 hover:bg-primary/10'
                        : 'text-text hover:bg-primary/10 hover:text-primary'
                  }`}
                  aria-pressed={selected}
                  aria-label={`${day} ${monthLabel}`}
                >
                  {day}
                </button>
              )
            })}
          </div>

          <div className="flex items-center gap-3 pt-3 border-t border-border">
            <span className="text-sm font-medium text-text-secondary shrink-0">Time</span>
            <div className="flex items-center gap-2 flex-1 min-w-0">
              <select
                aria-label="Hour"
                value={String(hour12)}
                onChange={(e) =>
                  updateParts({ hour: to24Hour(Number(e.target.value), period) })
                }
                className="flex-1 min-w-0 px-3 py-2 bg-card border border-border rounded-lg text-text text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary/30"
              >
                {hourOptions.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
              <span className="text-text-secondary font-medium">:</span>
              <select
                aria-label="Minute"
                value={String(selectedParts.minute)}
                onChange={(e) => updateParts({ minute: Number(e.target.value) })}
                className="flex-1 min-w-0 px-3 py-2 bg-card border border-border rounded-lg text-text text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary/30"
              >
                {minuteOptions.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
              <select
                aria-label="AM or PM"
                value={period}
                onChange={(e) =>
                  updateParts({ hour: to24Hour(hour12, e.target.value as AmPm) })
                }
                className="shrink-0 px-3 py-2 bg-card border border-border rounded-lg text-text text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary/30"
              >
                {periodOptions.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  )
}
