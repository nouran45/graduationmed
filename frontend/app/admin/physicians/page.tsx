"use client"

import { UserTable } from "@/components/admin/user-table"

export default function PhysiciansPage() {
  return (
    <UserTable
      fixedRole="physician"
      title="Physician Management"
      description="Registered physicians and their account status."
    />
  )
}
