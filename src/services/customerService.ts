import type { Customer, OrderItem } from '@/types'
import { customers as initialCustomers, products } from '@/data/mockData'
import { orderService } from './orderService'
import { loadFromStorage, saveToStorage, STORAGE_KEYS } from '@/utils/storage'
import { simulateDelay } from '@/utils/serviceHelpers'

let customersStore: Customer[] = loadFromStorage(STORAGE_KEYS.customers, initialCustomers)

function persist(): void {
  saveToStorage(STORAGE_KEYS.customers, customersStore)
}

export const customerService = {
  async getAll(): Promise<Customer[]> {
    await simulateDelay(300)
    // Recompute totals from orders to ensure totals are accurate
    for (let i = 0; i < customersStore.length; i++) {
      const c = customersStore[i]
      const orders = await orderService.getByCustomerId(c.id)
      const totalSpent = orders.reduce((s, o) => s + o.total, 0)
      const totalOrders = orders.length
      const latest = orders.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())[0]
      customersStore[i] = {
        ...c,
        totalSpent,
        totalOrders,
        lastOrderDate: latest ? latest.createdAt : c.lastOrderDate,
      }
    }
    persist()
    return [...customersStore]
  },

  async getById(id: string): Promise<Customer | undefined> {
    await simulateDelay(200)
    return customersStore.find((c) => c.id === id)
  },

  async create(customer: Omit<Customer, 'id' | 'totalOrders' | 'totalSpent' | 'lastOrderDate'>): Promise<Customer> {
    await simulateDelay(400)
    const newCustomer: Customer = {
      ...customer,
      id: String(Date.now()),
      totalOrders: 0,
      totalSpent: 0,
      lastOrderDate: new Date().toISOString().split('T')[0],
    }
    customersStore = [newCustomer, ...customersStore]
    persist()
    return newCustomer
  },

  async update(id: string, updates: Partial<Customer>): Promise<Customer> {
    await simulateDelay(400)
    const index = customersStore.findIndex((c) => c.id === id)
    if (index === -1) throw new Error('Customer not found')
    customersStore[index] = { ...customersStore[index], ...updates }
    persist()
    return customersStore[index]
  },

  async delete(id: string): Promise<void> {
    await simulateDelay(300)
    customersStore = customersStore.filter((c) => c.id !== id)
    persist()
  },

  async getPurchaseHistory(customerId: string) {
    await simulateDelay(300)
    return orderService.getByCustomerId(customerId)
  },

  async seedCustomerIfEmpty(customerId: string): Promise<void> {
    await simulateDelay(200)
    const orders = await orderService.getByCustomerId(customerId)
    if (orders.length > 0) return
    // create a small sample order for the customer
    const customer = customersStore.find((c) => c.id === customerId)
    if (!customer) return
    const sampleItems: OrderItem[] = []
    // pick up to 2 products deterministically
    const start = Number(customerId) % products.length
    for (let i = 0; i < 2; i++) {
      const p = products[(start + i) % products.length]
      sampleItems.push({ productId: p.id, productName: p.name, quantity: 1, price: p.price })
    }
    const newOrder = await orderService.createForCustomer(customer, sampleItems)
    // update customer totals based on all orders
    const updatedOrders = await orderService.getByCustomerId(customerId)
    const totalSpent = updatedOrders.reduce((s, o) => s + o.total, 0)
    const totalOrders = updatedOrders.length
    const latest = updatedOrders.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())[0]
    const idx = customersStore.findIndex((c) => c.id === customerId)
    if (idx !== -1) {
      customersStore[idx] = {
        ...customersStore[idx],
        totalSpent,
        totalOrders,
        lastOrderDate: latest ? latest.createdAt : customersStore[idx].lastOrderDate,
      }
      persist()
    }
  },

  async getWishlist(customerId: string) {
    await simulateDelay(150)
    const start = Number(customerId) % products.length
    return [products[start], products[(start + 2) % products.length]]
  },

  async getCart(customerId: string) {
    await simulateDelay(150)
    const start = (Number(customerId) + 3) % products.length
    return [products[start]]
  },

  async getStatistics() {
    await simulateDelay(200)
    const total = customersStore.length
    const active = customersStore.filter((c) => c.status === 'active').length
    const totalRevenue = customersStore.reduce((sum, c) => sum + c.totalSpent, 0)
    const avgSpent = total > 0 ? totalRevenue / total : 0
    return { total, active, inactive: total - active, totalRevenue, avgSpent }
  },
}
