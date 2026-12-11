
import { DiabetesRiskPredictor } from "@/components/diabetes-risk-predictor";
import Link from "next/link";
import { ArrowLeft, Activity } from "lucide-react";

export default function DiabetesPage() {
  return (
    <main className="min-h-screen bg-[#F5F7FA] text-[#002855]">
      <div className="mx-auto max-w-5xl px-5 py-8 sm:px-10">

        <Link
          href="/dashboard"
          className="mb-6 inline-flex items-center gap-2 text-sm font-semibold text-[#002855] hover:text-[#00843D]"
        >
          <ArrowLeft size={17} />
          Back to dashboard
        </Link>

        <header className="mb-8 rounded-2xl bg-[#002855] p-7 text-white sm:p-10">
          <div className="mb-5 flex items-center gap-2 text-sm text-green-200">
            <Activity size={20} />
            SHIFAI HEALTH SERVICES
          </div>

          <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">
            Diabetes Assessment
          </h1>

          <p className="mt-3 max-w-2xl leading-relaxed text-slate-200">
            Understand your blood sugar results by entering
            laboratory measurements or uploading a recent
            blood test report.
          </p>
        </header>

        <DiabetesRiskPredictor laboratoryOnly />

        <footer className="mt-8 border-t border-slate-200 py-5 text-sm text-slate-500">
          This assessment supports clinical screening and
          does not replace a confirmed medical diagnosis.
        </footer>

      </div>
    </main>
  );
}
