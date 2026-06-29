import { useEffect, useMemo, useState } from 'react'
import { Edit3, Shield } from 'lucide-react'
import { Breadcrumb } from '@/components/ui/Breadcrumb'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardHeader } from '@/components/ui/Card'
import { ConfirmModal } from '@/components/ui/ConfirmModal'
import { Input } from '@/components/ui/Input'
import { Modal } from '@/components/ui/Modal'
import { PageSearchInput } from '@/components/ui/PageSearchInput'
import { SegmentedToggle } from '@/components/ui/SegmentedToggle'
import { StatCard } from '@/components/ui/StatCard'

import { ToggleSwitch } from '@/components/ui/ToggleSwitch'
import { roleLabels } from '@/data/mockData'
import { staffService } from '@/services/staffService'
import type { StaffMember, StaffRole } from '@/types'

const roleOptions = [
  { value: 'super_admin', label: 'Super Admin' },
  { value: 'admin', label: 'Admin' },
  { value: 'manager', label: 'Manager' },
  { value: 'staff', label: 'Staff' },
]

const staffPermissionOptions = [
  { value: 'product.add', label: 'Product Create' },
  { value: 'product.edit', label: 'Product Edit' },
  { value: 'product.delete', label: 'Product Delete' },
  { value: 'category.add', label: 'Category Create' },
  { value: 'category.edit', label: 'Category Edit' },
  { value: 'category.delete', label: 'Category Delete' },
  { value: 'subcategory.add', label: 'Subcategory Create' },
  { value: 'subcategory.edit', label: 'Subcategory Edit' },
  { value: 'subcategory.delete', label: 'Subcategory Delete' },
  { value: 'staff.add', label: 'Staff Create' },
  { value: 'staff.remove', label: 'Staff Remove' },
]

const roleColors: Record<StaffRole, string> = {
  super_admin: 'primary',
  admin: 'info',
  manager: 'warning',
  staff: 'purple',
}

export default function Staff() {
  const [staff, setStaff] = useState<StaffMember[]>([])
  const [search, setSearch] = useState('')
  const [selectedStaff, setSelectedStaff] = useState<StaffMember | null>(null)
  const [showModal, setShowModal] = useState(false)
  const [isCreateMode, setIsCreateMode] = useState(false)
  const [staffForm, setStaffForm] = useState<Omit<StaffMember, 'id' | 'joinedAt'>>({
    name: '',
    email: '',
    role: 'staff',
    department: '',
    status: 'active',
    permissions: [],
  })
  const [showConfirmModal, setShowConfirmModal] = useState(false)
  const [confirmAction, setConfirmAction] = useState<'block' | 'unblock' | null>(null)
  const [activeTab, setActiveTab] = useState<'details' | 'permissions'>('details')
  const [isConfirmLoading, setIsConfirmLoading] = useState(false)
const [roleFilter, setRoleFilter] = useState<StaffRole | null>(null)

  useEffect(() => {
    loadStaff()
  }, [])

  const loadStaff = async () => {
    const data = await staffService.getAll()
    setStaff(data)
  }

 const filteredStaff = useMemo(() => {
  return staff.filter(
    (member) =>
      (!roleFilter || member.role === roleFilter) &&
      (member.name.toLowerCase().includes(search.toLowerCase()) ||
        member.email.toLowerCase().includes(search.toLowerCase()) ||
        member.department.toLowerCase().includes(search.toLowerCase()))
  )
}, [staff, search, roleFilter])

  const handleRoleChange = async (id: string, newRole: StaffRole) => {
    await staffService.updateRole(id, newRole)
    setSelectedStaff((prev) => (prev ? { ...prev, role: newRole } : null))
    loadStaff()
  }

  const togglePermission = async (permission: string) => {
    if (isCreateMode) {
      setStaffForm((prev) => {
        const currentPermissions = prev.permissions || []
        const newPermissions = currentPermissions.includes(permission)
          ? currentPermissions.filter((p) => p !== permission)
          : [...currentPermissions, permission]
        return { ...prev, permissions: newPermissions }
      })
      return
    }

    if (!selectedStaff) return

    const currentPermissions = selectedStaff.permissions || []
    const newPermissions = currentPermissions.includes(permission)
      ? currentPermissions.filter((p) => p !== permission)
      : [...currentPermissions, permission]

    const updatedStaff = await staffService.updatePermissions(selectedStaff.id, newPermissions)
    setSelectedStaff(updatedStaff)
    await loadStaff()
  }

  const openStaffDetails = (member: StaffMember) => {
    setSelectedStaff(member)
    setIsCreateMode(false)
    setActiveTab('details')
    setShowModal(true)
  }

  const openCreateStaff = (role: StaffRole = 'staff') => {
    setSelectedStaff(null)
    setIsCreateMode(true)
    setStaffForm({
      name: '',
      email: '',
      role,
      department: '',
      status: 'active',
      permissions: [],
    })
    setActiveTab('details')
    setShowModal(true)
  }

  const closeModal = () => {
    setShowModal(false)
    setSelectedStaff(null)
    setIsCreateMode(false)
    setActiveTab('details')
  }

  const handleToggleStaffStatus = () => {
    if (!selectedStaff) return
    setConfirmAction(selectedStaff.status === 'active' ? 'block' : 'unblock')
    setShowConfirmModal(true)
  }

  const confirmToggleStaffStatus = async () => {
    if (!selectedStaff || !confirmAction) return
    setIsConfirmLoading(true)

    const newStatus = confirmAction === 'block' ? 'inactive' : 'active'
    await staffService.updateStatus(selectedStaff.id, newStatus)
    setSelectedStaff((prev) => (prev ? { ...prev, status: newStatus } : null))
    await loadStaff()

    setIsConfirmLoading(false)
    setShowConfirmModal(false)
  }

  const handleCreateStaff = async () => {
    const newStaff = await staffService.create(staffForm)
    setSelectedStaff(newStaff)
    setIsCreateMode(false)
    setShowModal(false)
    await loadStaff()
  }

  const renderDetailsTab = () => {
    const activeStaff = isCreateMode ? staffForm : selectedStaff

    return (
      <div className="space-y-4">
        <div className="rounded-3xl border border-border bg-card p-5 relative">
          {isCreateMode ? (
            <div className="grid gap-4">
              <Input
                label="Name"
                value={staffForm.name}
                onChange={(e) => setStaffForm({ ...staffForm, name: e.target.value })}
              />
              <Input
                label="Email"
                type="email"
                value={staffForm.email}
                onChange={(e) => setStaffForm({ ...staffForm, email: e.target.value })}
              />
              <Input
                label="Department"
                value={staffForm.department}
                onChange={(e) => setStaffForm({ ...staffForm, department: e.target.value })}
              />
              <div className="grid gap-4">
                <div className="flex items-center justify-between gap-4 rounded-3xl border border-border bg-card p-5">
                  <div>
                    <p className="text-sm font-medium text-text-secondary">Status</p>
                    <p className="text-xs text-text-secondary">Toggle active or inactive for the new staff member.</p>
                  </div>
                  <ToggleSwitch
                    checked={staffForm.status === 'active'}
                    onChange={() =>
                      setStaffForm((prev) => ({
                        ...prev,
                        status: prev.status === 'active' ? 'inactive' : 'active',
                      }))
                    }
                    ariaLabel="Staff status toggle"
                  />
                </div>

                <div className="rounded-3xl border border-border bg-card p-5">
                  <p className="text-sm font-medium text-text-secondary">Role assignment</p>
                  <div className="mt-4 grid gap-3">
                    {roleOptions.map((option) => (
                      <button
                        key={option.value}
                        type="button"
                        onClick={() => setStaffForm((prev) => ({ ...prev, role: option.value as StaffRole }))}
                        className={`w-full rounded-2xl border px-4 py-3 text-left text-sm font-medium transition-colors duration-200 ${
                          staffForm.role === option.value
                            ? 'border-primary/40 bg-primary/10 text-primary'
                            : 'border-border bg-background text-text-secondary hover:border-primary/30 hover:bg-white/5 hover:text-text'
                        }`}
                      >
                        {option.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="flex items-start justify-between">
              <div>
                <p className="text-sm font-medium text-text-secondary">Staff information</p>
                <div className="mt-3 space-y-2">
                  <p className="text-sm font-medium text-text">{selectedStaff?.name}</p>
                  <p className="text-xs text-text-secondary">{selectedStaff?.email}</p>
                  <p className="text-xs text-text-secondary">{selectedStaff?.department}</p>
                </div>
              </div>
              <Button
                variant={selectedStaff?.status === 'active' ? 'secondary' : 'primary'}
                size="sm"
                onClick={handleToggleStaffStatus}
                className="absolute bottom-5 right-5 text-xs"
              >
                {selectedStaff?.status === 'active' ? 'Block' : 'Unblock'}
              </Button>
            </div>
          )}
        </div>

        {!isCreateMode && (
          <div className="flex items-center gap-2 flex-wrap">
            <Badge variant={roleColors[selectedStaff?.role ?? 'staff'] as 'primary' | 'info' | 'warning' | 'default'}>
              {roleLabels[selectedStaff?.role ?? 'staff']}
            </Badge>
            <Badge variant={selectedStaff?.status === 'active' ? 'success' : 'default'}>
              {selectedStaff?.status}
            </Badge>
          </div>
        )}

        {!isCreateMode ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="rounded-3xl border border-border bg-card p-5">
              <p className="text-sm font-medium text-text-secondary">Role assignment</p>
              <div className="mt-4 grid gap-3">
                {roleOptions.map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => {
                      if (isCreateMode) {
                        setStaffForm((prev) => ({ ...prev, role: option.value as StaffRole }))
                      } else if (selectedStaff) {
                        handleRoleChange(selectedStaff.id, option.value as StaffRole)
                      }
                    }}
                    className={`w-full rounded-2xl border px-4 py-3 text-left text-sm font-medium transition-colors duration-200 ${
                      activeStaff?.role === option.value
                        ? 'border-primary/40 bg-primary/10 text-primary'
                        : 'border-border bg-background text-text-secondary hover:border-primary/30 hover:bg-white/5 hover:text-text'
                    }`}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="rounded-3xl border border-border bg-card p-5">
              <p className="text-sm font-medium text-text-secondary">Summary</p>
              <div className="mt-4 grid gap-4 sm:grid-cols-3">
                <div className="rounded-2xl bg-white/5 p-4">
                  <p className="text-xs uppercase tracking-wide text-text-secondary">Role</p>
                  <p className="mt-2 text-lg font-semibold text-text">{roleLabels[activeStaff?.role ?? 'staff']}</p>
                </div>
                <div className="rounded-2xl bg-white/5 p-4">
                  <p className="text-xs uppercase tracking-wide text-text-secondary">Status</p>
                  <p className="mt-2 text-lg font-semibold text-text">{activeStaff?.status}</p>
                </div>
                <div className="rounded-2xl bg-white/5 p-4">
                  <p className="text-xs uppercase tracking-wide text-text-secondary">Permissions</p>
                  <p className="mt-2 text-lg font-semibold text-text">{activeStaff?.permissions.length ?? 0}</p>
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="rounded-3xl border border-border bg-card p-5">
            <p className="text-sm font-medium text-text-secondary">Summary</p>
            <div className="mt-4 grid gap-4 sm:grid-cols-3">
              <div className="rounded-2xl bg-white/5 p-4">
                <p className="text-xs uppercase tracking-wide text-text-secondary">Role</p>
                <p className="mt-2 text-lg font-semibold text-text">{roleLabels[activeStaff?.role ?? 'staff']}</p>
              </div>
              <div className="rounded-2xl bg-white/5 p-4">
                <p className="text-xs uppercase tracking-wide text-text-secondary">Status</p>
                <p className="mt-2 text-lg font-semibold text-text">{activeStaff?.status}</p>
              </div>
              <div className="rounded-2xl bg-white/5 p-4">
                <p className="text-xs uppercase tracking-wide text-text-secondary">Permissions</p>
                <p className="mt-2 text-lg font-semibold text-text">{activeStaff?.permissions.length ?? 0}</p>
              </div>
            </div>
          </div>
        )}
      </div>
    )
  }

  const renderPermissionsTab = () => {
    const activePermissions = isCreateMode
      ? staffForm.permissions
      : selectedStaff?.permissions || []

    return (
      <div className="space-y-4">
        <p className="text-sm text-text-secondary">Enable or disable permissions for this staff member.</p>
        <div className="grid gap-3 sm:grid-cols-2">
          {staffPermissionOptions.map((option) => {
            const enabled = activePermissions.includes(option.value) || activePermissions.includes('all')
            return (
              <label
                key={option.value}
                className="flex items-center justify-between gap-4 rounded-3xl border border-border bg-card p-4"
              >
                <div>
                  <p className="text-sm font-medium text-text">{option.label}</p>
                  <p className="text-xs text-text-secondary">Can {option.label.toLowerCase()}</p>
                </div>
                <ToggleSwitch
                  checked={enabled}
                  onChange={() => togglePermission(option.value)}
                  ariaLabel={`${option.label} permission toggle`}
                />
              </label>
            )
          })}
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <Breadcrumb items={[{ label: 'Staff' }]} />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        {roleOptions.map(({ value, label }) => {
          const count = staff.filter((s) => s.role === value).length
          return (
    <StatCard
  key={value}
  title={label}
  value={count}
  icon={Shield}
  className={`min-h-[180px] cursor-pointer transition-all ${
    roleFilter === value ? 'border-primary' : ''
  }`}
  onClick={() => setRoleFilter(prev => prev === value ? null : value as StaffRole)}
/>
          )
        })}
      </div>

      <Card>
       <CardHeader
  title="Staff Members"
  subtitle={`${filteredStaff.length} team members`}
  action={
    <Button onClick={() => openCreateStaff()}>
      + Add Staff
    </Button>
  }
/>
        <div className="mb-6">
          <PageSearchInput
            placeholder="Search staff..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <div className="space-y-3">
          {filteredStaff.map((member) => (
            <div
              key={member.id}
              className="flex items-center justify-between rounded-2xl border border-border bg-background/40 p-4 hover:bg-background/60 transition-colors"
            >
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-full bg-primary/20">
                  <span className="text-sm font-semibold text-primary">{member.name.charAt(0)}</span>
                </div>
                <div>
                  <p className="text-sm font-medium text-text">{member.name}</p>
                  <p className="text-xs text-text-secondary">{member.email} · {member.department}</p>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <Badge variant={roleColors[member.role] as 'primary' | 'info' | 'warning' | 'default'}>
                  {roleLabels[member.role]}
                </Badge>
                <Badge variant={member.status === 'active' ? 'success' : 'default'}>
                  {member.status}
                </Badge>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => openStaffDetails(member)}
                  className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-3 py-2 text-sm font-medium text-text hover:border-primary/40 hover:bg-white/5"
                >
                  <Edit3 size={16} />
                  Manage
                </Button>
              </div>
            </div>
          ))}
        </div>
      </Card>

      <Modal
        isOpen={showModal}
        onClose={closeModal}
        title={`${selectedStaff?.name || ''}`}
        size="xl"
      >
        <SegmentedToggle
          options={[
            { value: 'details', label: 'Details' },
            { value: 'permissions', label: 'Permissions' },
          ]}
          value={activeTab}
          onChange={(value) => setActiveTab(value as 'details' | 'permissions')}
        />
        {activeTab === 'details' && renderDetailsTab()}
        {activeTab === 'permissions' && renderPermissionsTab()}
        {isCreateMode && (
          <Button onClick={handleCreateStaff} className="w-full mt-4">
            Create Staff
          </Button>
        )}
      </Modal>

      <ConfirmModal
        isOpen={showConfirmModal}
        title={confirmAction === 'block' ? 'Block Staff Member' : 'Unblock Staff Member'}
        message={
          confirmAction === 'block'
            ? `Are you sure you want to block ${selectedStaff?.name}? They will not be able to access the system.`
            : `Are you sure you want to unblock ${selectedStaff?.name}? They will regain access to the system.`
        }
        onConfirm={confirmToggleStaffStatus}
        onClose={() => setShowConfirmModal(false)}
        isLoading={isConfirmLoading}
      />
    </div>
  )
}
