import { useCallback, useEffect, useMemo, useState } from 'react'
import { Edit2, Package, Trash2 } from 'lucide-react'
import { Breadcrumb } from '@/components/ui/Breadcrumb'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { ConfirmModal } from '@/components/ui/ConfirmModal'
import { EmptyState } from '@/components/ui/EmptyState'
import { ExportCsvButton } from '@/components/ui/ExportCsvButton'
import { ImageUpload } from '@/components/ui/ImageUpload'
import { Input } from '@/components/ui/Input'
import { PageSearchInput } from '@/components/ui/PageSearchInput'
import { Modal } from '@/components/ui/Modal'
import { Pagination } from '@/components/ui/Pagination'
import { FunnelSortSelect } from '@/components/ui/FunnelSortSelect'
import { PageSkeleton } from '@/components/ui/Skeleton'
import { CheckboxMultiSelect } from '@/components/ui/CheckboxMultiSelect'
import { Select } from '@/components/ui/Select'
import { Switch } from '@/components/ui/Switch'
import { useAsyncList } from '@/hooks/useAsyncList'
import { useDeepLinkRecord } from '@/hooks/useDeepLinkRecord'
import { usePagination } from '@/hooks/usePagination'
import { useToast } from '@/hooks/useToast'
import { orderService } from '@/services/orderService'
import { productService } from '@/services/productService'
import { categoryService } from '@/services/categoryService'
import { exportToCsv } from '@/utils/exportCsv'
import { formatINR } from '@/utils/format'
import { getProductImages, normalizeProductImages } from '@/utils/productImages'
import type { Category, Product } from '@/types'

type SortOption =
  | 'newest'
  | 'oldest'
  | 'name-asc'
  | 'name-desc'
  | 'stock-asc'
  | 'stock-desc'

type ProductForm = Omit<Product, 'id' | 'createdAt' | 'compatibleDeviceIds'>

const emptyProduct: ProductForm = {
  name: '',
  sku: '',
  description: '',
  mrp: 0,
  price: 0,
  categoryId: '',
  categoryName: '',
  subcategoryId: '',
  skinType: '',
  variant: '',
  stock: 0,
  status: 'active',
  image: '',
  images: [],
  tags: [],
}

function isProductInStock(product: Product): boolean {
  return product.status === 'active' && product.stock > 0
}

function getStockStatus(product: Product): {
  label: string
  variant: 'success' | 'danger'
} {
  return isProductInStock(product)
    ? { label: 'In Stock', variant: 'success' }
    : { label: 'Out of Stock', variant: 'danger' }
}

function computeStats(items: Product[]) {
  const inStock = items.filter(isProductInStock).length
  return {
    total: items.length,
    inStock,
    outOfStock: items.length - inStock,
  }
}

function sortProducts(items: Product[], sort: SortOption): Product[] {
  const sorted = [...items]
  switch (sort) {
    case 'oldest':
      return sorted.sort((a, b) => a.createdAt.localeCompare(b.createdAt))
    case 'name-asc':
      return sorted.sort((a, b) => a.name.localeCompare(b.name))
    case 'name-desc':
      return sorted.sort((a, b) => b.name.localeCompare(a.name))
    case 'stock-asc':
      return sorted.sort((a, b) => a.stock - b.stock)
    case 'stock-desc':
      return sorted.sort((a, b) => b.stock - a.stock)
    case 'newest':
    default:
      return sorted.sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  }
}

function updateProductInList(
  list: Product[],
  productId: string,
  status: Product['status'],
): Product[] {
  return list.map((p) => (p.id === productId ? { ...p, status } : p))
}

function getProductDisplayId(product: Product): string {
  return product.sku || `PRD-${product.id.slice(-6).padStart(6, '0')}`
}

function getProductMrp(product: Product): number {
  return product.mrp ?? product.price
}

const pageActionButtonClass =
  'px-4 py-2 bg-primary text-white rounded-lg shrink-0'

const emeraldButtonClass =
  'bg-emerald-500 hover:bg-emerald-600 text-white shadow-lg shadow-emerald-500/20 border-0'

const SKINS_CATEGORY_NAME = 'Skins'

const DEFAULT_VARIANTS_BY_CATEGORY: Record<string, string[]> = {
  '1': ['Transparent', 'Plain', 'Premium Matte', 'Premium Embossed'],
  '2': ['Hard Case', 'Soft Case'],
  '3': ['Clear', 'Matte', 'Privacy'],
}

function isSkinsCategory(categoryId: string, categories: Category[]): boolean {
  const category = categories.find((c) => c.id === categoryId)
  return category?.name === SKINS_CATEGORY_NAME
}

export default function Products() {
  const toast = useToast()
  const [search, setSearch] = useState('')
  const [sort, setSort] = useState<SortOption>('newest')
  const [allProducts, setAllProducts] = useState<Product[]>([])
  const [soldCounts, setSoldCounts] = useState<Record<string, number>>({})
  const [modalOpen, setModalOpen] = useState(false)
  const [deleteModalOpen, setDeleteModalOpen] = useState(false)
  const [editingProduct, setEditingProduct] = useState<Product | null>(null)
  const [deletingProduct, setDeletingProduct] = useState<Product | null>(null)
  const [form, setForm] = useState<ProductForm>(emptyProduct)
  const [categories, setCategories] = useState<Category[]>(() =>
    categoryService.getAllSync(),
  )
  const [selectedSubcategoryIds, setSelectedSubcategoryIds] = useState<
    string[]
  >([])
  const [selectedVariantIds, setSelectedVariantIds] = useState<string[]>([])
  const [saving, setSaving] = useState(false)
  const [togglingId, setTogglingId] = useState<string | null>(null)

  const refreshCategories = useCallback(() => {
    setCategories(categoryService.getAllSync())
  }, [])

  const activeCategories = useMemo(
    () => categories.filter((c) => c.status === 'active'),
    [categories],
  )

  const availableSubcategories = useMemo(
    () =>
      (
        categories.find((c) => c.id === form.categoryId)?.subcategories ?? []
      ).filter((s) => s.status === 'active'),
    [categories, form.categoryId],
  )

  const availableVariants = useMemo(() => {
    if (selectedSubcategoryIds.length === 0) return []
    const variantNames = new Set<string>()
    for (const subId of selectedSubcategoryIds) {
      const sub = availableSubcategories.find((s) => s.id === subId)
      const names = sub?.variants?.length
        ? sub.variants
        : (DEFAULT_VARIANTS_BY_CATEGORY[form.categoryId] ?? [])
      names.forEach((name) => variantNames.add(name))
    }
    return Array.from(variantNames).map((name) => ({
      value: name,
      label: name,
    }))
  }, [form.categoryId, selectedSubcategoryIds, availableSubcategories])

  const {
    items: products,
    setItems,
    loading,
    setLoading,
    reload: loadProducts,
  } = useAsyncList(
    () => (search ? productService.search(search) : productService.getAll()),
    [search],
  )

  const refreshAllProducts = useCallback(async () => {
    const data = await productService.getAll()
    setAllProducts(data)
    return data
  }, [])

  useEffect(() => {
    refreshCategories()
    refreshAllProducts()
    orderService.getAll().then((orders) => {
      const counts: Record<string, number> = {}
      for (const order of orders) {
        for (const item of order.items) {
          counts[item.productId] = (counts[item.productId] ?? 0) + item.quantity
        }
      }
      setSoldCounts(counts)
    })
  }, [refreshAllProducts, refreshCategories])

  const sortedProducts = useMemo(
    () => sortProducts(products, sort),
    [products, sort],
  )
  const stats = useMemo(() => computeStats(allProducts), [allProducts])

  const { page, totalPages, paginatedItems, goToPage, total } = usePagination(
    sortedProducts,
    10,
  )

  const openCreate = () => {
    refreshCategories()
    setEditingProduct(null)
    setForm(emptyProduct)
    setSelectedSubcategoryIds([])
    setSelectedVariantIds([])
    setModalOpen(true)
  }

  const openEdit = useCallback(
    (product: Product) => {
      refreshCategories()
      setEditingProduct(product)
      setForm({
        name: product.name,
        sku: product.sku,
        description: product.description,
        mrp: getProductMrp(product),
        price: product.price,
        categoryId: product.categoryId,
        categoryName: product.categoryName,
        subcategoryId: product.subcategoryId || '',
        skinType: product.skinType || '',
        variant: product.variant || '',
        stock: product.stock,
        status: product.status,
        image: product.image,
        images: getProductImages(product),
        tags: product.tags,
      })
      setSelectedSubcategoryIds(
        product.subcategoryId ? [product.subcategoryId] : [],
      )
      setSelectedVariantIds(product.variant ? [product.variant] : [])
      setModalOpen(true)
    },
    [refreshCategories],
  )

  const openDelete = useCallback((product: Product) => {
    setDeletingProduct(product)
    setDeleteModalOpen(true)
  }, [])

  const { rowHighlightClass } = useDeepLinkRecord({
    items: sortedProducts,
    getId: (p) => p.id,
    onOpen: (product) => {
      const idx = sortedProducts.findIndex((p) => p.id === product.id)
      if (idx >= 0) goToPage(Math.floor(idx / 10) + 1)
      openEdit(product)
    },
  })

  const handleSave = async () => {
    setSaving(true)
    try {
      const subcategoryIds =
        selectedSubcategoryIds.length > 0 ? selectedSubcategoryIds : ['']
      const variantIds =
        selectedVariantIds.length > 0 ? selectedVariantIds : ['']
      const { image, images } = normalizeProductImages({ images: form.images })
      const payload = {
        ...form,
        image,
        images,
        compatibleDeviceIds: editingProduct?.compatibleDeviceIds ?? [],
      }
      if (editingProduct) {
        await productService.update(editingProduct.id, {
          ...payload,
          subcategoryId: selectedSubcategoryIds[0] || undefined,
          variant: selectedVariantIds[0] || undefined,
        })
        toast.success('Product updated successfully')
      } else {
        const createdSkus: string[] = []
        for (const subcategoryId of subcategoryIds) {
          for (const variant of variantIds) {
            const created = await productService.create({
              ...payload,
              subcategoryId: subcategoryId || undefined,
              variant: variant || undefined,
              sku: '',
            })
            createdSkus.push(created.sku)
          }
        }
        toast.success(
          createdSkus.length > 1
            ? `Created ${createdSkus.length} products`
            : `Product created — ID: ${createdSkus[0]}`,
        )
      }
      setModalOpen(false)
      await loadProducts()
      await refreshAllProducts()
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async () => {
    if (!deletingProduct) return
    const deletedId = deletingProduct.id
    setSaving(true)
    try {
      await productService.delete(deletedId)
      toast.success('Product deleted')
      setDeleteModalOpen(false)
      setDeletingProduct(null)
      if (editingProduct?.id === deletedId) {
        setModalOpen(false)
        setEditingProduct(null)
      }
      await loadProducts()
      await refreshAllProducts()
    } finally {
      setSaving(false)
    }
  }

  const handleToggleStatus = async (productId: string, active: boolean) => {
    const nextStatus: Product['status'] = active ? 'active' : 'inactive'
    const previousProducts = products
    const previousAllProducts = allProducts

    setTogglingId(productId)
    setItems((prev) => updateProductInList(prev, productId, nextStatus))
    setAllProducts((prev) => updateProductInList(prev, productId, nextStatus))

    try {
      await productService.update(productId, { status: nextStatus })
      toast.success(
        active ? 'Product marked in stock' : 'Product marked out of stock',
      )
    } catch {
      setItems(previousProducts)
      setAllProducts(previousAllProducts)
      toast.error('Failed to update product status')
    } finally {
      setTogglingId(null)
    }
  }

  const handleCategoryChange = (categoryId: string) => {
    const cat = categories.find((c) => c.id === categoryId)
    setForm({
      ...form,
      categoryId,
      categoryName: cat?.name || '',
      subcategoryId: '',
      skinType: '',
      variant: '',
    })
    setSelectedSubcategoryIds([])
    setSelectedVariantIds([])
  }

  const showSkinsTypeField =
    form.categoryId && isSkinsCategory(form.categoryId, categories)

  const handleSubcategoryChange = (subcategoryIds: string[]) => {
    setSelectedSubcategoryIds(subcategoryIds)
    setForm({
      ...form,
      subcategoryId: subcategoryIds[0] || '',
      variant: '',
    })
    setSelectedVariantIds([])
  }

  const handleExportCsv = () => {
    if (sortedProducts.length === 0) {
      toast.error('No products to export')
      return
    }
    exportToCsv('products-export', sortedProducts, [
      { header: 'Product ID', value: (p) => getProductDisplayId(p) },
      { header: 'Product Name', value: (p) => p.name },
      { header: 'Category', value: (p) => p.categoryName },
      {
        header: 'Subcategory',
        value: (p) =>
          p.subcategoryId
            ? categoryService.getSubcategoryName(p.subcategoryId)
            : '',
      },
      { header: 'Size', value: (p) => p.variant ?? '' },
      { header: 'MRP (INR)', value: (p) => getProductMrp(p) },
      { header: 'Price (INR)', value: (p) => p.price },
      { header: 'Stock', value: (p) => p.stock },
      { header: 'Sold', value: (p) => soldCounts[p.id] ?? 0 },
      { header: 'Status', value: (p) => getStockStatus(p).label },
      {
        header: 'Active',
        value: (p) => (p.status === 'active' ? 'Yes' : 'No'),
      },
      { header: 'Tags', value: (p) => p.tags.join('; ') },
    ])
    toast.success(`Exported ${sortedProducts.length} products`)
  }

  if (loading && products.length === 0 && allProducts.length === 0)
    return <PageSkeleton />

  return (
    <div className='space-y-6'>
      <div className='flex items-start justify-between gap-4'>
        <Breadcrumb items={[{ label: 'Products' }]} />
        <button
          type='button'
          onClick={openCreate}
          className={pageActionButtonClass}
        >
          + Add Product
        </button>
      </div>

      <div className='grid grid-cols-1 md:grid-cols-3 gap-4'>
        <Card>
          <div className='p-6'>
            <p className='text-sm text-text-secondary'>Total Products</p>
            <h2 className='text-3xl font-bold text-text'>{stats.total}</h2>
          </div>
        </Card>
        <Card>
          <div className='p-6'>
            <p className='text-sm text-text-secondary'>In Stock</p>
            <h2 className='text-3xl font-bold text-green-500'>
              {stats.inStock}
            </h2>
          </div>
        </Card>
        <Card>
          <div className='p-6'>
            <p className='text-sm text-text-secondary'>Out of Stock</p>
            <h2 className='text-3xl font-bold text-primary'>
              {stats.outOfStock}
            </h2>
          </div>
        </Card>
      </div>

      <Card>
        <div className='flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 mb-6'>
          <PageSearchInput
            placeholder='Search products...'
            value={search}
            onChange={(e) => {
              setLoading(true)
              setSearch(e.target.value)
            }}
            wrapperClassName='w-full lg:max-w-md'
          />
          <div className='flex flex-wrap items-center gap-3 lg:justify-end'>
            <ExportCsvButton
              onClick={handleExportCsv}
              disabled={sortedProducts.length === 0}
            />
            <FunnelSortSelect
              value={sort}
              onChange={(value) => setSort(value as SortOption)}
              options={[
                { value: 'newest', label: 'Newest First' },
                { value: 'oldest', label: 'Oldest First' },
                { value: 'name-asc', label: 'Name A–Z' },
                { value: 'name-desc', label: 'Name Z–A' },
                { value: 'stock-asc', label: 'Stock Low–High' },
                { value: 'stock-desc', label: 'Stock High–Low' },
              ]}
            />
          </div>
        </div>

        {sortedProducts.length === 0 ? (
          <EmptyState
            icon={Package}
            title='No Products Found'
            description='Start building your catalog with premium skins, cases, and accessories.'
            actionLabel='Add Product'
            onAction={openCreate}
          />
        ) : (
          <>
            <div className='overflow-x-auto -mx-6 px-6'>
              <table className='w-full table-fixed min-w-[960px]'>
                <colgroup>
                  {Array.from({ length: 9 }).map((_, i) => (
                    <col key={i} className='w-[11.11%]' />
                  ))}
                </colgroup>
                <thead>
                  <tr>
                    <th className='text-center py-3 px-2 border-b border-border text-xs font-medium text-text-secondary uppercase tracking-wide whitespace-nowrap'>
                      Product ID
                    </th>
                    <th className='text-center py-3 px-2 border-b border-border text-xs font-medium text-text-secondary uppercase tracking-wide whitespace-nowrap'>
                      Product Name
                    </th>
                    <th className='text-center py-3 px-2 border-b border-border text-xs font-medium text-text-secondary uppercase tracking-wide whitespace-nowrap'>
                      MRP
                    </th>
                    <th className='text-center py-3 px-2 border-b border-border text-xs font-medium text-text-secondary uppercase tracking-wide whitespace-nowrap'>
                      Discount %
                    </th>
                    <th className='text-center py-3 px-2 border-b border-border text-xs font-medium text-text-secondary uppercase tracking-wide whitespace-nowrap'>
                      Price
                    </th>
                    <th className='text-center py-3 px-2 border-b border-border text-xs font-medium text-text-secondary uppercase tracking-wide whitespace-nowrap'>
                      Stock
                    </th>
                    <th className='text-center py-3 px-2 border-b border-border text-xs font-medium text-text-secondary uppercase tracking-wide whitespace-nowrap'>
                      Sold
                    </th>
                    <th className='text-center py-3 px-2 border-b border-border text-xs font-medium text-text-secondary uppercase tracking-wide whitespace-nowrap'>
                      Status
                    </th>
                    <th className='text-center py-3 px-2 border-b border-border text-xs font-medium text-text-secondary uppercase tracking-wide whitespace-nowrap'>
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {paginatedItems.map((product) => (
                    <tr
                      key={product.id}
                      id={`record-${product.id}`}
                      className={`hover:bg-white/[0.02] transition-colors ${rowHighlightClass(product.id)}`}
                    >
                      <td className='py-3 px-2 border-b border-border/50 text-xs font-mono text-text-secondary whitespace-nowrap align-middle text-center'>
                        {getProductDisplayId(product)}
                      </td>
                      <td
                        className='py-3 px-2 border-b border-border/50 text-sm font-semibold text-text truncate align-middle text-center'
                        title={product.name}
                      >
                        {product.name}
                      </td>
                      <td className='py-3 px-2 border-b border-border/50 text-sm text-text tabular-nums whitespace-nowrap align-middle text-center'>
                        {formatINR(getProductMrp(product))}
                      </td>
                      <td className='py-3 px-2 border-b border-border/50 text-sm font-medium text-emerald-400 tabular-nums whitespace-nowrap align-middle text-center'>
                        {getProductMrp(product) > 0
                          ? `${Math.round(((getProductMrp(product) - product.price) / getProductMrp(product)) * 100)}%`
                          : '0%'}
                      </td>
                      <td className='py-3 px-2 border-b border-border/50 text-sm text-text tabular-nums whitespace-nowrap align-middle text-center'>
                        {formatINR(product.price)}
                      </td>
                      <td
                        className={`py-3 px-2 border-b border-border/50 text-sm font-medium tabular-nums whitespace-nowrap align-middle text-center ${product.stock <= 10 ? 'text-red-400' : 'text-text'}`}
                      >
                        {product.stock}
                      </td>
                      <td className='py-3 px-2 border-b border-border/50 text-sm text-text-secondary tabular-nums whitespace-nowrap align-middle text-center'>
                        {soldCounts[product.id] ?? 0}
                      </td>
                      <td className='py-3 px-2 border-b border-border/50 align-middle text-center'>
                        <div className='flex justify-center'>
                          <Switch
                            checked={product.status === 'active'}
                            disabled={togglingId === product.id}
                            onChange={(active) =>
                              handleToggleStatus(product.id, active)
                            }
                            label={`Toggle ${product.name} stock status`}
                          />
                        </div>
                      </td>
                      <td className='py-3 px-2 border-b border-border/50 align-middle text-center'>
                        <div className='flex items-center justify-center gap-0.5'>
                          <button
                            type='button'
                            onClick={() => openEdit(product)}
                            className='p-1.5 rounded-lg text-text-secondary hover:text-emerald-400 hover:bg-emerald-500/10 transition-colors'
                            aria-label={`Edit ${product.name}`}
                          >
                            <Edit2 size={16} />
                          </button>
                          <button
                            type='button'
                            onClick={(e) => {
                              e.stopPropagation()
                              openDelete(product)
                            }}
                            className='p-1.5 rounded-lg text-text-secondary hover:text-red-400 hover:bg-red-500/10 transition-colors'
                            aria-label={`Delete ${product.name}`}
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
            <Pagination
              page={page}
              totalPages={totalPages}
              total={total}
              onPageChange={goToPage}
            />
          </>
        )}
      </Card>

      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingProduct ? 'Edit Product' : 'Add Product'}
        size='xl'
      >
        <div className='grid grid-cols-1 lg:grid-cols-[1fr_280px] gap-6'>
          <div className='space-y-4 pr-1'>
            {editingProduct ? (
              <Input
                label='Product ID'
                value={getProductDisplayId(editingProduct)}
                readOnly
                className='font-mono text-text-secondary'
              />
            ) : (
              <p className='text-sm text-text-secondary px-1'>
                Product ID will be generated automatically when you save.
              </p>
            )}
            <Input
              label='Product Name'
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder='e.g., Whey Protein Isolate'
            />
            <div>
              <label
                htmlFor='product-description'
                className='block text-sm font-medium text-text-secondary mb-2'
              >
                Description
              </label>
              <textarea
                id='product-description'
                value={form.description}
                onChange={(e) =>
                  setForm({ ...form, description: e.target.value })
                }
                placeholder='Detailed product description...'
                rows={3}
                className='w-full px-4 py-2.5 bg-background border border-border rounded-lg text-text placeholder:text-text-secondary/50 focus:outline-none focus:border-primary/50 focus:ring-1 focus:ring-primary/30 transition-all duration-200 resize-y min-h-[88px]'
              />
            </div>
            <Select
              label='Category'
              value={form.categoryId}
              onChange={(e) => handleCategoryChange(e.target.value)}
              placeholder='Select category'
              options={activeCategories.map((c) => ({
                value: c.id,
                label: c.name,
              }))}
            />
            {form.categoryId && (
              <CheckboxMultiSelect
                label='Subcategory'
                options={availableSubcategories.map((sub) => ({
                  value: sub.id,
                  label: sub.name,
                }))}
                selectedIds={selectedSubcategoryIds}
                onChange={handleSubcategoryChange}
                placeholder='Select subcategories'
                emptyMessage='No subcategories available for this category.'
              />
            )}
            {showSkinsTypeField && (
              <Input
                label='Type of Skins'
                value={form.skinType || ''}
                onChange={(e) => setForm({ ...form, skinType: e.target.value })}
                placeholder='e.g., Transparent, Matte, Carbon Fiber'
              />
            )}
            {form.categoryId && selectedSubcategoryIds.length > 0 && (
              <CheckboxMultiSelect
                label='Sizes'
                options={availableVariants}
                selectedIds={selectedVariantIds}
                onChange={setSelectedVariantIds}
                placeholder='Select sizes'
                emptyMessage='No sizes available for this subcategory.'
              />
            )}
            <Input
              label='MRP (₹)'
              type='number'
              min={199}
              max={2499}
              value={form.mrp || ''}
              onChange={(e) =>
                setForm({ ...form, mrp: Number(e.target.value) })
              }
              placeholder='e.g., 2999'
            />
            <Input
              label='Price (₹)'
              type='number'
              min={199}
              max={2499}
              value={form.price || ''}
              onChange={(e) =>
                setForm({ ...form, price: Number(e.target.value) })
              }
              placeholder='e.g., 2499'
            />
            <Input
              label='Stock Count'
              type='number'
              value={form.stock || ''}
              onChange={(e) =>
                setForm({ ...form, stock: Number(e.target.value) })
              }
              placeholder='e.g., 100'
            />
            <div>
              <span className='block text-sm font-medium text-text-secondary mb-2'>
                Status
              </span>
              <div className='flex items-center gap-3 px-4 py-3 bg-background border border-border rounded-lg'>
                <Switch
                  checked={form.status === 'active'}
                  onChange={(active) =>
                    setForm({ ...form, status: active ? 'active' : 'inactive' })
                  }
                  label='Product active status'
                />
                <span className='text-sm text-text-secondary'>
                  {form.status === 'active' ? 'In Stock' : 'Out of Stock'}
                </span>
              </div>
            </div>
          </div>

          <ImageUpload
            values={form.images ?? []}
            onChange={(images) => setForm({ ...form, images })}
          />
        </div>

        <div className='flex flex-wrap items-center justify-between gap-3 pt-6 mt-6 border-t border-border'>
          {editingProduct ? (
            <button
              type='button'
              onClick={() => openDelete(editingProduct)}
              className='p-2 rounded-lg text-text-secondary hover:text-red-400 hover:bg-red-500/10 transition-colors'
              aria-label={`Delete ${editingProduct.name}`}
            >
              <Trash2 size={16} />
            </button>
          ) : (
            <span />
          )}
          <div className='flex justify-end gap-3 ml-auto'>
            <Button variant='secondary' onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button
              onClick={handleSave}
              isLoading={saving}
              className={emeraldButtonClass}
            >
              Save Product
            </Button>
          </div>
        </div>
      </Modal>

      <ConfirmModal
        isOpen={deleteModalOpen}
        onClose={() => setDeleteModalOpen(false)}
        onConfirm={handleDelete}
        title='Delete Product'
        message='Are you sure you want to delete?'
        isLoading={saving}
      />
    </div>
  )
}
