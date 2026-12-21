import React from 'react';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { Badge } from '@/components/reui/badge';

const HOTKEYS = [
  { key: '↑ / ↓ or J / K', desc: 'Move selection across scanner rows' },
  { key: 'Enter / T', desc: 'Open / Close Inline TradingView Chart for selected row' },
  { key: 'S', desc: 'Open Position Sizer & Risk Calculator for selected row' },
  { key: 'Space', desc: 'Star / Unstar selected stock to Watchlist' },
  { key: 'F', desc: '1-Click Order in Fyers Web for selected / latest alert' },
  { key: 'D', desc: '1-Click Order in Dhan Web for selected / latest alert' },
  { key: 'B', desc: 'Copy Fyers Basket JSON for selected / latest alert' },
  { key: '/', desc: 'Focus live search input (Esc clears & blurs)' },
  { key: 'W', desc: 'Toggle Full-Width Stretch mode' },
  { key: 'Esc', desc: 'Close any open modal or calculator' },
];

export function HotkeysModal({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md" onClose={() => onOpenChange(false)}>
        <Badge variant="info-light" className="mb-1.5">
          ⌨️ PRODUCTIVITY SHORTCUTS
        </Badge>
        <h2 className="mb-3 text-base font-bold">Keyboard Hotkeys</h2>
        <div className="flex flex-col divide-y divide-border">
          {HOTKEYS.map((h) => (
            <div key={h.key} className="flex items-center justify-between gap-3 py-2 text-xs">
              <span className="text-muted-foreground">{h.desc}</span>
              <kbd className="shrink-0 rounded-md border border-border bg-secondary px-2 py-0.5 font-mono text-[11px] font-bold text-primary">
                {h.key}
              </kbd>
            </div>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}
