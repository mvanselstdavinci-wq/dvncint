import { formatHours } from "@/lib/format";
import { cn } from "@/lib/utils";

export function FreeHours({ hours }: { hours: number }) {
  return (
    <span className={cn("font-medium tabular-nums", hours <= 0 ? "text-destructive" : hours >= 8 ? "text-emerald-700" : "")}>
      {formatHours(hours)}
    </span>
  );
}
