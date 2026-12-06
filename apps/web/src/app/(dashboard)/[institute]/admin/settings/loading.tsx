import Skeleton from "@/components/common/Skeleton";

export default function SystemSettingsLoading() {
  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <Skeleton className="h-12 w-80 rounded-xl" shimmer />
      {Array.from({ length: 3 }).map((_, i) => (
        <Skeleton key={i} className="h-36 w-full rounded-2xl" shimmer />
      ))}
    </div>
  );
}
