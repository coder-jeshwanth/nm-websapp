import { useCallback, useMemo, useState } from 'react'
import { Check, Edit2, Tag, Trash2 } from 'lucide-react'
import { Breadcrumb } from '@/components/ui/Breadcrumb'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { ConfirmModal } from '@/components/ui/ConfirmModal'
import { DateTimePicker } from '@/components/ui/DateTimePicker'
import { EmptyState } from '@/components/ui/EmptyState'
import { Input } from '@/components/ui/Input'
import { PageSearchInput } from '@/components/ui/PageSearchInput'
import { Modal } from '@/components/ui/Modal'
import { Pagination } from '@/components/ui/Pagination'
import { FunnelSortSelect } from '@/components/ui/FunnelSortSelect'
import { PageSkeleton } from '@/components/ui/Skeleton'
import { Switch } from '@/components/ui/Switch'
import { useAsyncList } from '@/hooks/useAsyncList'
import { useDeepLinkRecord } from '@/hooks/useDeepLinkRecord'
import { usePagination } from '@/hooks/usePagination'
import { useToast } from '@/hooks/useToast'
import { couponService } from '@/services/couponService'
import type { Coupon, DiscountType } from '@/types'

type SortOption = 'newest' | 'oldest' | 'code-asc' | 'code-desc' | 'discount-desc' | 'discount-asc'

type CouponForm = Omit<Coupon, 'id' | 'usageCount'>

const emptyCoupon: CouponForm = {
  code: '',
  discountType: 'percentage',
  discountValue: 0,
  minimumOrder: 0,
  maxDiscountAmount: 0,
  maxUsage: 0,
  startDate: '',
  endDate: '',
  status: 'active',
}

const pageActionButtonClass =
  'px-4 py-2 bg-primary text-white rounded-lg shrink-0'

const emeraldButtonClass =
  'bg-emerald-500 hover:bg-emerald-600 text-white shadow-lg shadow-emerald-500/20 border-0'

function todayIso(): string {
  return new Date().toISOString().slice(0, 10)
}

function isCouponExpired(coupon: Coupon): boolean {
  return coupon.endDate < todayIso()
}

function isCouponActive(coupon: Coupon): boolean {
  const today = todayIso()
  return coupon.status === 'active' && coupon.startDate <= today && coupon.endDate >= today
}

function computeStats(items: Coupon[]) {
  return {
    total: items.length,
    active: items.filter(isCouponActive).length,
    expired: items.filter(isCouponExpired).length,
  }
}

function sortCoupons(items: Coupon[], sort: SortOption): Coupon[] {
  const sorted = [...items]
  switch (sort) {
    case 'oldest':
      return sorted.sort((a, b) => a.startDate.localeCompare(b.startDate))
    case 'code-asc':
      return sorted.sort((a, b) => a.code.localeCompare(b.code))
    case 'code-desc':
      return sorted.sort((a, b) => b.code.localeCompare(a.code))
    case 'discount-asc':
      return sorted.sort((a, b) => a.discountValue - b.discountValue)
    case 'discount-desc':
      return sorted.sort((a, b) => b.discountValue - a.discountValue)
    case 'newest':
    default:
      return sorted.sort((a, b) => b.startDate.localeCompare(a.startDate))
  }
}

function formatExpiryDate(value: string): string {
  if (!value) return '—'
  const normalized = value.includes('T') ? value : `${value}T00:00:00`
  const date = new Date(normalized)
  const day = String(date.getDate()).padStart(2, '0')
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const year = date.getFullYear()
  return `${day}/${month}/${year}`
}

function formatDiscountType(type: DiscountType): string {
  return type === 'fixed' ? 'Flat' : 'PERCENTAGE'
}

function formatDiscountValue(coupon: Coupon): string {
  return coupon.discountType === 'fixed'
    ? `₹${coupon.discountValue}`
    : `${coupon.discountValue}%`
}

function formatMinOrder(value?: number): string {
  if (value == null || value <= 0) return '—'
  return `₹${value}`
}

function toDateTimeLocal(value: string): string {
  if (!value) return ''
  if (value.includes('T')) return value.slice(0, 16)
  return `${value}T00:00`
}

function parseDiscountFromCode(code: string): number | null {
  const match = code.trim().match(/(\d+)\s*$/)
  return match ? Number(match[1]) : null
}

function resolveDiscountValue(form: CouponForm, editing: Coupon | null): number {
  if (form.discountType === 'fixed') {
    return form.maxDiscountAmount ?? 0
  }
  const fromCode = parseDiscountFromCode(form.code)
  if (fromCode !== null && fromCode >= 1 && fromCode <= 100) return fromCode
  if (editing && editing.discountType === 'percentage') return editing.discountValue
  return form.discountValue > 0 ? form.discountValue : 10
}

export default function Coupons() {
  const toast = useToast()
  const [search, setSearch] = useState('')
  const [sort, setSort] = useState<SortOption>('newest')
  const [modalOpen, setModalOpen] = useState(false)
  const [deleteModalOpen, setDeleteModalOpen] = useState(false)
  const [editing, setEditing] = useState<Coupon | null>(null)
  const [deleting, setDeleting] = useState<Coupon | null>(null)
  const [form, setForm] = useState<CouponForm>(emptyCoupon)
  const [saving, setSaving] = useState(false)
  const [togglingId, setTogglingId] = useState<string | null>(null)

  const {
    items: coupons,
    setItems: setCoupons,
    loading,
    setLoading,
    reload: load,
  } = useAsyncList(() => couponService.getAll(), [])

  const filtered = useMemo(
    () => coupons.filter((c) => c.code.toLowerCase().includes(search.toLowerCase())),
    [coupons, search],
  )
  const sortedCoupons = useMemo(() => sortCoupons(filtered, sort), [filtered, sort])
  const stats = useMemo(() => computeStats(coupons), [coupons])
  const { page, totalPages, paginatedItems, goToPage, total } = usePagination(sortedCoupons, 10)

  const openCreate = () => {
    setEditing(null)
    setForm(emptyCoupon)
    setModalOpen(true)
  }

  const openEdit = useCallback((coupon: Coupon) => {
    setEditing(coupon)
    setForm({
      code: coupon.code,
      discountType: coupon.discountType,
      discountValue: coupon.discountValue,
      minimumOrder: coupon.minimumOrder ?? 0,
      maxDiscountAmount: coupon.maxDiscountAmount ?? 0,
      maxUsage: coupon.maxUsage ?? 0,
      startDate: toDateTimeLocal(coupon.startDate),
      endDate: toDateTimeLocal(coupon.endDate),
      status: coupon.status,
    })
    setModalOpen(true)
  }, [])

  const openDelete = useCallback((coupon: Coupon) => {
    setDeleting(coupon)
    setDeleteModalOpen(true)
  }, [])

  const { rowHighlightClass } = useDeepLinkRecord({
    items: sortedCoupons,
    getId: (c) => c.id,
    onOpen: (coupon) => {
      const idx = sortedCoupons.findIndex((c) => c.id === coupon.id)
      if (idx >= 0) goToPage(Math.floor(idx / 10) + 1)
      openEdit(coupon)
    },
  })

  const handleSave = async () => {
    if (!form.code.trim()) {
      toast.error('Coupon code is required')
      return
    }
    if (!form.startDate || !form.endDate) {
      toast.error('Start time and end time are required')
      return
    }
    if (form.endDate < form.startDate) {
      toast.error('End time must be on or after start time')
      return
    }

    const discountValue = resolveDiscountValue(form, editing)
    if (form.discountType === 'percentage' && (discountValue < 1 || discountValue > 100)) {
      toast.error('Percentage discount must be between 1% and 100%')
      return
    }
    if (form.discountType === 'fixed' && discountValue <= 0) {
      toast.error('Flat amount must be greater than 0')
      return
    }

    setSaving(true)
    try {
      const payload: Omit<Coupon, 'id' | 'usageCount'> = {
        code: form.code.trim().toUpperCase(),
        discountType: form.discountType,
        discountValue,
        minimumOrder: form.minimumOrder || undefined,
        maxDiscountAmount: form.maxDiscountAmount || undefined,
        maxUsage: form.maxUsage || undefined,
        startDate: form.startDate,
        endDate: form.endDate,
        status: form.status,
      }
      if (editing) {
        await couponService.update(editing.id, payload)
        toast.success('Coupon updated successfully')
      } else {
        await couponService.create(payload)
        toast.success('Coupon created successfully')
      }
      setModalOpen(false)
      await load()
    } catch {
      toast.error('Failed to save coupon')
    } finally {
      setSaving(false)
    }
  }

  const handleToggleStatus = async (coupon: Coupon, active: boolean) => {
    const nextStatus: Coupon['status'] = active ? 'active' : 'disabled'
    if (coupon.status === nextStatus) return

    const previousCoupons = coupons
    setTogglingId(coupon.id)
    setCoupons((prev) =>
      prev.map((c) => (c.id === coupon.id ? { ...c, status: nextStatus } : c)),
    )

    try {
      await couponService.update(coupon.id, { status: nextStatus })
      toast.success(active ? 'Coupon activated' : 'Coupon deactivated')
    } catch {
      setCoupons(previousCoupons)
      toast.error('Failed to update coupon status')
    } finally {
      setTogglingId(null)
    }
  }

  const handleDelete = async () => {
    if (!deleting) return
    const deletedId = deleting.id
    setSaving(true)
    try {
      await couponService.delete(deletedId)
      toast.success('Coupon deleted')
      setDeleteModalOpen(false)
      setDeleting(null)
      if (editing?.id === deletedId) {
        setModalOpen(false)
        setEditing(null)
      }
      await load()
    } finally {
      setSaving(false)
    }
  }

  if (loading && coupons.length === 0) return <PageSkeleton />

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-4">
        <Breadcrumb items={[{ label: 'Coupons' }]} />
        <button type="button" onClick={openCreate} className={pageActionButtonClass}>
          + Create Coupon
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card>
          <div className="p-6">
            <p className="text-sm text-text-secondary">Total Created Coupons</p>
            <h2 className="text-3xl font-bold text-text">{stats.total}</h2>
          </div>
        </Card>
        <Card>
          <div className="p-6">
            <p className="text-sm text-text-secondary">Total Active Coupons</p>
            <h2 className="text-3xl font-bold text-green-500">{stats.active}</h2>
          </div>
        </Card>
        <Card>
          <div className="p-6">
            <p className="text-sm text-text-secondary">Total Coupons Expired</p>
            <h2 className="text-3xl font-bold text-primary">{stats.expired}</h2>
          </div>
        </Card>
      </div>

      <Card>
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 mb-6">
          <PageSearchInput
            placeholder="Search coupons..."
            value={search}
            onChange={(e) => {
              setLoading(true)
              setSearch(e.target.value)
            }}
            wrapperClassName="w-full lg:max-w-md"
          />
          <div className="flex flex-wrap items-center gap-3 lg:justify-end">
            <FunnelSortSelect
              value={sort}
              onChange={(value) => setSort(value as SortOption)}
              options={[
                { value: 'newest', label: 'Newest First' },
                { value: 'oldest', label: 'Oldest First' },
                { value: 'code-asc', label: 'Code A–Z' },
                { value: 'code-desc', label: 'Code Z–A' },
                { value: 'discount-desc', label: 'Discount High–Low' },
                { value: 'discount-asc', label: 'Discount Low–High' },
              ]}
            />
          </div>
        </div>

        {sortedCoupons.length === 0 ? (
          <EmptyState
            icon={Tag}
            title="No Coupons Found"
            description="Create discount coupons to boost sales and reward customers."
            actionLabel="Create Coupon"
            onAction={openCreate}
          />
        ) : (
          <>
            <div className="overflow-x-auto -mx-6 px-6">
              <table className="w-full table-fixed min-w-[960px]">
                <colgroup>
                  {Array.from({ length: 8 }).map((_, i) => (
                    <col key={i} className="w-[12.5%]" />
                  ))}
                </colgroup>
                <thead>
                  <tr>
                    <th className="text-center py-3 px-2 border-b border-border text-xs font-medium text-text-secondary uppercase tracking-wide whitespace-nowrap">
                      Code
                    </th>
                    <th className="text-center py-3 px-2 border-b border-border text-xs font-medium text-text-secondary uppercase tracking-wide whitespace-nowrap">
                      Type
                    </th>
                    <th className="text-center py-3 px-2 border-b border-border text-xs font-medium text-text-secondary uppercase tracking-wide whitespace-nowrap">
                      Value
                    </th>
                    <th className="text-center py-3 px-2 border-b border-border text-xs font-medium text-text-secondary uppercase tracking-wide whitespace-nowrap">
                      Min Order
                    </th>
                    <th className="text-center py-3 px-2 border-b border-border text-xs font-medium text-text-secondary uppercase tracking-wide whitespace-nowrap">
                      Expiry
                    </th>
                    <th className="text-center py-3 px-2 border-b border-border text-xs font-medium text-text-secondary uppercase tracking-wide whitespace-nowrap">
                      Usage
                    </th>
                    <th className="text-center py-3 px-2 border-b border-border text-xs font-medium text-text-secondary uppercase tracking-wide whitespace-nowrap">
                      Status
                    </th>
                    <th className="text-center py-3 px-2 border-b border-border text-xs font-medium text-text-secondary uppercase tracking-wide whitespace-nowrap">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {paginatedItems.map((coupon) => (
                      <tr
                        key={coupon.id}
                        id={`record-${coupon.id}`}
                        className={`hover:bg-white/[0.02] transition-colors ${rowHighlightClass(coupon.id)}`}
                      >
                        <td className="py-3 px-2 border-b border-border/50 text-sm font-bold text-primary font-mono whitespace-nowrap align-middle text-center">
                          {coupon.code}
                        </td>
                        <td className="py-3 px-2 border-b border-border/50 text-sm text-text whitespace-nowrap align-middle text-center">
                          {formatDiscountType(coupon.discountType)}
                        </td>
                        <td className="py-3 px-2 border-b border-border/50 text-sm font-medium text-emerald-400 tabular-nums whitespace-nowrap align-middle text-center">
                          {formatDiscountValue(coupon)}
                        </td>
                        <td className="py-3 px-2 border-b border-border/50 text-sm text-text tabular-nums whitespace-nowrap align-middle text-center">
                          {formatMinOrder(coupon.minimumOrder)}
                        </td>
                        <td className="py-3 px-2 border-b border-border/50 text-sm text-text whitespace-nowrap align-middle text-center">
                          {formatExpiryDate(coupon.endDate)}
                        </td>
                        <td className="py-3 px-2 border-b border-border/50 text-sm text-text-secondary tabular-nums whitespace-nowrap align-middle text-center">
                          {coupon.usageCount}
                        </td>
                        <td className="py-3 px-2 border-b border-border/50 align-middle text-center">
                          <div className="flex items-center justify-center">
                            <Switch
                              checked={coupon.status === 'active'}
                              disabled={togglingId === coupon.id}
                              onChange={(active) => handleToggleStatus(coupon, active)}
                              label={`Toggle ${coupon.code} active status`}
                            />
                          </div>
                        </td>
                        <td className="py-3 px-2 border-b border-border/50 align-middle text-center">
                          <div className="flex items-center justify-center gap-0.5">
                            <button
                              type="button"
                              onClick={() => openEdit(coupon)}
                              className="p-1.5 rounded-lg text-text-secondary hover:text-emerald-400 hover:bg-emerald-500/10 transition-colors"
                              aria-label={`Edit ${coupon.code}`}
                            >
                              <Edit2 size={16} />
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation()
                                openDelete(coupon)
                              }}
                              className="p-1.5 rounded-lg text-text-secondary hover:text-red-400 hover:bg-red-500/10 transition-colors"
                              aria-label={`Delete ${coupon.code}`}
                            >
                              <Trash2 size={16} />
                            </button>
                          </div>
                        </td>
                      </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination page={page} totalPages={totalPages} total={total} onPageChange={goToPage} />
          </>
        )}
      </Card>

      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Coupon' : 'Create Coupon'}
        size="lg"
      >
        <div className="space-y-4">
          <Input
            label="Coupon Code"
            value={form.code}
            onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })}
            placeholder="Fresh20"
            className="pl-4 pr-4"
          />

          <div>
            <span className="block text-base font-semibold text-text mb-2">Discount Type</span>
            <div
              className="flex w-full p-1 rounded-lg bg-card border border-border"
              role="tablist"
              aria-label="Discount type"
            >
              {(
                [
                  { value: 'percentage' as DiscountType, label: 'Percentage' },
                  { value: 'fixed' as DiscountType, label: 'Flat Amount' },
                ] as const
              ).map(({ value, label }) => {
                const active = form.discountType === value
                return (
                  <button
                    key={value}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setForm({ ...form, discountType: value })}
                    className={`flex-1 flex items-center justify-center gap-2 px-4 py-2 rounded-md text-sm font-medium transition-all duration-200 ${
                      active
                        ? 'bg-primary/10 text-primary border border-primary/20 shadow-sm'
                        : 'text-text-secondary hover:text-text border border-transparent'
                    }`}
                  >
                    {active && <Check size={16} aria-hidden />}
                    {label}
                  </button>
                )
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="Minimum Order (₹)"
              type="number"
              min={0}
              value={form.minimumOrder || ''}
              onChange={(e) => setForm({ ...form, minimumOrder: Number(e.target.value) })}
              placeholder="0"
              className="pl-4 pr-4"
            />
            <Input
              label="Usage Limit"
              type="number"
              min={0}
              value={form.maxUsage || ''}
              onChange={(e) => setForm({ ...form, maxUsage: Number(e.target.value) })}
              placeholder="0"
              className="pl-4 pr-4"
            />
          </div>

          <Input
            label="Max Discount Amount"
            type="number"
            min={0}
            value={form.maxDiscountAmount || ''}
            onChange={(e) => setForm({ ...form, maxDiscountAmount: Number(e.target.value) })}
            placeholder="0"
            className="pl-4 pr-4"
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <DateTimePicker
              label="Start Time"
              value={form.startDate}
              onChange={(startDate) => setForm({ ...form, startDate })}
              placeholder="Pick start date & time"
            />
            <DateTimePicker
              label="End Time"
              value={form.endDate}
              onChange={(endDate) => setForm({ ...form, endDate })}
              placeholder="Pick end date & time"
            />
          </div>
        </div>

        <div className="flex items-center justify-between gap-3 pt-6 mt-6 border-t border-border">
          <div className="flex items-center gap-3">
            {editing ? (
              <button
                type="button"
                onClick={() => openDelete(editing)}
                className="p-2 rounded-lg text-text-secondary hover:text-red-400 hover:bg-red-500/10 transition-colors"
                aria-label={`Delete ${editing.code}`}
              >
                <Trash2 size={16} />
              </button>
            ) : null}
            <Button variant="secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
          </div>
          <Button onClick={handleSave} isLoading={saving} className={emeraldButtonClass}>
            {editing ? 'Save' : 'Create'}
          </Button>
        </div>
      </Modal>

      <ConfirmModal
        isOpen={deleteModalOpen}
        onClose={() => setDeleteModalOpen(false)}
        onConfirm={handleDelete}
        title="Delete Coupon"
        message="Are you sure you want to delete?"
        isLoading={saving}
      />
    </div>
  )
}
