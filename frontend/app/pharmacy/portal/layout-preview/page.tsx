import { notFound } from "next/navigation"
import { OwnerDashboard } from "@/components/pharmacy/owner-dashboard"

export default function LayoutPreview() {
  if (process.env.NODE_ENV !== "development") notFound()
  return <OwnerDashboard preview application={{ application_id: "", pharmacy_name: "Pharmacy admin portal", pharmasync_id: "Not connected", license_number: "", phone: "", status: "", email: "" }} />
}
