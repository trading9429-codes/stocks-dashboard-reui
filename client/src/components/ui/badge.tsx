import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const badgeVariants = cva(
  'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold transition-colors whitespace-nowrap',
  {
    variants: {
      variant: {
        default: 'border-emerald-500/35 bg-emerald-500/15 text-emerald-300',
        secondary: 'border-slate-700/70 bg-slate-800/70 text-slate-300',
        destructive: 'border-red-500/40 bg-red-500/15 text-red-300',
        warning: 'border-amber-500/40 bg-amber-500/15 text-amber-300',
        info: 'border-blue-500/35 bg-blue-500/15 text-blue-300',
        purple: 'border-purple-500/35 bg-purple-500/15 text-purple-300',
        outline: 'border-slate-700 bg-transparent text-slate-300',
      },
    },
    defaultVariants: {
      variant: 'secondary',
    },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}
