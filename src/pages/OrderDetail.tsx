import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import { Breadcrumb } from '@/components/ui/Breadcrumb'
import { Card, CardHeader } from '@/components/ui/Card'
import { ProductThumbnail } from '@/components/ui/ProductThumbnail'
import { Select } from '@/components/ui/Select'
import { PageSkeleton } from '@/components/ui/Skeleton'
import { customers } from '@/data/mockData'
import { orderService } from '@/services/orderService'
import { ORDER_STATUS_CONFIG, orderStatusOptions } from '@/utils/orderStatus'
import { formatINR } from '@/utils/format'
import { useToast } from '@/hooks/useToast'
import type { Order } from '@/types'

const orderTimelineStatuses: Order['status'][] = [
  'pending',
  'design_ready',
  'printing',
  'quality_check',
  'packed',
  'shipped',
  'delivered',
  'cancelled',
]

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

function formatDateParts(createdAt: string) {
  const date = new Date(createdAt)
  return {
    date: date.toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    }),
    time: date.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
  }
}

function formatShippingAddress(customerId: string, city?: string, state?: string) {
  const numericId = Number.parseInt(customerId, 10) || 1
  const houseNumber = 100 + (numericId * 7) % 900
  const streetNames = ['MG Road', 'Brigade Road', 'Linking Road', 'Park Street', 'Anna Salai']
  const street = streetNames[numericId % streetNames.length]
  const resolvedCity = city ?? 'Bengaluru'
  const resolvedState = state ?? 'Karnataka'

  return [`Flat ${houseNumber}, ${street}`, `${resolvedCity}, ${resolvedState}`, 'India'].join('\n')
}

export default function OrderDetail() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const toast = useToast()
  const [order, setOrder] = useState<Order | null>(null)
  const [loading, setLoading] = useState(true)
  const [updating, setUpdating] = useState(false)

  useEffect(() => {
    if (!id) {
      navigate('/orders')
      return
    }

    let active = true

    orderService.getById(id).then((data) => {
      if (!active) return
      if (!data) {
        navigate('/orders')
        return
      }
      setOrder(data)
      setLoading(false)
    })

    return () => {
      active = false
    }
  }, [id, navigate])

  if (loading) return <PageSkeleton />
  if (!order) return null

  const dateParts = formatDateParts(order.createdAt)
  const subtotal = order.items.reduce((sum, item) => sum + item.price * item.quantity, 0)
  const statusConfig = ORDER_STATUS_CONFIG[order.status]
  const customer = customers.find((entry) => entry.id === order.customerId)
  const shippingAddress = formatShippingAddress(order.customerId, customer?.city, customer?.state)
  const activeStage = order.status
  const timelineEventMap = new Map(order.timeline.map((event) => [event.status, event]))

  const handleStatusChange = async (nextStatus: Order['status']) => {
    if (nextStatus === activeStage) return

    setUpdating(true)
    try {
      const updated = await orderService.updateStatus(order.id, nextStatus)
      setOrder(updated)
      toast.success(`Order status updated to ${ORDER_STATUS_CONFIG[nextStatus].label}`)
    } catch {
      toast.error('Failed to update order status')
    } finally {
      setUpdating(false)
    }
  }

  return (
    <div className="space-y-6">
      <Breadcrumb items={[{ label: 'Orders', href: '/orders' }, { label: order.orderNumber }]} />

      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="flex items-start gap-3">
          <button
            onClick={() => navigate('/orders')}
            className="mt-1 p-1.5 rounded-lg text-text-secondary hover:text-text hover:bg-white/5 transition-colors"
            aria-label="Back to orders"
          >
            <ArrowLeft size={18} />
          </button>
          <div>
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="text-2xl font-extrabold tracking-tight text-text">{order.orderNumber}</h1>
              <span
                className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-bold tracking-wide uppercase border ${statusConfig.bgColor} ${statusConfig.color} ${statusConfig.borderColor}`}
              >
                {statusConfig.label}
              </span>
            </div>
            <p className="text-sm text-text-secondary mt-1">
              {dateParts.date} · {dateParts.time}
            </p>
          </div>
        </div>

        <div className="w-full max-w-xs rounded-xl border border-border bg-background p-4 lg:mt-1">
          <p className="text-xs font-medium uppercase tracking-wide text-text-secondary mb-2">Update Status</p>
          <Select
            value={activeStage}
            onChange={(e) => handleStatusChange(e.target.value as Order['status'])}
            options={orderStatusOptions}
            disabled={updating}
            className="w-full"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-[1fr_340px] gap-6 items-start">
        <div className="space-y-6">
          <Card>
            <CardHeader title="Order Details" subtitle="Products, quantity, price, subtotal and total" />
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-border">
                    <th className="text-left py-3 px-4 text-xs font-medium text-text-secondary uppercase">Product</th>
                    <th className="text-center py-3 px-4 text-xs font-medium text-text-secondary uppercase">Quantity</th>
                    <th className="text-right py-3 px-4 text-xs font-medium text-text-secondary uppercase">Price</th>
                    <th className="text-right py-3 px-4 text-xs font-medium text-text-secondary uppercase">Sub Total</th>
                  </tr>
                </thead>
                <tbody>
                  {order.items.map((item, index) => {
                    const lineTotal = item.price * item.quantity
                    return (
                      <tr key={`${item.productId}-${index}`} className="border-b border-border/50">
                        <td className="py-2 px-3">
                          <div className="flex items-center gap-2">
                            <ProductThumbnail categoryName="Accessories" tags={['order']} size="sm" />
                            <p className="text-sm font-medium text-text">{item.productName}</p>
                          </div>
                        </td>
                        <td className="py-2 px-3 text-center text-sm text-text">{item.quantity}</td>
                        <td className="py-2 px-3 text-right text-sm text-text">{formatINR(item.price)}</td>
                        <td className="py-2 px-3 text-right text-sm font-medium text-text">{formatINR(lineTotal)}</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>

            <div className="mt-6 flex justify-end">
              <div className="w-full max-w-xs space-y-2 rounded-xl border border-border bg-background p-4">
                <div className="flex items-center justify-between text-sm text-text-secondary">
                  <span>Subtotal</span>
                  <span className="text-text font-medium">{formatINR(subtotal)}</span>
                </div>
                <div className="pt-2 border-t border-border flex items-center justify-between text-base font-bold">
                  <span className="text-text">Total</span>
                  <span className="text-primary">{formatINR(order.total)}</span>
                </div>
              </div>
            </div>
          </Card>

          <Card>
            <CardHeader
              title="Order Timeline"
              subtitle="Pending, design ready, printing, quality check, packed, shipped, delivered and cancelled"
            />
            <div className="overflow-x-auto">
              <div className="flex items-start min-w-[820px] py-1">
                {orderTimelineStatuses.map((stage, index) => {
                  const event = timelineEventMap.get(stage)
                  const isActive = activeStage === stage
                  const isComplete = Boolean(event) && !isActive

                  return (
                    <div key={stage} className="flex items-start flex-1 min-w-0 group">
                      <div className="flex flex-col items-center text-center min-w-[90px] px-1">
                        <div
                          className={`h-6 w-6 rounded-full flex items-center justify-center border ${
                            isActive
                              ? 'bg-primary/20 border-primary/40 text-primary'
                              : isComplete
                                ? 'bg-emerald-500/20 border-emerald-500/30 text-emerald-400'
                                : 'bg-background border-border text-text-secondary'
                          }`}
                        >
                          <span className="text-[10px] font-bold">{index + 1}</span>
                        </div>
                        <p className={`mt-1 text-[11px] font-medium leading-tight ${isActive ? 'text-primary' : 'text-text'}`}>
                          {ORDER_STATUS_CONFIG[stage].label}
                        </p>
                        <p className="text-[10px] text-text-secondary mt-0.25">
                          {isActive ? 'Current' : isComplete ? 'Completed' : 'Pending'}
                        </p>
                        {event?.timestamp && (
                          <p className="mt-0.5 text-[9px] text-text-secondary/70 whitespace-nowrap opacity-0 transition-opacity duration-200 group-hover:opacity-100">
                            {formatTimelineTimestamp(event.timestamp)}
                          </p>
                        )}
                      </div>
                      {index < orderTimelineStatuses.length - 1 && (
                        <div className={`flex-1 border-t border-dashed mx-1 translate-y-3 ${isComplete ? 'border-primary/40' : 'border-border'}`} />
                      )}
                    </div>
                  )
                })}
              </div>
            </div>
          </Card>
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader title="Customer Details" subtitle="Name and contact information" />
            <div className="space-y-4">
              <div>
                <p className="text-xs text-text-secondary">Name</p>
                <p className="text-sm font-medium text-text">{customer?.name ?? order.customerName}</p>
              </div>
              <div>
                <p className="text-xs text-text-secondary">Contact Info</p>
                <p className="text-sm font-medium text-text break-all">{order.customerEmail}</p>
                <p className="text-sm text-text-secondary mt-1">{customer?.phone ?? 'N/A'}</p>
              </div>
            </div>
          </Card>

          <Card>
            <CardHeader title="Shipping Address" />
            <p className="whitespace-pre-line text-sm text-text-secondary leading-6">{shippingAddress}</p>
          </Card>
        </div>
      </div>
    </div>
  )
}