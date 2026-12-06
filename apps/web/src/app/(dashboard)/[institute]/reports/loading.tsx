import Skeleton from "@/components/common/Skeleton";

export default function ReportsLoading() {
  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      <Skeleton className="h-12 w-96 rounded-xl" shimmer />
      <div className="grid gap-6 lg:grid-cols-[300px_1fr]">
        <div className="space-y-3">
          {Array.from({ length: 7 }).map((_, i) => (
            <Skeleton key={i} className="h-[74px] w-full rounded-2xl" shimmer />
          ))}
        </div>
        <div className="space-y-6">
          <Skeleton className="h-28 w-full rounded-2xl" shimmer />
          <Skeleton className="h-96 w-full rounded-2xl" shimmer />
        </div>
      </div>
    </div>
  );
}
