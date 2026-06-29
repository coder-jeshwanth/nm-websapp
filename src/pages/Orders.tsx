import { useCallback, useEffect, useMemo, useState } from 'react'
import { Calendar, CheckCircle2, Clock3, Eye, Link2, ShoppingCart, XCircle, ChevronDown } from 'lucide-react'
import { OrderProgress } from '@/components/orders/OrderStatusBadge'
import { OrderTimeline } from '@/components/orders/OrderTimeline'
import { Breadcrumb } from '@/components/ui/Breadcrumb'
import { Card, CardHeader } from '@/components/ui/Card'
import { EmptyState } from '@/components/ui/EmptyState'
import { ExportCsvButton } from '@/components/ui/ExportCsvButton'
import { PageSearchInput } from '@/components/ui/PageSearchInput'
import { Modal } from '@/components/ui/Modal'
import { Pagination } from '@/components/ui/Pagination'
import { PageSkeleton } from '@/components/ui/Skeleton'
import { Select } from '@/components/ui/Select'
import { StatCard } from '@/components/ui/StatCard'
import { useDeepLinkRecord } from '@/hooks/useDeepLinkRecord'
import { usePagination } from '@/hooks/usePagination'
import { useToast } from '@/hooks/useToast'
import { orderService } from '@/services/orderService'
import { useNavigate } from 'react-router-dom'
import { orderStatusOptions, ORDER_STATUS_CONFIG } from '@/utils/orderStatus'
import { exportToCsv } from '@/utils/exportCsv'
import { formatINR } from '@/utils/format'
import type { Order, OrderStatus } from '@/types'

function formatOrderDate(dateString: string): string {
  return new Date(dateString).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  })
}

function formatPaymentMethod(method: string | undefined): string {
  if (!method) return 'N/A'
  if (method === 'credit_debit_card') return 'Credit / Debit Card'
  return method.toUpperCase()
}

function formatTimelineTimestamp(timestamp: string): string {
  const date = new Date(timestamp)
  return new Intl.DateTimeFormat('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Asia/Kolkata',
    timeZoneName: 'short',
  }).format(date)
}

function getDateAtStart(dateString: string): Date {
  return new Date(`${dateString}T00:00:00`)
}

function getDateAtEnd(dateString: string): Date {
  return new Date(`${dateString}T23:59:59.999`)
}

export default function Orders() {
  const toast = useToast()
  const navigate = useNavigate()
  const [orders, setOrders] = useState<Order[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [fromDate, setFromDate] = useState('')
  const [toDate, setToDate] = useState('')
  const [isDateFilterOpen, setIsDateFilterOpen] = useState(false)
  const [updatingOrderId, setUpdatingOrderId] = useState<string | null>(null)
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null)
  const [timelinePreviewOrderId, setTimelinePreviewOrderId] = useState<string | null>(null)

  useEffect(() => {
    orderService.getAll().then((data) => {
      setOrders(data)
      setLoading(false)
    })
  }, [])

  const filtered = useMemo(() => {
    const rawStart = fromDate ? getDateAtStart(fromDate) : null
    const rawEnd = toDate ? getDateAtEnd(toDate) : null
    const start = rawStart && rawEnd && rawStart > rawEnd ? rawEnd : rawStart
    const end = rawStart && rawEnd && rawStart > rawEnd ? rawStart : rawEnd

    return orders.filter((o) => {
      const matchSearch =
        o.orderNumber.toLowerCase().includes(search.toLowerCase()) ||
        o.customerName.toLowerCase().includes(search.toLowerCase())
      const matchStatus = statusFilter === 'all' || o.status === statusFilter
      const orderDate = new Date(o.createdAt)
      const matchFromDate = !start || orderDate >= start
      const matchToDate = !end || orderDate <= end
      return matchSearch && matchStatus && matchFromDate && matchToDate
    })
  }, [orders, search, statusFilter, fromDate, toDate])

  const orderSummary = useMemo(
    () => ({
      total: orders.length,
      pending: orders.filter((order) => order.status === 'pending').length,
      delivered: orders.filter((order) => order.status === 'delivered').length,
      cancelled: orders.filter((order) => order.status === 'cancelled').length,
    }),
    [orders],
  )

  const { page, totalPages, paginatedItems, goToPage, total, setPage } = usePagination(filtered, 8)

  const openOrder = useCallback((order: Order) => {
    setSelectedOrder(order)
  }, [])

  const handleStatusChange = async (orderId: string, status: OrderStatus) => {
    setUpdatingOrderId(orderId)
    try {
      const updated = await orderService.updateStatus(orderId, status)
      setOrders((prev) => prev.map((order) => (order.id === orderId ? updated : order)))
      if (selectedOrder?.id === orderId) setSelectedOrder(updated)
      toast.success(`Order status updated to ${ORDER_STATUS_CONFIG[status].label}`)
    } catch {
      toast.error('Failed to update order status')
    } finally {
      setUpdatingOrderId(null)
    }
  }

  const goToOrderDetail = useCallback(
    (orderId: string) => {
      navigate(`/orders/${orderId}`)
    },
    [navigate],
  )

  const { rowHighlightClass } = useDeepLinkRecord({
    items: filtered,
    getId: (o) => o.id,
    onOpen: (order) => {
      openOrder(order)
      const idx = filtered.findIndex((o) => o.id === order.id)
      if (idx >= 0) setPage(Math.floor(idx / 8) + 1)
    },
  })

  const handleExportCsv = () => {
    if (filtered.length === 0) {
      toast.error('No orders to export')
      return
    }
    exportToCsv('orders-export', filtered, [
      { header: 'Order Number', value: (o) => o.orderNumber },
      { header: 'Customer', value: (o) => o.customerName },
      { header: 'Email', value: (o) => o.customerEmail },
      { header: 'Total (INR)', value: (o) => o.total },
      { header: 'Status', value: (o) => ORDER_STATUS_CONFIG[o.status].label },
      { header: 'Items', value: (o) => o.items.map((i) => `${i.productName} x${i.quantity}`).join('; ') },
      { header: 'Created', value: (o) => o.createdAt },
      { header: 'Updated', value: (o) => o.updatedAt },
    ])
    toast.success(`Exported ${filtered.length} orders`)
  }

  if (loading) return <PageSkeleton />

  return (
    <div className="space-y-6">
      <Breadcrumb items={[{ label: 'Orders' }]} />
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard title="Total Orders" value={orderSummary.total} icon={ShoppingCart} />
        <StatCard title="Pending" value={orderSummary.pending} icon={Clock3} />
        <StatCard title="Delivered" value={orderSummary.delivered} icon={CheckCircle2} />
        <StatCard title="Cancelled" value={orderSummary.cancelled} icon={XCircle} />
      </div>
      <Card>
        <CardHeader
          title="Order List"
          subtitle={`${filtered.length} orders${fromDate || toDate ? ' in selected date range' : ''}`}
          action={<ExportCsvButton onClick={handleExportCsv} disabled={filtered.length === 0} />}
        />
        <div className="mb-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <PageSearchInput
            placeholder="Search orders..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full sm:max-w-sm"
          />
          <div className="w-full sm:ml-auto sm:flex sm:justify-end">
            <div className="w-full sm:w-auto flex flex-col items-stretch sm:items-end gap-3">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsDateFilterOpen((current) => !current)}
                  className="h-11 w-11 inline-flex items-center justify-center rounded-lg border border-border bg-black text-text-secondary hover:text-text hover:border-primary/50 hover:bg-white/5 transition-colors"
                  aria-label="Toggle date range filter"
                  title="Toggle date range filter"
                >
                  <Calendar size={16} />
                </button>
                <div className="w-full sm:w-48">
                  <Select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                    options={[{ value: 'all', label: 'All Status' }, ...orderStatusOptions]}
                    className="w-full"
                  />
                </div>
              </div>

              {isDateFilterOpen && (
                <div className="w-full grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-lg border border-border bg-background p-3">
                  <div className="w-full">
                    <label className="mb-2 block text-sm font-medium text-text-secondary">From</label>
                    <div className="relative">
                      <input
                        type="date"
                        value={fromDate}
                        onChange={(e) => setFromDate(e.target.value)}
                        aria-label="From date"
                        className="w-full rounded-lg border border-border bg-background px-4 py-2.5 pr-10 text-text outline-none transition-all duration-200 focus:border-primary/50 focus:ring-1 focus:ring-primary/30"
                      />
                    </div>
                  </div>
                  <div className="w-full">
                    <label className="mb-2 block text-sm font-medium text-text-secondary">To</label>
                    <div className="relative">
                      <input
                        type="date"
                        value={toDate}
                        onChange={(e) => setToDate(e.target.value)}
                        aria-label="To date"
                        className="w-full rounded-lg border border-border bg-background px-4 py-2.5 pr-10 text-text outline-none transition-all duration-200 focus:border-primary/50 focus:ring-1 focus:ring-primary/30"
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {filtered.length === 0 ? (
          <EmptyState icon={ShoppingCart} title="No Orders Found" description="Orders will appear here once customers start purchasing NM Skins products." />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-border">
                    <th className="text-left py-3 px-4 text-xs font-medium text-text-secondary uppercase">Order ID</th>
                    <th className="text-left py-3 px-4 text-xs font-medium text-text-secondary uppercase">Customer</th>
                    <th className="text-left py-3 px-4 text-xs font-medium text-text-secondary uppercase">Date</th>
                    <th className="text-left py-3 px-4 text-xs font-medium text-text-secondary uppercase">Amount</th>
                    <th className="text-left py-3 px-4 text-xs font-medium text-text-secondary uppercase">Payment Method</th>
                    <th className="text-left py-3 px-4 text-xs font-medium text-text-secondary uppercase">Status</th>
                    <th className="text-right py-3 px-4 text-xs font-medium text-text-secondary uppercase">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {paginatedItems.map((order) => (
                    <tr
                      key={order.id}
                      id={`record-${order.id}`}
                      className={`border-b border-border/50 hover:bg-white/[0.02] cursor-pointer ${rowHighlightClass(order.id)}`}
                      onClick={() => goToOrderDetail(order.id)}
                    >
                      <td className="py-3 px-4 text-sm font-medium text-text whitespace-nowrap">{order.orderNumber}</td>
                      <td className="py-3 px-4 min-w-[140px]">
                        <p className="text-sm text-text truncate">{order.customerName}</p>
                        <p className="text-xs text-text-secondary truncate">{order.customerEmail}</p>
                      </td>
                      <td className="py-3 px-4 text-sm text-text whitespace-nowrap">{formatOrderDate(order.createdAt)}</td>
                      <td className="py-3 px-4 text-sm font-medium text-text whitespace-nowrap">{formatINR(order.total)}</td>
                      <td className="py-3 px-4 text-sm text-text whitespace-nowrap">{formatPaymentMethod((order as Order & { paymentMethod?: string }).paymentMethod)}</td>
                      <td className="py-3 px-4">
                        <div className="relative w-40" onClick={(event) => event.stopPropagation()}>
                          <ChevronDown size={14} className={`pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 ${ORDER_STATUS_CONFIG[order.status].color}`} />
                          <Select
                            value={order.status}
                            onChange={(e) => handleStatusChange(order.id, e.target.value as OrderStatus)}
                            options={orderStatusOptions}
                            disabled={updatingOrderId === order.id}
                            style={{ colorScheme: 'dark' }}
                            className={`w-full pr-8 text-xs font-medium ${ORDER_STATUS_CONFIG[order.status].color} ${ORDER_STATUS_CONFIG[order.status].bgColor} ${ORDER_STATUS_CONFIG[order.status].borderColor}`}
                          />
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="relative inline-flex items-center gap-2">
                          <button
                            onClick={(event) => {
                              event.stopPropagation()
                              openOrder(order)
                            }}
                            className="p-2 rounded-lg text-text-secondary hover:text-primary hover:bg-primary/10"
                            title="View details"
                          >
                            <Eye size={16} />
                          </button>
                          <button
                            onClick={(event) => {
                              event.stopPropagation()
                              setTimelinePreviewOrderId((current) => (current === order.id ? null : order.id))
                            }}
                            className="p-2 rounded-lg text-text-secondary hover:text-primary hover:bg-primary/10"
                            title="Open timeline"
                          >
                            <Link2 size={16} />
                          </button>
                          {timelinePreviewOrderId === order.id && (
                            <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm" onClick={(event) => event.stopPropagation()}>
                              <div className="w-full max-w-md max-h-[80vh] overflow-hidden rounded-xl border border-border bg-card shadow-2xl" onClick={(event) => event.stopPropagation()}>
                                <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3">
                                  <h3 className="text-sm font-semibold text-text">Order Timeline</h3>
                                  <button
                                    type="button"
                                    onClick={(event) => {
                                      event.stopPropagation()
                                      setTimelinePreviewOrderId(null)
                                    }}
                                    className="text-xs text-text-secondary hover:text-text"
                                  >
                                    Close
                                  </button>
                                </div>
                                <div className="max-h-[calc(80vh-120px)] overflow-y-auto p-4">
                                  <p className="text-sm text-text-secondary">Customer</p>
                                  <p className="text-sm font-medium text-text">{order.customerName}</p>
                                  <div className="mt-3 rounded-lg border border-border/70 bg-background p-3">
                                    <div className="flex items-center justify-between gap-3">
                                      <span className="text-xs font-medium uppercase tracking-wide text-text-secondary">Current Status</span>
                                      <span className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold ${ORDER_STATUS_CONFIG[order.status].bgColor} ${ORDER_STATUS_CONFIG[order.status].color} ${ORDER_STATUS_CONFIG[order.status].borderColor}`}>
                                        {ORDER_STATUS_CONFIG[order.status].label}
                                      </span>
                                    </div>
                                    <div className="mt-3 space-y-2">
                                      {order.timeline.map((event, index) => (
                                        <div key={`${event.status}-${index}`} className="rounded-md border border-border/60 bg-card/60 p-2">
                                          <div className="flex items-center justify-between gap-2">
                                            <p className="text-sm font-medium text-text">{event.label}</p>
                                            <span className="text-[10px] uppercase tracking-wide text-text-secondary">{event.status}</span>
                                          </div>
                                          {event.timestamp && (
                                            <p className="mt-1 text-[11px] text-text-secondary/80">
                                              {formatTimelineTimestamp(event.timestamp)}
                                            </p>
                                          )}
                                        </div>
                                      ))}
                                    </div>
                                  </div>
                                </div>
                                <div className="border-t border-border px-4 py-3">
                                  <button
                                    type="button"
                                    onClick={(event) => {
                                      event.stopPropagation()
                                      setTimelinePreviewOrderId(null)
                                    }}
                                    className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-text hover:border-primary/50 hover:text-primary"
                                  >
                                    Close
                                  </button>
                                </div>
                              </div>
                            </div>
                          )}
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

      <Modal isOpen={!!selectedOrder} onClose={() => setSelectedOrder(null)} title={`Order ${selectedOrder?.orderNumber}`} size="lg">
        {selectedOrder && (
          <div className="space-y-6">
            <div className="grid grid-cols-2 gap-4 p-4 rounded-lg bg-background border border-border">
              <div>
                <p className="text-xs text-text-secondary">Customer</p>
                <p className="text-sm text-text">{selectedOrder.customerName}</p>
              </div>
              <div>
                <p className="text-xs text-text-secondary">Total</p>
                <p className="text-sm font-medium text-primary">{formatINR(selectedOrder.total)}</p>
              </div>
            </div>
            <OrderProgress status={selectedOrder.status} />
            <div>
              <h4 className="text-sm font-medium text-text mb-2">Order Items</h4>
              <div className="space-y-2">
                {selectedOrder.items.map((item, idx) => (
                  <div key={idx} className="flex justify-between items-center p-3 rounded-lg bg-background border border-border">
                    <div>
                      <p className="text-sm font-medium text-text">{item.productName}</p>
                      <p className="text-xs text-text-secondary">Quantity: {item.quantity}</p>
                    </div>
                    <p className="text-sm font-medium text-primary">{formatINR(item.price * item.quantity)}</p>
                  </div>
                ))}
              </div>
            </div>
            <div>
              <h4 className="text-sm font-medium text-text mb-4">Order Timeline</h4>
              <OrderTimeline timeline={selectedOrder.timeline} currentStatus={selectedOrder.status} />
            </div>
          </div>
        )}
      </Modal>
    </div>
  )
}
