"use client"

import { UserTable } from "@/components/admin/user-table"

export default function UsersPage() {
  return (
    <UserTable
      title="User Management"
      description="Patients, pharmacists and physicians: account status, verification and restrictions."
    />
  )
}
