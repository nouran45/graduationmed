"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { dashboardApi, type Assessment, type DashboardData } from "@/lib/patient-dashboard/api";

interface DashboardDataContextValue {
  data: DashboardData | null;
  records: Assessment[];
  loading: boolean;
  error: string | null;
  refresh: () => void;
}

const DashboardDataContext = createContext<DashboardDataContextValue | null>(null);

export function DashboardDataProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [requestKey, setRequestKey] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);

    dashboardApi
      .load(controller.signal)
      .then((result) => {
        if (!controller.signal.aborted) setData(result);
      })
      .catch((caught) => {
        if (!controller.signal.aborted) {
          setError(caught instanceof Error ? caught.message : "Your health information could not be loaded.");
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [requestKey]);

  const refresh = useCallback(() => setRequestKey((value) => value + 1), []);
  const records = useMemo(
    () => [...(data?.assessments ?? [])].sort((a, b) => (Date.parse(b.date) || 0) - (Date.parse(a.date) || 0)),
    [data],
  );

  const value = useMemo(
    () => ({ data, records, loading, error, refresh }),
    [data, records, loading, error, refresh],
  );

  return <DashboardDataContext.Provider value={value}>{children}</DashboardDataContext.Provider>;
}

export function useDashboardData() {
  const context = useContext(DashboardDataContext);
  if (!context) throw new Error("useDashboardData must be used inside DashboardDataProvider.");
  return context;
}
