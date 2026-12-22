import React, { useEffect, useRef, useState } from 'react';
import { Crosshair, ExternalLink, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/reui/badge';
import { getChartinkUrl } from '@/lib/trading';
import type { StockRow, ToastMessage } from '@/types/dashboard';

interface ToastStackProps {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
  onClearAll: () => void;
  onOpenSizer: (stock: string, price: number, scanName: string) => void;
  onOpenBroker: (stock: string, price: number, scanName: string, broker: 'fyers' | 'dhan') => void;
}

function ToastItem({
  toast,
  onDismiss,
  onOpenSizer,
  onOpenBroker,
}: {
  toast: ToastMessage;
  onDismiss: (id: string) => void;
  onOpenSizer: (stock: string, price: number, scanName: string) => void;
  onOpenBroker: (stock: string, price: number, scanName: string, broker: 'fyers' | 'dhan') => void;
}) {
  const [paused, setPaused] = useState(false);
  const duration = toast.stockRow ? 7500 : 3800;
  const remainingRef = useRef(duration);
  const startRef = useRef(Date.now());

  useEffect(() => {
    if (paused) return;
    startRef.current = Date.now();
    const timer = setTimeout(() => onDismiss(toast.id), remainingRef.current);
    return () => {
      clearTimeout(timer);
      remainingRef.current = Math.max(0, remainingRef.current - (Date.now() - startRef.current));
    };
  }, [paused, toast.id, onDismiss]);

  const row: StockRow | undefined = toast.stockRow;
  const pct = row?.pct_change != null ? Number(row.pct_change) : null;

  return (
    <div
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      className={`animate-modal relative overflow-hidden rounded-xl border px-3.5 py-2.5 text-xs shadow-2xl backdrop-blur-xl bg-card/95 text-card-foreground space-y-2 ${
        toast.variant === 'new'
          ? 'border-primary/60'
          : toast.variant === 'warn'
          ? 'border-warning/60'
          : toast.variant === 'error'
          ? 'border-destructive/60'
          : 'border-border'
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          {toast.title && (
            <div className="flex items-center gap-1.5 font-bold text-[10.5px] uppercase tracking-wider text-primary truncate">
              <span>{toast.title}</span>
              {paused && (
                <Badge variant="secondary" size="xs">
                  Paused
                </Badge>
              )}
            </div>
          )}
          <div className="mt-0.5 text-foreground font-medium">{toast.message}</div>
          {row && (
            <div className="mt-1 flex flex-wrap items-center gap-1.5 font-mono text-[10.5px]">
              {pct != null && (
                <span className={pct >= 0 ? 'text-gain font-semibold' : 'text-loss font-semibold'}>
                  {pct >= 0 ? '▲ +' : '▼ '}
                  {pct.toFixed(2)}%
                </span>
              )}
              {row.rel_vol != null && (
                <Badge variant="info-light" size="xs">
                  RV {Number(row.rel_vol).toFixed(1)}x
                </Badge>
              )}
            </div>
          )}
        </div>
        <button
          type="button"
          onClick={() => onDismiss(toast.id)}
          className="text-muted-foreground hover:text-foreground cursor-pointer shrink-0 p-0.5"
          aria-label="Dismiss"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      {row && (
        <div className="flex flex-wrap items-center gap-1 pt-1 border-t border-border/60">
          <a
            href={getChartinkUrl(row.stock)}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => onDismiss(toast.id)}
            className="inline-flex h-6 items-center gap-1 rounded-md border border-border bg-secondary px-2 text-[11px] font-semibold text-foreground hover:bg-accent"
          >
            <ExternalLink className="h-3 w-3" /> Chartink
          </a>
          <Button
            size="xs"
            variant="outline"
            onClick={() => {
              onOpenSizer(row.stock, Number(row.trigger_price || 0), row.scan_name || '');
              onDismiss(toast.id);
            }}
          >
            <Crosshair className="h-3 w-3" /> Sizer
          </Button>
          <Button
            size="xs"
            variant="fyers"
            onClick={() => {
              onOpenBroker(row.stock, Number(row.trigger_price || 0), row.scan_name || '', 'fyers');
              onDismiss(toast.id);
            }}
          >
            Fyers
          </Button>
          <Button
            size="xs"
            variant="dhan"
            onClick={() => {
              onOpenBroker(row.stock, Number(row.trigger_price || 0), row.scan_name || '', 'dhan');
              onDismiss(toast.id);
            }}
          >
            Dhan
          </Button>
        </div>
      )}
    </div>
  );
}

export function ToastStack({
  toasts,
  onDismiss,
  onClearAll,
  onOpenSizer,
  onOpenBroker,
}: ToastStackProps) {
  if (toasts.length === 0) return null;

  return (
    <div className="fixed bottom-16 md:bottom-4 right-3 md:right-4 z-50 flex flex-col gap-2 w-80 max-w-[calc(100vw-24px)]">
      {toasts.length > 1 && (
        <div className="flex justify-end">
          <Button size="xs" variant="secondary" onClick={onClearAll}>
            Clear all ({toasts.length})
          </Button>
        </div>
      )}
      {toasts.map((t) => (
        <ToastItem
          key={t.id}
          toast={t}
          onDismiss={onDismiss}
          onOpenSizer={onOpenSizer}
          onOpenBroker={onOpenBroker}
        />
      ))}
    </div>
  );
}
