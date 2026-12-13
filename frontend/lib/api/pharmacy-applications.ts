const API_BASE = (process.env.NEXT_PUBLIC_API_BASE_URL || "http://127.0.0.1:8000").replace(/\/$/, "")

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

// Error that keeps the HTTP status so callers can still inspect it.
export class PharmacyRequestError extends Error {
  status: number
  constructor(message: string, status: number) {
    super(message)
    this.name = "PharmacyRequestError"
    this.status = status
  }
}

function errorMessage(body: unknown, status: number): string {
  const detail = (body as { detail?: unknown } | null)?.detail
  if (typeof detail === "string") return detail
  if (Array.isArray(detail)) {
    return detail
      .map((item: any) => `${Array.isArray(item?.loc) ? item.loc.join(".") : "Error"}: ${item?.msg ?? "Invalid value"}`)
      .join("\n")
  }
  const message = (body as { message?: unknown } | null)?.message
  if (typeof message === "string") return message
  return `Request failed with status ${status}.`
}

function readToken(): string | null {
  // localStorage does not exist during server rendering.
  if (typeof window === "undefined") return null
  try {
    const token = window.localStorage.getItem("access_token")
    return token && token !== "undefined" && token !== "null" ? token : null
  } catch {
    return null
  }
}

// Calls the FastAPI backend with the same token and base URL as the login page.
export async function pharmacyRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = readToken()
  if (!token) throw new PharmacySessionRequiredError()

  const headers = new Headers(init.headers)
  headers.set("Accept", "application/json")
  headers.set("Authorization", `Bearer ${token}`)
  if (init.body && !headers.has("Content-Type")) headers.set("Content-Type", "application/json")

  const url = /^https?:\/\//i.test(path) ? path : `${API_BASE}${path.startsWith("/") ? path : `/${path}`}`

  let response: Response
  try {
    response = await fetch(url, { ...init, headers, cache: "no-store" })
  } catch {
    throw new PharmacyRequestError(
      `Cannot reach the server at ${API_BASE}. Check that the backend is running and that this page's origin is allowed by CORS.`,
      0,
    )
  }

  // 401 = missing/expired/revoked session. A 403 is a permission problem and
  // must NOT be reported as "please sign in".
  if (response.status === 401) throw new PharmacySessionRequiredError()

  if (!response.ok) {
    const body: unknown = await response.json().catch(() => null)
    const route = path.split("?")[0]
    throw new PharmacyRequestError(`${errorMessage(body, response.status)} (${response.status} ${route})`, response.status)
  }

  if (response.status === 204) return undefined as T
  return (await response.json()) as T
}