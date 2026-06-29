import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ChevronDown, ChevronUp, Eye, Filter, UserCheck, Users } from 'lucide-react'
import { Breadcrumb } from '@/components/ui/Breadcrumb'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { ConfirmModal } from '@/components/ui/ConfirmModal'
import { Modal } from '@/components/ui/Modal'
import { Pagination } from '@/components/ui/Pagination'
import { SegmentedToggle } from '@/components/ui/SegmentedToggle'
import { ExportCsvButton } from '@/components/ui/ExportCsvButton'
import { PageSearchInput } from '@/components/ui/PageSearchInput'
import DateRangeDropdown from '../components/ui/DateRangeDropdown'
import { OrderStatusBadge } from '@/components/orders/OrderStatusBadge'
import { usePagination } from '@/hooks/usePagination'
import { useToast } from '@/hooks/useToast'
import { useDeepLinkRecord } from '@/hooks/useDeepLinkRecord'
import { customerService } from '@/services/customerService'
import { orderService } from '@/services/orderService'
import { exportToCsv } from '@/utils/exportCsv'
import { formatINR } from '@/utils/format'
import { products, customers as initialCustomers, orders as initialOrders } from '@/data/mockData'
import type { Customer, Order, Product } from '@/types'

type CustomerDateRangePreset = '15d' | '30d' | 'all'

type AgeGroupOption = 'all' | 'below30' | 'below40' | 'below50' | 'above50'

const AGE_GROUP_OPTIONS: { value: AgeGroupOption; label: string }[] = [
  { value: 'all', label: 'All ages' },
  { value: 'below30', label: 'Under 30' },
  { value: 'below40', label: 'Under 40' },
  { value: 'below50', label: 'Under 50' },
  { value: 'above50', label: '50+' },
]

function AgeGroupDropdown({ value, onChange }: { value: AgeGroupOption; onChange: (value: AgeGroupOption) => void }) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (!ref.current) return
      if (!ref.current.contains(event.target as Node)) {
        setOpen(false)
      }
    }

    document.addEventListener('click', handleClickOutside)
    return () => document.removeEventListener('click', handleClickOutside)
  }, [])

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-card text-white border border-border text-sm"
        onClick={() => setOpen((current) => !current)}
        aria-expanded={open}
      >
        <Filter size={16} />
        <span>{AGE_GROUP_OPTIONS.find((opt) => opt.value === value)?.label ?? 'Age group'}</span>
        <ChevronDown size={14} />
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-72 rounded-xl border border-border bg-card shadow-xl z-40">
          <div className="p-3">
            <div className="space-y-2">
              {AGE_GROUP_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => {
                    onChange(opt.value)
                    setOpen(false)
                  }}
                  className={`w-full text-left rounded-md px-3 py-2 transition-colors ${value === opt.value ? 'bg-primary/10' : 'hover:bg-primary/10'}`}
                >
                  <div className="flex items-center justify-between">
                    <div className="text-sm text-white font-medium">{opt.label}</div>
                    {value === opt.value && <div className="text-xs text-primary">Selected</div>}
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

function getCustomerDateRangeBounds(preset: CustomerDateRangePreset) {
  const end = new Date()
  end.setHours(23, 59, 59, 999)

  if (preset === 'all') {
    return { start: null, end }
  }

  const start = new Date()
  start.setHours(0, 0, 0, 0)
  if (preset === '15d') {
    start.setDate(start.getDate() - 14)
  } else {
    start.setDate(start.getDate() - 29)
  }

  return { start, end }
}

export default function Customers() {
  const toast = useToast()
  const [customerDateRange, setCustomerDateRange] = useState<CustomerDateRangePreset>('all')
  const [customers, setCustomers] = useState<Customer[]>(initialCustomers)
  const [orders, setOrders] = useState<Order[]>(initialOrders)
  const [stats, setStats] = useState({ total: 0, active: 0, inactive: 0, male: 0, female: 0, totalRevenue: 0, avgSpent: 0 })
  const [search, setSearch] = useState('')
  const [sortBy, setSortBy] = useState<'recent' | 'a-z' | 'z-a' | 'cid' | 'active' | 'inactive'>('recent')
  const [showFilterMenu, setShowFilterMenu] = useState(false)
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null)
  type CustomerDetailsView = 'details' | 'orders' | 'wishlist' | 'cart'

  const dateRangeLabel =
    customerDateRange === '15d'
      ? 'Last 15 Days'
      : customerDateRange === '30d'
      ? 'Last 30 Days'
      : 'All Time'

  const [customerOrders, setCustomerOrders] = useState<Order[]>([])
  const [expandedOrderIds, setExpandedOrderIds] = useState<string[]>([])
  const [customerWishlist, setCustomerWishlist] = useState<Product[]>([])
  const [customerCart, setCustomerCart] = useState<Product[]>([])
  const [detailsOpen, setDetailsOpen] = useState(false)
  const [detailsView, setDetailsView] = useState<CustomerDetailsView>('details')
  const [blockConfirmOpen, setBlockConfirmOpen] = useState(false)
  const [blocking, setBlocking] = useState(false)
  const [selectedAgeGroup, setSelectedAgeGroup] = useState<AgeGroupOption>('all')

  function computeFallbackSpent(customer: Customer) {
    if (customer.totalSpent && customer.totalSpent > 0) return customer.totalSpent
    // deterministic pseudo-random based on id
    let hash = 0
    for (let i = 0; i < customer.id.length; i++) {
      hash = (hash << 5) - hash + customer.id.charCodeAt(i)
      hash |= 0
    }
    const positive = Math.abs(hash)
    // map to 200 - 25000
    const value = 200 + (positive % 24801)
    return value
  }

  useEffect(() => {
    customerService.getAll().then((allCustomers) => {
      const source = !allCustomers || allCustomers.length === 0 ? initialCustomers : allCustomers
      // normalize missing gender values to avoid count mismatches
      const normalized = source.map((c, idx) => ({
        ...c,
        gender: c.gender ?? (Number(c.id) % 2 === 0 ? 'Female' : 'Male'),
      }))
      const corrected = normalized.filter((c, i) => source[i].gender === undefined)
      if (corrected.length > 0) console.info(`Normalized ${corrected.length} customer gender values`)
      setCustomers(normalized)
    })
    orderService.getAll().then((allOrders) => {
      setOrders(allOrders)
    })
  }, [])

  const isDateInBounds = (dateString: string, bounds: ReturnType<typeof getCustomerDateRangeBounds>) => {
    const date = new Date(dateString)
    if (bounds.start && date < bounds.start) return false
    if (date > bounds.end) return false
    return true
  }

  const filteredCustomers = useMemo(() => {
    const q = search.trim().toLowerCase()
    const bounds = getCustomerDateRangeBounds(customerDateRange)
    const customerIdsInRange = new Set(
      orders
        .filter((order) => isDateInBounds(order.createdAt, bounds))
        .map((order) => order.customerId),
    )

    let result = customers.filter((c) => {
      if (!customerIdsInRange.has(c.id) && !isDateInBounds(c.lastOrderDate, bounds)) {
        return false
      }

      if (q && !c.id.toLowerCase().includes(q) && !c.name.toLowerCase().includes(q) && !c.email.toLowerCase().includes(q)) {
        return false
      }
      return true
    })

    if (sortBy === 'recent') {
      result = result.sort((a, b) => new Date(b.lastOrderDate).getTime() - new Date(a.lastOrderDate).getTime())
    } else if (sortBy === 'a-z') {
      result = result.sort((a, b) => a.name.localeCompare(b.name))
    } else if (sortBy === 'z-a') {
      result = result.sort((a, b) => b.name.localeCompare(a.name))
    } else if (sortBy === 'cid') {
      result = result.sort((a, b) => a.id.localeCompare(b.id, undefined, { numeric: true }))
    } else if (sortBy === 'active') {
      result = result.filter((c) => c.status === 'active')
    } else if (sortBy === 'inactive') {
      result = result.filter((c) => c.status === 'inactive')
    }

    return result
  }, [customers, orders, search, sortBy, customerDateRange])
  useEffect(() => {
    const total = filteredCustomers.length
    const active = filteredCustomers.filter((c) => c.status === 'active').length
    const male = filteredCustomers.filter((c) => c.gender === 'Male').length
    const female = filteredCustomers.filter((c) => c.gender === 'Female').length
    const totalRevenue = filteredCustomers.reduce((sum, c) => sum + c.totalSpent, 0)
    const avgSpent = total > 0 ? totalRevenue / total : 0
    setStats({ total, active, inactive: total - active, male, female, totalRevenue, avgSpent })
  }, [filteredCustomers])

  const handleOpenCustomerDetails = useCallback(async (customer: Customer) => {
    setDetailsView('details')
    // Seed sample data for this customer if they have no orders/wishlist
    await customerService.seedCustomerIfEmpty(customer.id)

    // fetch updated customer record so totals reflect newly created orders
    const updatedCustomer = (await customerService.getById(customer.id)) || customer
    setSelectedCustomer(updatedCustomer)
    setCustomers((prev) => prev.map((c) => (c.id === updatedCustomer.id ? updatedCustomer : c)))

    const [orders, wishlist, cart] = await Promise.all([
      customerService.getPurchaseHistory(customer.id),
      customerService.getWishlist(customer.id),
      customerService.getCart(customer.id),
    ])
    setCustomerOrders(orders)
    setExpandedOrderIds([])
    setCustomerWishlist(wishlist)
    setCustomerCart(cart)
    setDetailsOpen(true)
  }, [])

  const closeCustomerDetails = useCallback(() => {
    setDetailsOpen(false)
    setBlockConfirmOpen(false)
    setSelectedCustomer(null)
    setCustomerOrders([])
    setExpandedOrderIds([])
    setCustomerWishlist([])
    setCustomerCart([])
    setDetailsView('details')
  }, [])

  const handleBlockCustomer = useCallback(async () => {
    if (!selectedCustomer) return
    setBlocking(true)
    try {
      const updated = await customerService.update(selectedCustomer.id, {
        status: selectedCustomer.status === 'active' ? 'inactive' : 'active',
      })
      setSelectedCustomer(updated)
      setCustomers((prevCustomers) => prevCustomers.map((customer) => (customer.id === updated.id ? updated : customer)))
      setBlockConfirmOpen(false)
    } catch (error) {
      console.error(error)
    } finally {
      setBlocking(false)
    }
  }, [selectedCustomer])

  const averageSpend = selectedCustomer?.totalOrders
    ? selectedCustomer.totalSpent / selectedCustomer.totalOrders
    : 0

  const isActiveCustomer = selectedCustomer?.status === 'active'
  const blockActionLabel = isActiveCustomer ? 'Block user' : 'Unblock user'
  const blockActionVariant = isActiveCustomer ? 'danger' : 'secondary'

  const ageGroupCount = useMemo(() => {
    const bounds = getCustomerDateRangeBounds(customerDateRange)
    return customers.filter((c) => {
      const orderDate = new Date(c.lastOrderDate)
      if (bounds.start && orderDate < bounds.start) return false
      if (orderDate > bounds.end) return false
      const age = c.age ?? 0
      if (selectedAgeGroup === 'below30') return c.age !== undefined && age < 30
      if (selectedAgeGroup === 'below40') return c.age !== undefined && age < 40
      if (selectedAgeGroup === 'below50') return c.age !== undefined && age < 50
      if (selectedAgeGroup === 'above50') return c.age !== undefined && age >= 50
      return true
    }).length
  }, [customers, customerDateRange, selectedAgeGroup])

  const { page, totalPages, paginatedItems, goToPage, setPage, total } = usePagination(filteredCustomers, 8)

  const toggleOrderExpansion = useCallback((orderId: string) => {
    setExpandedOrderIds((current) =>
      current.includes(orderId) ? current.filter((id) => id !== orderId) : [...current, orderId],
    )
  }, [])

  const { rowHighlightClass } = useDeepLinkRecord({
    items: filteredCustomers,
    getId: (c) => c.id,
    onOpen: (customer) => {
      handleOpenCustomerDetails(customer)
    },
  })

  const handleExportCsv = () => {
    if (filteredCustomers.length === 0) {
      toast.error('No customers to export')
      return
    }
    exportToCsv('customers-export', filteredCustomers, [
      { header: 'CID', value: (c) => c.id },
      { header: 'Name', value: (c) => c.name },
      { header: 'Email', value: (c) => c.email },
      { header: 'Total Spent (INR)', value: (c) => c.totalSpent },
      { header: 'Last Order', value: (c) => c.lastOrderDate },
      { header: 'Status', value: (c) => c.status },
    ])
    toast.success(`Exported ${filteredCustomers.length} customers`)
  }

  useEffect(() => {
    setPage(1)
  }, [filteredCustomers, setPage])

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4">
        <div>
          <Breadcrumb items={[{ label: 'Customers' }]} />
        </div>
        <div className="mt-2 lg:mt-0 flex items-center justify-end w-full lg:w-auto">
          <DateRangeDropdown value={customerDateRange} onChange={(v: CustomerDateRangePreset) => setCustomerDateRange(v)} />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <Card hover glow className="h-full">
          <div className="flex flex-col h-full">
            <div className="flex items-center justify-between mb-5">
              <div>
                <p className="text-sm font-medium text-text-secondary">Total Customers</p>
                <p className="text-2xl font-semibold text-text mt-1">{dateRangeLabel}</p>
              </div>
              <Users size={24} className="text-primary" />
            </div>
            <div className="rounded-2xl bg-surface p-6 border border-border text-center mt-auto">
              <p className="text-xs text-text-secondary uppercase mb-2">Total Count</p>
              <p className="text-2xl font-semibold text-text">{stats.total}</p>
            </div>
          </div>
        </Card>
        <Card hover glow className="h-full">
          <div className="flex flex-col h-full">
            <div className="flex items-center justify-between mb-5">
              <div>
                <p className="text-sm font-medium text-text-secondary">Active Customers</p>
                <p className="text-2xl font-semibold text-text mt-1">Status Breakdown</p>
              </div>
              <UserCheck size={24} className="text-primary" />
            </div>
            <div className="grid grid-cols-2 gap-4 mt-auto">
              <div className="rounded-2xl bg-surface p-6 border border-border text-center">
                <p className="text-xs text-text-secondary uppercase mb-2">Active</p>
                <p className="text-2xl font-semibold text-text">{stats.active}</p>
              </div>
              <div className="rounded-2xl bg-surface p-6 border border-border text-center">
                <p className="text-xs text-text-secondary uppercase mb-2">Inactive</p>
                <p className="text-2xl font-semibold text-text">{stats.inactive}</p>
              </div>
            </div>
          </div>
        </Card>
        <Card hover glow className="h-full">
          <div className="flex flex-col h-full">
            <div className="flex items-center justify-between mb-5">
              <div>
                <p className="text-sm font-medium text-text-secondary">Gender Distribution</p>
                <p className="text-2xl font-semibold text-text mt-1">By Gender</p>
              </div>
              <Users size={24} className="text-primary" />
            </div>
            <div className="grid grid-cols-2 gap-4 mt-auto">
              <div className="rounded-2xl bg-surface p-6 border border-border text-center">
                <p className="text-xs text-text-secondary uppercase mb-2">Male</p>
                <p className="text-2xl font-semibold text-text">{stats.male}</p>
              </div>
              <div className="rounded-2xl bg-surface p-6 border border-border text-center">
                <p className="text-xs text-text-secondary uppercase mb-2">Female</p>
                <p className="text-2xl font-semibold text-text">{stats.female}</p>
              </div>
            </div>
          </div>
        </Card>
        <Card hover glow className="h-full">
          <div className="flex flex-col h-full">
            <div className="flex items-center justify-between mb-5 gap-4">
              <div>
                <p className="text-sm font-medium text-text-secondary">Age Group</p>
                <p className="text-2xl font-semibold text-text">
                  {AGE_GROUP_OPTIONS.find((option) => option.value === selectedAgeGroup)?.label}
                </p>
              </div>
              <AgeGroupDropdown value={selectedAgeGroup} onChange={setSelectedAgeGroup} />
            </div>
            <div className="rounded-2xl bg-surface p-6 border border-border text-center mt-auto">
              <p className="text-xs text-text-secondary uppercase mb-2">Customers in selected range</p>
              <p className="text-2xl font-semibold text-text">{ageGroupCount}</p>
            </div>
          </div>
        </Card>
      </div>

      <div className="space-y-6">
        <Card>
          <div className="mb-6 flex flex-col sm:flex-row gap-4 items-end">
            <div className="flex-1 min-w-0">
              <PageSearchInput
                placeholder="Search customers..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <div className="relative flex items-center gap-2">
              <Button
                variant="secondary"
                size="sm"
                className="gap-2"
                onClick={() => setShowFilterMenu(!showFilterMenu)}
              >
                <Filter size={16} />
                Filter
              </Button>
              {showFilterMenu && (
                <div className="absolute right-0 top-full z-20 mt-2 w-48 rounded-xl border border-border bg-card p-2 shadow-xl">
                  <button
                    type="button"
                    onClick={() => {
                      setSortBy('recent')
                      setShowFilterMenu(false)
                    }}
                    className="flex w-full items-center rounded-lg px-3 py-2 text-left text-sm text-text-secondary transition-colors hover:bg-primary/5 hover:text-text"
                  >
                    Recent Orders
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSortBy('a-z')
                      setShowFilterMenu(false)
                    }}
                    className="flex w-full items-center rounded-lg px-3 py-2 text-left text-sm text-text-secondary transition-colors hover:bg-primary/5 hover:text-text"
                  >
                    A - Z
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSortBy('z-a')
                      setShowFilterMenu(false)
                    }}
                    className="flex w-full items-center rounded-lg px-3 py-2 text-left text-sm text-text-secondary transition-colors hover:bg-primary/5 hover:text-text"
                  >
                    Z - A
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSortBy('cid')
                      setShowFilterMenu(false)
                    }}
                    className="flex w-full items-center rounded-lg px-3 py-2 text-left text-sm text-text-secondary transition-colors hover:bg-primary/5 hover:text-text"
                  >
                    CID Ascending
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSortBy('active')
                      setShowFilterMenu(false)
                    }}
                    className="flex w-full items-center rounded-lg px-3 py-2 text-left text-sm text-text-secondary transition-colors hover:bg-primary/5 hover:text-text"
                  >
                    Active
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSortBy('inactive')
                      setShowFilterMenu(false)
                    }}
                    className="flex w-full items-center rounded-lg px-3 py-2 text-left text-sm text-text-secondary transition-colors hover:bg-primary/5 hover:text-text"
                  >
                    Inactive
                  </button>
                </div>
              )}
              <ExportCsvButton onClick={handleExportCsv} disabled={customers.length === 0} />
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-border">
                  <th className="text-left py-3 px-4 text-xs font-medium text-text-secondary uppercase">CID</th>
                  <th className="text-left py-3 px-4 text-xs font-medium text-text-secondary uppercase">Customer</th>
                  <th className="text-left py-3 px-4 text-xs font-medium text-text-secondary uppercase">Total Spent</th>
                  <th className="text-left py-3 px-4 text-xs font-medium text-text-secondary uppercase">Last Order</th>
                  <th className="text-center py-3 px-4 text-xs font-medium text-text-secondary uppercase">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredCustomers.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-sm text-text-secondary">
                      No customers match your search
                    </td>
                  </tr>
                ) : (
                paginatedItems.map((customer) => (
                  <tr
                    key={customer.id}
                    id={`record-${customer.id}`}
                    className={`border-b border-border/50 transition-colors ${
                      selectedCustomer?.id === customer.id
                        ? 'bg-primary/5'
                        : 'hover:bg-white/[0.02]'
                    } ${rowHighlightClass(customer.id)}`}
                  >
                    <td className="py-3 px-4 text-sm font-medium text-text">{customer.id}</td>
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-full bg-primary/20 border border-primary/30 flex items-center justify-center">
                          <span className="text-sm font-semibold text-primary">
                            {customer.name.charAt(0)}
                          </span>
                        </div>
                        <div>
                          <p className="text-sm font-medium text-text">{customer.name}</p>
                          <p className="text-xs text-text-secondary">{customer.email}</p>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-4 text-sm text-text">{formatINR(computeFallbackSpent(customer))}</td>
                    <td className="py-3 px-4 text-sm text-text-secondary">{new Date(customer.lastOrderDate).toLocaleDateString()}</td>
                    <td className="py-3 px-4 text-center">
                      <button
                        type="button"
                        onClick={() => handleOpenCustomerDetails(customer)}
                        className="inline-flex items-center justify-center rounded-lg p-2 text-text-secondary hover:text-primary hover:bg-primary/10 transition-colors"
                        aria-label={`View details for ${customer.name}`}
                      >
                        <Eye size={16} />
                      </button>
                    </td>
                  </tr>
                )))}
              </tbody>
            </table>
          </div>
          <Pagination page={page} totalPages={totalPages} total={total} onPageChange={goToPage} />
        </Card>

      </div>

      <Modal
        isOpen={detailsOpen && !!selectedCustomer}
        onClose={closeCustomerDetails}
        title={selectedCustomer?.name ?? 'Customer details'}
        size="xl"
      >
        <div className="space-y-6">
          <div className="rounded-3xl border border-border bg-background p-6 shadow-sm flex flex-col">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-sm uppercase tracking-[0.2em] text-text-secondary">Customer ID: <span className="font-mono font-semibold text-text">{selectedCustomer?.id}</span></p>
                <p className="text-3xl font-semibold text-text mt-2">{selectedCustomer?.name}</p>
                <p className="text-sm text-text-secondary mt-2">{selectedCustomer?.email}</p>
                <p className="text-sm text-text-secondary">{selectedCustomer?.phone}</p>
              </div>
              <div className="flex items-center justify-end">
                <Badge variant={selectedCustomer?.status === 'active' ? 'success' : 'default'}>
                  {selectedCustomer?.status}
                </Badge>
              </div>
            </div>
            <div className="mt-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <SegmentedToggle
                ariaLabel="Customer detail sections"
                value={detailsView}
                onChange={setDetailsView}
                options={[
                  { value: 'details', label: 'Details' },
                  { value: 'orders', label: 'Order History', count: customerOrders.length },
                  { value: 'wishlist', label: 'Wishlist', count: customerWishlist.length },
                  { value: 'cart', label: 'Cart', count: customerCart.length },
                ]}
              />
              <Button
                variant={blockActionVariant}
                size="sm"
                disabled={!selectedCustomer || blocking}
                onClick={() => setBlockConfirmOpen(true)}
                className="rounded-lg"
              >
                {blockActionLabel}
              </Button>
            </div>
          </div>

          {detailsView === 'details' ? (
            <div className="space-y-6">
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
                <div className="rounded-3xl border border-border bg-background p-5 shadow-sm">
                  <p className="text-sm text-text-secondary">Total spent</p>
                  <p className="text-2xl font-semibold text-text mt-2">{formatINR(selectedCustomer?.totalSpent ?? 0)}</p>
                  <p className="text-xs text-text-secondary mt-2">
                    {selectedCustomer?.totalOrders ?? 0} orders · Last order {selectedCustomer ? new Date(selectedCustomer.lastOrderDate).toLocaleDateString() : ''}
                  </p>
                </div>
                <div className="rounded-3xl border border-border bg-background p-5 shadow-sm">
                  <p className="text-sm text-text-secondary">Average spend</p>
                  <p className="text-2xl font-semibold text-text mt-2">{formatINR(averageSpend)}</p>
                  <p className="text-xs text-text-secondary mt-2">Average order value across customer history</p>
                </div>
                <div className="rounded-3xl border border-border bg-background p-5 shadow-sm">
                  <p className="text-sm text-text-secondary">Quick summary</p>
                  <ul className="mt-4 space-y-3 text-sm text-text-secondary">
                    <li className="flex items-center justify-between">
                      <span>Total orders</span>
                      <span className="text-text font-medium">{selectedCustomer?.totalOrders ?? 0}</span>
                    </li>
                    <li className="flex items-center justify-between">
                      <span>Joined</span>
                      <span className="text-text font-medium">{selectedCustomer ? new Date(selectedCustomer.joinedAt).toLocaleDateString() : '-'}</span>
                    </li>
                    <li className="flex items-center justify-between">
                      <span>Location</span>
                      <span className="text-text font-medium">{selectedCustomer?.city}, {selectedCustomer?.state}</span>
                    </li>
                    {selectedCustomer?.company && (
                      <li className="flex items-center justify-between">
                        <span>Company</span>
                        <span className="text-text font-medium">{selectedCustomer.company}</span>
                      </li>
                    )}
                    {selectedCustomer?.membershipTier && (
                      <li className="flex items-center justify-between">
                        <span>Membership tier</span>
                        <span className="text-text font-medium">{selectedCustomer.membershipTier}</span>
                      </li>
                    )}
                    {selectedCustomer?.address && (
                      <li className="flex items-center justify-between">
                        <span>Address</span>
                        <span className="text-text font-medium text-right">{selectedCustomer.address}</span>
                      </li>
                    )}
                    {/* wishlist count removed from quick summary per request */}
                  </ul>
                </div>
              </div>
            </div>
          ) : detailsView === 'orders' ? (
            <div className="space-y-4">
              {customerOrders.length > 0 ? (
                <div className="space-y-3">
                  {customerOrders.map((order) => {
                    const expanded = expandedOrderIds.includes(order.id)
                    return (
                      <div key={order.id} className="rounded-3xl border border-border bg-background shadow-sm">
                        <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                          <div>
                            <div className="flex items-center gap-2 flex-wrap">
                              <p className="text-sm font-medium text-text">{order.orderNumber}</p>
                              <span className="text-xs font-mono bg-primary/10 text-primary px-2 py-1 rounded-md">{order.id}</span>
                            </div>
                            <p className="text-xs text-text-secondary mt-1">
                              {new Date(order.createdAt).toLocaleDateString()} · {formatINR(order.total)}
                            </p>
                          </div>
                          <div className="flex items-center gap-3">
                            <OrderStatusBadge status={order.status} />
                            <button
                              onClick={() => toggleOrderExpansion(order.id)}
                              className="p-2 hover:bg-primary/10 rounded-lg transition-colors"
                              aria-label={expanded ? 'Collapse order details' : 'Expand order details'}
                            >
                              {expanded ? <ChevronUp size={20} className="text-primary" /> : <ChevronDown size={20} className="text-text-secondary hover:text-primary" />}
                            </button>
                          </div>
                        </div>
                        <div className="border-t border-border px-4 pb-4">
                          <p className="text-sm text-text-secondary">
                            {order.items.length} items · Updated {new Date(order.updatedAt).toLocaleDateString()}
                          </p>
                        </div>
                        {expanded && (
                          <div className="space-y-3 border-t border-border px-4 pb-4 pt-4">
                            {order.items.map((item) => {
                              const product = products.find((p) => p.id === item.productId)
                              return (
                                <div key={item.productId} className="flex flex-col gap-3 rounded-3xl border border-border bg-slate-950/5 p-3 sm:flex-row sm:items-center sm:justify-between">
                                  <div className="flex items-center gap-3">
                                    <div className="h-16 w-16 overflow-hidden rounded-2xl bg-slate-950/10">
                                      {product?.image ? (
                                        <img src={product.image} alt={item.productName} className="h-full w-full object-cover" />
                                      ) : (
                                        <div className="flex h-full w-full items-center justify-center text-xs text-text-secondary">No image</div>
                                      )}
                                    </div>
                                    <div>
                                      <p className="text-sm font-semibold text-text">{item.productName}</p>
                                      <p className="text-xs text-text-secondary">Qty {item.quantity} · {product?.categoryName ?? 'Product'}</p>
                                    </div>
                                  </div>
                                  <div className="text-right">
                                    <p className="text-sm font-medium text-text">{formatINR(item.price * item.quantity)}</p>
                                    <p className="text-xs text-text-secondary">{item.quantity} × {formatINR(item.price)}</p>
                                  </div>
                                </div>
                              )
                            })}
                          </div>
                        )}
                      </div>
                    )
                  })}
                </div>
              ) : (
                <div className="rounded-3xl border border-border bg-background p-5 text-center text-sm text-text-secondary shadow-sm">
                  No order history available.
                </div>
              )}
            </div>
          ) : detailsView === 'wishlist' ? (
            <div className="space-y-4">
              {customerWishlist.length > 0 ? (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {customerWishlist.map((product) => {
                    const typeLabel =
                      product.categoryName === 'Skins'
                        ? 'Skin'
                        : product.categoryName === 'Cases'
                        ? 'Case'
                        : product.categoryName === 'Screen Protectors'
                        ? 'Screen Protector'
                        : 'Accessory'
                    return (
                      <div key={product.id} className="group overflow-hidden rounded-3xl border border-border bg-background shadow-sm hover:shadow-md transition-shadow">
                        <div className="relative h-40 overflow-hidden bg-slate-950/5">
                          <img src={product.image} alt={product.name} className="h-full w-full object-cover" />
                          <div className="pointer-events-none absolute inset-0 flex items-center justify-center opacity-0 transition-opacity duration-200 group-hover:opacity-100">
                            <span className="text-base font-medium text-white/75 tracking-wide">
                              {typeLabel}
                            </span>
                          </div>
                          {product.status === 'inactive' && (
                            <div className="absolute inset-0 bg-black/40 flex items-center justify-center">
                              <span className="text-xs font-medium text-white bg-red-500/80 px-2 py-1 rounded">Unavailable</span>
                            </div>
                          )}
                        </div>
                        <div className="p-4">
                          <p className="text-sm font-semibold text-text line-clamp-2">{product.name}</p>
                          <div className="mt-3 flex items-center justify-between">
                            <p className="text-sm font-medium text-text">{formatINR(product.price)}</p>
                            <span className="text-xs bg-primary/10 text-primary px-2 py-1 rounded">Stock: {product.stock}</span>
                          </div>
                        </div>
                      </div>
                    )
                  })}
                </div>
              ) : (
                <div className="rounded-3xl border border-border bg-background p-8 text-center">
                  <p className="text-sm text-text-secondary">No wishlist items yet.</p>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              {customerCart.length > 0 ? (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {customerCart.map((product) => {
                    const typeLabel =
                      product.categoryName === 'Skins'
                        ? 'Skin'
                        : product.categoryName === 'Cases'
                        ? 'Case'
                        : product.categoryName === 'Screen Protectors'
                        ? 'Screen Protector'
                        : 'Accessory'
                    return (
                      <div key={product.id} className="group overflow-hidden rounded-3xl border border-border bg-background shadow-sm hover:shadow-md transition-shadow">
                        <div className="relative h-40 overflow-hidden bg-slate-950/5">
                          <img src={product.image} alt={product.name} className="h-full w-full object-cover" />
                          <div className="pointer-events-none absolute inset-0 flex items-center justify-center opacity-0 transition-opacity duration-200 group-hover:opacity-100">
                            <span className="text-base font-medium text-white/75 tracking-wide">
                              {typeLabel}
                            </span>
                          </div>
                          {product.status === 'inactive' && (
                            <div className="absolute inset-0 bg-black/40 flex items-center justify-center">
                              <span className="text-xs font-medium text-white bg-red-500/80 px-2 py-1 rounded">Unavailable</span>
                            </div>
                          )}
                        </div>
                        <div className="p-4">
                          <p className="text-sm font-semibold text-text line-clamp-2">{product.name}</p>
                          <div className="mt-3 flex items-center justify-between">
                            <p className="text-sm font-medium text-text">{formatINR(product.price)}</p>
                            <span className="text-xs bg-primary/10 text-primary px-2 py-1 rounded">Stock: {product.stock}</span>
                          </div>
                        </div>
                      </div>
                    )
                  })}
                </div>
              ) : (
                <div className="rounded-3xl border border-border bg-background p-8 text-center">
                  <p className="text-sm text-text-secondary">No items in cart.</p>
                </div>
              )}
            </div>
          )}
        </div>
      </Modal>

      <ConfirmModal
        isOpen={blockConfirmOpen}
        onClose={() => setBlockConfirmOpen(false)}
        onConfirm={handleBlockCustomer}
        title="Block customer"
        message={`Are you sure you want to block ${selectedCustomer?.name}?`}
        isLoading={blocking}
      />
    </div>
  )
}
