"use client";

import { useState } from "react";
import Link from "next/link";
import type { Assessment } from "@/lib/patient-dashboard/api";
import RecordDialog from "./RecordDialog";
import s from "./dashboard.module.css";

export default function MedicalRecords({ records }: { records: Assessment[] }) {
  const [query, setQuery] = useState("");
  const [opened, setOpened] = useState<Assessment | null>(null);
  const reports = records.filter(record =>
    record.type === "diabetes" &&
    record.prediction?.schema_version === "diabetes-v2" &&
    record.prediction.confirmed === true &&
    Array.isArray(record.prediction.measurements) &&
    record.prediction.measurements.length > 0
  );
  const visible = reports.filter(record =>
    [record.condition, record.date, record.prediction?.method].join(" ").toLowerCase().includes(query.trim().toLowerCase())
  );
  return <section className={s.panel}>
    <h2>Saved laboratory reports</h2>
    <p>Review the measurements you confirmed when entering results or uploading a report. Original uploads are not retained.</p>
    <div className={s.filters}><input aria-label="Search saved reports" placeholder="Search saved reports" value={query} onChange={event => setQuery(event.target.value)} /></div>
    {visible.map(record => <button key={record.id} className={s.record} onClick={() => setOpened(record)}>
      {record.condition} · {record.date || "Date unavailable"}
    </button>)}
    {!visible.length && <p>{reports.length ? "No matching reports." : "You have no saved laboratory reports."}</p>}
    <Link href="/dashboard/prescriptions">View uploaded prescriptions</Link>
    {opened && <RecordDialog record={opened} onClose={() => setOpened(null)} />}
  </section>;
}
