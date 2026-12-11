import { Skeleton } from "@/components/ui/skeleton";

export default function MedicalHistoryLoading() {
  return (
    <div className="flex flex-col gap-6">
      <div className="space-y-2"><Skeleton className="h-8 w-56" /><Skeleton className="h-4 w-96 max-w-full" /></div>
      <div className="grid gap-3 sm:grid-cols-3">{Array.from({ length: 3 }).map((_, index) => <Skeleton key={index} className="h-20 rounded-2xl" />)}</div>
      <Skeleton className="h-[440px] w-full rounded-2xl" />
    </div>
  );
}
