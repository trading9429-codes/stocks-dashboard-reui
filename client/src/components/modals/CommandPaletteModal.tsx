import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  ClipboardList,
  Crosshair,
  Eye,
  Gauge,
  LineChart,
  PanelRight,
  Search,
  SlidersHorizontal,
} from 'lucide-react';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { Badge } from '@/components/reui/badge';
import { Input } from '@/components/ui/input';
import { resolveSector } from '@/data/sectors';
import type { StockRow } from '@/types/dashboard';

interface CommandPaletteModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  stocks: StockRow[];
  onOpenChart: (row: StockRow) => void;
  onOpenSizer: (stock: string, price: number, scanName: string) => void;
  onOpenBreadth: () => void;
  onOpenDiscipline: () => void;
  onOpenRules: () => void;
  onToggleCB: () => void;
  onToggleSplitChart: () => void;
}

export function CommandPaletteModal({
  open,
  onOpenChange,
  stocks,
  onOpenChart,
  onOpenSizer,
  onOpenBreadth,
  onOpenDiscipline,
  onOpenRules,
  onToggleCB,
  onToggleSplitChart,
}: CommandPaletteModalProps) {
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setTimeout(() => inputRef.current?.focus(), 30);
    }
  }, [open]);

  const actions = useMemo(
    () => [
      {
        id: 'cb',
        label: 'Toggle Colorblind-Safe Theme',
        icon: Eye,
        run: () => onToggleCB(),
      },
      {
        id: 'split',
        label: 'Toggle Split-Pane TradingView Chart (V)',
        icon: PanelRight,
        run: () => onToggleSplitChart(),
      },
      {
        id: 'breadth',
        label: 'Open 4.5R Market Breadth Meter',
        icon: Gauge,
        run: () => onOpenBreadth(),
      },
      {
        id: 'plan',
        label: 'Open Trade Plan & Guardrails',
        icon: ClipboardList,
        run: () => onOpenDiscipline(),
      },
      {
        id: 'rules',
        label: 'Open Smart Alert Rules & EOD Digest',
        icon: SlidersHorizontal,
        run: () => onOpenRules(),
      },
    ],
    [onToggleCB, onToggleSplitChart, onOpenBreadth, onOpenDiscipline, onOpenRules]
  );

  const q = query.trim().toLowerCase();

  const matchedActions = useMemo(
    () => (q ? actions.filter((a) => a.label.toLowerCase().includes(q)) : actions),
    [actions, q]
  );

  const matchedStocks = useMemo(() => {
    const list = q
      ? stocks.filter(
          (s) =>
            s.stock.toLowerCase().includes(q) ||
            resolveSector(s.stock, s.sector).toLowerCase().includes(q)
        )
      : stocks;
    return list.slice(0, 8);
  }, [stocks, q]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg p-0 overflow-hidden" onClose={() => onOpenChange(false)}>
        <div className="flex items-center gap-2 border-b border-border px-3.5 py-2.5 pr-10">
          <Search className="h-4 w-4 text-muted-foreground shrink-0" />
          <Input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Type a stock symbol, sector, or command…"
            className="border-0 bg-transparent px-0 focus-visible:ring-0"
          />
        </div>

        <div className="max-h-80 overflow-y-auto p-2 space-y-3">
          {matchedStocks.length > 0 && (
            <div>
              <div className="px-2 pb-1 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                Stocks
              </div>
              <div className="space-y-0.5">
                {matchedStocks.map((s) => (
                  <div
                    key={s.stock}
                    className="flex items-center justify-between rounded-lg px-2.5 py-1.5 text-xs hover:bg-muted/70"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onOpenChart(s);
                        onOpenChange(false);
                      }}
                      className="flex flex-1 items-center gap-2 text-left cursor-pointer"
                    >
                      <Activity className="h-3.5 w-3.5 text-primary shrink-0" />
                      <span className="font-bold text-foreground">{s.stock}</span>
                      <Badge variant="secondary" size="xs">
                        {resolveSector(s.stock, s.sector)}
                      </Badge>
                      <span className="font-mono text-muted-foreground">
                        ₹{Number(s.trigger_price || 0).toFixed(1)}
                      </span>
                    </button>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          onOpenChart(s);
                          onOpenChange(false);
                        }}
                        className="rounded px-1.5 py-1 text-[11px] text-muted-foreground hover:bg-accent hover:text-foreground cursor-pointer"
                        title="Open Chart"
                      >
                        <LineChart className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onOpenSizer(s.stock, Number(s.trigger_price || 0), s.scan_name || '');
                          onOpenChange(false);
                        }}
                        className="rounded px-1.5 py-1 text-[11px] text-muted-foreground hover:bg-accent hover:text-foreground cursor-pointer"
                        title="Open Position Sizer"
                      >
                        <Crosshair className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {matchedActions.length > 0 && (
            <div>
              <div className="px-2 pb-1 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                Commands
              </div>
              <div className="space-y-0.5">
                {matchedActions.map((a) => {
                  const Icon = a.icon;
                  return (
                    <button
                      key={a.id}
                      type="button"
                      onClick={() => {
                        a.run();
                        onOpenChange(false);
                      }}
                      className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs text-foreground hover:bg-muted/70 cursor-pointer"
                    >
                      <Icon className="h-3.5 w-3.5 text-muted-foreground" />
                      <span>{a.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {matchedStocks.length === 0 && matchedActions.length === 0 && (
            <div className="py-6 text-center text-xs text-muted-foreground">
              No matching stocks or commands.
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
