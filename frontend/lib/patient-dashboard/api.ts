import { authFetch, getToken } from "@/lib/auth-client";

export class DashboardApiError extends Error {
  constructor(message: string, public status: number) {
    super(message);
    this.name = "DashboardApiError";
  }
}

export type Assessment = {
  id: string;
  type: string;
  date: string;
  condition: string;
  inputs: Record<string, unknown> | null;
  prediction: Record<string, unknown> | null;
  recommendations: string[];
};

export type DashboardData = {
  name: string;
  assessments: Assessment[];
};

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

async function getJson(
  path: string,
  token: string,
  signal?: AbortSignal,
): Promise<unknown> {
  const response = await authFetch(path, {
    headers: { Authorization: `Bearer ${token}` },
    cache: "no-store",
    signal,
  });

  if (!response.ok) {
    throw new DashboardApiError(
      response.status === 401
        ? "Your session expired. Please log in again."
        : "Your records could not be loaded. Please try again.",
      response.status,
    );
  }

  return response.json();
}

export const dashboardApi = {
  async load(signal?: AbortSignal): Promise<DashboardData> {
    const token = getToken();

    if (!token) {
      throw new DashboardApiError("Please log in.", 401);
    }

    const [user, history] = await Promise.all([
      getJson("/users/me", token, signal),
      getJson("/dashboard-history", token, signal),
    ]);

    if (!isObject(user) || !Array.isArray(history)) {
      throw new Error("The backend returned an unexpected response.");
    }

    const assessments: Assessment[] = history.map((record) => {
      if (!isObject(record) || typeof record.id !== "string") {
        throw new Error("The backend returned an invalid assessment.");
      }

      return {
        id: record.id,
        type: typeof record.type === "string" ? record.type : "Assessment",
        date: typeof record.created_at === "string" ? record.created_at : typeof record.date === "string" ? record.date : "",
        condition:
          typeof record.condition === "string"
            ? record.condition
            : "Result unavailable",
        inputs: isObject(record.inputs) ? record.inputs : null,
        prediction: isObject(record.prediction) ? record.prediction : null,
        recommendations: Array.isArray(record.recommendations)
          ? record.recommendations.filter(
              (item): item is string => typeof item === "string",
            )
          : [],
      };
    });

    return {
      name:
        [user.firstName, user.lastName]
          .filter((part) => typeof part === "string" && part.trim())
          .join(" ") || "Your account",
      assessments,
    };
  },
};