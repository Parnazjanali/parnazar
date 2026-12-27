import { cva, type VariantProps } from "class-variance-authority";
import type * as React from "react";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-bold transition-colors focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 whitespace-nowrap",
  {
    variants: {
      variant: {
        default:
          "border-transparent bg-[#3B0B14]/8 text-[#3B0B14] dark:bg-[#DFB76C]/15 dark:text-[#DFB76C]",
        secondary:
          "border-[#3B0B14]/10 bg-[#FAF5EE] text-[#3B0B14] dark:bg-zinc-800 dark:text-zinc-100",
        destructive:
          "border-rose-200/80 bg-rose-50 text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-300",
        outline:
          "border-[#580F1F]/15 bg-white text-[#3B0B14] dark:border-white/10 dark:bg-transparent dark:text-zinc-200",
        success:
          "border-emerald-200/80 bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800/40",
        warning:
          "border-amber-200/80 bg-amber-50 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800/40",
        gold: "border-[#C5A059]/35 bg-[#C5A059]/10 text-[#8B6A28] dark:border-[#DFB76C]/30 dark:bg-[#DFB76C]/10 dark:text-[#DFB76C]",
        crimson:
          "border-[#6E1226]/25 bg-[#6E1226]/8 text-[#6E1226] dark:border-[#6E1226]/40 dark:bg-[#6E1226]/20 dark:text-rose-300",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  },
);

const DOT_COLORS: Record<string, string> = {
  success: "bg-emerald-500",
  warning: "bg-amber-500",
  destructive: "bg-rose-500",
  gold: "bg-[#C5A059]",
  crimson: "bg-[#6E1226]",
};

export interface BadgeProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof badgeVariants> {}

function Badge({ className, variant = "default", children, ...props }: BadgeProps) {
  const dotClass = variant ? DOT_COLORS[variant] : undefined;
  return (
    <div className={cn(badgeVariants({ variant }), className)} {...props}>
      {dotClass && (
        <span className={cn("h-1.5 w-1.5 shrink-0 rounded-full", dotClass)} />
      )}
      {children}
    </div>
  );
}

export { Badge, badgeVariants };
