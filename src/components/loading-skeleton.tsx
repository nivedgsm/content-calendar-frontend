export function SkeletonBlock({ className = '' }: { className?: string }) {
  return <div aria-hidden="true" className={`rounded-lg bg-slate-200/80 motion-safe:animate-pulse ${className}`} />;
}

export function SkeletonRows({ label = 'Loading data' }: { label?: string }) {
  return (
    <div role="status" className="space-y-4 p-5 print-hide">
      <span className="sr-only">{label}</span>
      <SkeletonBlock className="h-4 w-1/2" />
      <SkeletonBlock className="h-4 w-3/4" />
      <SkeletonBlock className="h-4 w-2/5" />
    </div>
  );
}

export default function LoadingSkeleton({ calendar = false }: { calendar?: boolean }) {
  return (
    <div role="status" className="mx-auto max-w-[1500px] space-y-6 px-5 py-8 md:px-9 print-hide">
      <span className="sr-only">Loading page</span>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="w-full max-w-xs space-y-3">
          <SkeletonBlock className="h-8 w-3/4" />
          <SkeletonBlock className="h-4 w-full" />
        </div>
        <SkeletonBlock className="h-10 w-28" />
      </div>
      {calendar ? (
        <div className="panel grid grid-cols-7 gap-px overflow-hidden p-3">
          {Array.from({ length: 35 }, (_, index) => (
            <SkeletonBlock key={index} className="h-12 rounded-sm sm:h-20" />
          ))}
        </div>
      ) : (
        <div className="panel space-y-4 p-5">
          {[0, 1, 2, 3, 4].map(row => <SkeletonBlock key={row} className="h-12 w-full" />)}
        </div>
      )}
    </div>
  );
}
