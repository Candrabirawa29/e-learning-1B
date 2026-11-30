import { Skeleton } from "@/components/ui/skeleton";

export default function BreathingLoading() {
  return (
    <div className="space-y-6 max-w-5xl mx-auto pb-12">
      <div className="space-y-2 border-b pb-4">
        <Skeleton className="h-8 w-72" />
        <Skeleton className="h-4 w-96" />
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
        <Skeleton className="h-24 rounded-xl" />
        <Skeleton className="h-24 rounded-xl" />
        <Skeleton className="h-24 rounded-xl" />
      </div>
      <Skeleton className="h-96 rounded-xl" />
    </div>
  );
}
