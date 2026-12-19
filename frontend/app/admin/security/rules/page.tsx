"use client"

import React, { useState } from "react"
import { RefreshCw } from "lucide-react"

import { useAdminQuery } from "@/lib/lib/admin-api"
import { SEC } from "@/lib/security/dashboard"
import { Btn, PageHeader, Panel, QueryState, formatNumber } from "@/components/admin/ui"
import { Mono, Pill, RuleResultBadge, SecurityNav, WindowSelect } from "@/components/admin/security"

type Rule = {
  rule_id: string
  title: string
  expected: string
  source: string
  permitted: string[]
  forbidden: string[]
  attempts: string[]
  notes: string
  counts: Record<string, number>
}

export default function SecurityRulesPage() {
  const [hours, setHours] = useState("168")
  const q = useAdminQuery<{ window_hours: number; rules: Rule[]; results: Record<string, string> }>(SEC.rules(Number(hours)))

  return (
    <>
      <PageHeader
        title="Context rules"
        description="The access rules MediCheck enforces, and how each decision in the window was judged. The rules monitor and explain; the backend enforces access before an operation completes."
        actions={
          <>
            <WindowSelect value={hours} onChange={setHours} />
            <Btn variant="outline" onClick={q.reload}>
              <RefreshCw className={`h-4 w-4 ${q.loading ? "animate-spin" : ""}`} /> Refresh
            </Btn>
          </>
        }
      />
      <SecurityNav />

      <QueryState {...q}>
        {q.data && (
          <>
            <div className="mb-4 flex flex-wrap gap-x-5 gap-y-2 text-xs text-slate-600">
              {Object.entries(q.data.results).map(([k, v]) => (
                <span key={k} className="inline-flex items-center gap-1.5">
                  <RuleResultBadge result={k} /> {v}
                </span>
              ))}
            </div>
            <div className="grid gap-4 lg:grid-cols-2">
              {q.data.rules.map((r) => (
                <Panel
                  key={r.rule_id}
                  title={`${r.rule_id} · ${r.title}`}
                  description={r.expected}
                  actions={r.counts.violation ? <Pill tone="red">{r.counts.violation} violations</Pill> : undefined}
                >
                  <div className="mb-3 flex flex-wrap gap-2">
                    {r.rule_id === "SESS-01" ? (
                      <>
                        <Pill tone="violet">{formatNumber(r.counts.sessions || 0)} sessions flagged</Pill>
                        <Pill tone="slate">{formatNumber(r.counts.suspicious || 0)} address changes</Pill>
                      </>
                    ) : (
                      ["pass", "blocked", "violation", "unknown"].map((k) => (
                        <span key={k} className="inline-flex items-center gap-1.5 text-sm">
                          <RuleResultBadge result={k} />
                          <span className="font-medium text-slate-900">{formatNumber(r.counts[k] || 0)}</span>
                        </span>
                      ))
                    )}
                  </div>
                  {r.rule_id !== "SESS-01" && (
                    <div className="space-y-1 text-xs text-slate-600">
                      <p>
                        <span className="font-medium text-slate-700">Permitted: </span>
                        {r.permitted.length ? r.permitted.map((x) => <Mono key={x}>{x} </Mono>) : "none (every allowed event is a violation)"}
                      </p>
                      <p>
                        <span className="font-medium text-slate-700">Forbidden: </span>
                        {r.forbidden.map((x) => <Mono key={x}>{x} </Mono>)}
                      </p>
                      {r.attempts.length > 0 && (
                        <p>
                          <span className="font-medium text-slate-700">Counted as attempts when denied: </span>
                          {r.attempts.map((x) => <Mono key={x}>{x} </Mono>)}
                        </p>
                      )}
                    </div>
                  )}
                  {r.notes && <p className="mt-2 text-xs text-slate-500">{r.notes}</p>}
                  <p className="mt-2 text-[11px] text-slate-400">Enforced in: {r.source}</p>
                </Panel>
              ))}
            </div>
          </>
        )}
      </QueryState>
    </>
  )
}
