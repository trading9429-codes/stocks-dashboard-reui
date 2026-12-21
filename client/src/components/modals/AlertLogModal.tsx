import React from 'react';
import { Bell, Crosshair, LineChart, Trash2 } from 'lucide-react';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/reui/badge';
import type { StockRow } from '@/types/dashboard';

export interface AlertLogEntry {
  id: string;
  time: string;
  row: StockRow;
  suppressed: boolean;
}

interface AlertLogModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  entries: AlertLogEntry[];
  onClear: () => void;
  onOpenChart: (row: StockRow) => void;
  onOpenSizer: (stock: string, price: number, scanName: string) => void;
}

export function AlertLogModal({
  open,
  onOpenChange,
  entries,
  onClear,
  onOpenChart,
  onOpenSizer,
}: AlertLogModalProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg" onClose={() => onOpenChange(false)}>
        <div className="mb-3 flex items-center justify-between pr-6">
          <div className="flex items-center gap-2">
            <Bell className="h-4 w-4 text-primary" />
            <h2 className="text-base font-bold">Alert History Log</h2>
            <Badge variant="secondary" size="xs" radius="full">
              {entries.length}
            </Badge>
          </div>
          {entries.length > 0 && (
            <Button size="xs" variant="ghost" onClick={onClear}>
              <Trash2 className="h-3.5 w-3.5" /> Clear
            </Button>
          )}
        </div>

        {entries.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border py-10 text-center text-xs text-muted-foreground">
            No alerts logged in this session yet.
          </div>
        ) : (
          <div className="max-h-96 overflow-y-auto divide-y divide-border/70">
            {entries.map((e) => (
              <div key={e.id} className="flex items-center justify-between gap-2 py-2.5 text-xs">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-foreground">{e.row.stock}</span>
                    <span className="font-mono text-muted-foreground">
                      ₹{Number(e.row.trigger_price || 0).toFixed(2)}
                    </span>
                    {e.suppressed && (
                      <Badge variant="warning-light" size="xs">
                        Gated (4.5R &lt; 400)
                      </Badge>
                    )}
                  </div>
                  <div className="truncate text-[11px] text-muted-foreground">
                    {e.time} · {e.row.scan_name || e.row.alert_name || 'Scanner'}
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <Button
                    size="xs"
                    variant="outline"
                    onClick={() => {
                      onOpenChart(e.row);
                      onOpenChange(false);
                    }}
                  >
                    <LineChart className="h-3 w-3" />
                  </Button>
                  <Button
                    size="xs"
                    variant="outline"
                    onClick={() => {
                      onOpenSizer(
                        e.row.stock,
                        Number(e.row.trigger_price || 0),
                        e.row.scan_name || ''
                      );
                      onOpenChange(false);
                    }}
                  >
                    <Crosshair className="h-3 w-3" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
