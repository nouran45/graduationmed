import { apiJson, ApiError, getToken } from "@/lib/auth-client"

export type PharmacyApplication = {
  application_id: string; pharmacy_name: string; pharmasync_id: string
  license_number?: string; phone?: string; status: string; email?: string
}

export class PharmacySessionRequiredError extends Error {
  constructor() {
    super("Please sign in to continue.")
    this.name = "PharmacySessionRequiredError"
  }
}

export async function pharmacyRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  if (!getToken()) throw new PharmacySessionRequiredError()
  try {
    return await apiJson<T>(path, { ...init, cache: "no-store" })
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) {
      throw new PharmacySessionRequiredError()
    }
    throw error
  }
}
