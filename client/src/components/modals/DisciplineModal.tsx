import React, { useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import type { DisciplineRules, DisciplineState } from '@/types/dashboard';

interface DisciplineModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  discipline: DisciplineState;
  onDisciplineUpdate: (next: DisciplineState) => void;
  onToast: (msg: string, variant?: 'new' | 'info' | 'warn' | 'error', title?: string) => void;
}

export function DisciplineModal({
  open,
  onOpenChange,
  discipline,
  onDisciplineUpdate,
  onToast,
}: DisciplineModalProps) {
  const [rules, setRules] = useState<DisciplineRules>(discipline.rules);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) setRules(discipline.rules);
  }, [open, discipline.rules]);

  const markOutcome = async (id: number, outcome: 'WIN' | 'LOSS' | 'BE', riskAmount: number) => {
    let pnl = 0;
    if (outcome === 'WIN') {
      const inp = window.prompt(
        'Enter Net Profit (₹) for this winning trade:',
        String(Math.round(riskAmount * 1.5))
      );
      if (inp === null) return;
      pnl = Math.abs(parseFloat(inp) || Math.round(riskAmount * 1.5));
    } else if (outcome === 'LOSS') {
      const inp = window.prompt(
        `Enter Net Loss (₹) (do NOT widen SL beyond ₹${Math.round(riskAmount)}):`,
        String(Math.round(riskAmount))
      );
      if (inp === null) return;
      pnl = -Math.abs(parseFloat(inp) || Math.round(riskAmount));
    }

    try {
      const res = await fetch(`/api/discipline/trades/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: outcome, pnl }),
      });
      const json = await res.json();
      if (json.discipline) onDisciplineUpdate(json.discipline);
      if (outcome === 'LOSS') {
        onToast('Loss logged. Post-loss cooldown & daily loss guard updated.', 'warn', 'Discipline Guard');
      } else {
        onToast(`Trade marked ${outcome}`, 'new', 'Trade Plan');
      }
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to update trade', 'error');
    }
  };

  const handleSaveRules = async () => {
    setSaving(true);
    try {
      const res = await fetch('/api/discipline/rules', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(rules),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || `HTTP ${res.status}`);
      if (json.discipline) onDisciplineUpdate(json.discipline);
      onToast('Discipline Guardrails saved & active across all devices!', 'new', 'Guardrails Active');
      onOpenChange(false);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to save rules', 'warn', 'Discipline');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl" onClose={() => onOpenChange(false)}>
        <div className="mb-4">
          <Badge variant="default" className="mb-1.5">
            🛡️ 8-RULE RISK &amp; DISCIPLINE ENGINE
          </Badge>
          <h2 className="text-base font-bold">Today&apos;s Trade Plan &amp; Guardrails</h2>
        </div>

        {/* Today's Committed Trades */}
        <div className="mb-4">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              📋 Today&apos;s Committed Trades (Honor Locked SL)
            </span>
            {discipline.trades.length > 0 && (
              <Button
                size="xs"
                variant="secondary"
                onClick={() => {
                  const headers = ['Time', 'Stock', 'Dir', 'Entry', 'Locked SL', 'Qty', 'Risk', 'Status', 'PnL'];
                  const lines = [
                    headers.join(','),
                    ...discipline.trades.map((t) =>
                      [
                        `"${t.time_ist || ''}"`,
                        `"${t.stock}"`,
                        t.direction,
                        t.entry_price,
                        t.locked_sl,
                        t.qty,
                        t.risk_amount,
                        t.status,
                        t.pnl,
                      ].join(',')
                    ),
                  ];
                  const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement('a');
                  a.href = url;
                  a.download = 'trade-journal.csv';
                  a.click();
                  URL.revokeObjectURL(url);
                }}
              >
                <Download className="h-3 w-3" /> Export CSV
              </Button>
            )}
          </div>
          {discipline.trades.length === 0 ? (
            <div className="rounded-xl border border-slate-800 bg-[#10192d]/50 p-4 text-center text-xs text-slate-400">
              No trades committed yet today. Trade only on valid Chartink signals!
            </div>
          ) : (
            <div className="flex max-h-48 flex-col gap-2 overflow-y-auto">
              {discipline.trades.map((t) => (
                <div
                  key={t.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-[#10192d]/60 p-3"
                >
                  <div>
                    <div className="flex items-center gap-2 text-xs font-extrabold text-white">
                      <span>{t.stock}</span>
                      <span className="font-normal text-slate-400">
                        {t.direction === 'short' ? '🔴 SHORT' : '🟢 LONG'} · {t.qty} qty · {t.time_ist}
                      </span>
                    </div>
                    <div className="mt-0.5 font-mono text-[11px] text-slate-400">
                      Entry: ₹{Number(t.entry_price).toFixed(2)} ·{' '}
                      <strong className="text-amber-400">
                        🔒 SL: ₹{Number(t.locked_sl).toFixed(2)}
                      </strong>{' '}
                      · Risk: ₹{Math.round(Number(t.risk_amount))}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Badge
                      variant={
                        t.status === 'WIN'
                          ? 'default'
                          : t.status === 'LOSS'
                          ? 'destructive'
                          : t.status === 'BE'
                          ? 'secondary'
                          : 'warning'
                      }
                    >
                      {t.status === 'OPEN'
                        ? 'OPEN'
                        : `${t.status} (${Number(t.pnl) >= 0 ? '+' : '-'}₹${Math.abs(
                            Math.round(Number(t.pnl) || 0)
                          ).toLocaleString('en-IN')})`}
                    </Badge>
                    {t.status === 'OPEN' && (
                      <>
                        <Button
                          size="xs"
                          variant="dhan"
                          onClick={() => markOutcome(t.id, 'WIN', t.risk_amount)}
                        >
                          ✅ Win
                        </Button>
                        <Button
                          size="xs"
                          variant="destructive"
                          onClick={() => markOutcome(t.id, 'LOSS', t.risk_amount)}
                        >
                          ❌ Loss
                        </Button>
                        <Button
                          size="xs"
                          variant="secondary"
                          onClick={() => markOutcome(t.id, 'BE', t.risk_amount)}
                        >
                          ➖ BE
                        </Button>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Rules Form */}
        <div className="rounded-xl border border-slate-800 bg-[#10192d]/50 p-3.5">
          <div className="mb-3 text-[11px] font-bold uppercase tracking-wider text-blue-300">
            ⚙️ Risk &amp; Cooldown Rules (Synced Across Devices)
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-[11px] text-slate-400">Risk Per Trade (₹)</label>
              <Input
                type="number"
                step="100"
                value={rules.riskPerTrade}
                onChange={(e) => setRules({ ...rules, riskPerTrade: Number(e.target.value) || 2500 })}
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] text-slate-400">
                Daily Max Loss Kill-Switch (₹)
              </label>
              <Input
                type="number"
                step="500"
                value={rules.maxDailyLoss}
                onChange={(e) => setRules({ ...rules, maxDailyLoss: Number(e.target.value) || 5000 })}
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] text-slate-400">
                Opening Lock Until (IST)
              </label>
              <Input
                type="time"
                value={rules.openingLockUntil}
                onChange={(e) => setRules({ ...rules, openingLockUntil: e.target.value })}
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] text-slate-400">
                Half-Risk Start Until (IST)
              </label>
              <Input
                type="time"
                value={rules.halfRiskUntil}
                onChange={(e) => setRules({ ...rules, halfRiskUntil: e.target.value })}
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] text-slate-400">Max Trades Per Day</label>
              <Input
                type="number"
                min={1}
                max={20}
                value={rules.maxTradesPerDay}
                onChange={(e) =>
                  setRules({ ...rules, maxTradesPerDay: parseInt(e.target.value, 10) || 3 })
                }
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] text-slate-400">
                Post-Loss Cooldown (min)
              </label>
              <Input
                type="number"
                min={0}
                max={120}
                value={rules.postLossCooldownMin}
                onChange={(e) =>
                  setRules({ ...rules, postLossCooldownMin: parseInt(e.target.value, 10) || 0 })
                }
              />
            </div>
          </div>

          <div className="mt-3 flex flex-col gap-2.5">
            <div className="flex items-center justify-between text-xs">
              <span>🔒 Lock Risk Per Trade in Position Sizer</span>
              <Switch
                checked={rules.lockRiskAmount}
                onCheckedChange={(v) => setRules({ ...rules, lockRiskAmount: v })}
              />
            </div>
            <div className="flex items-center justify-between text-xs">
              <span>🎯 Signal-Only Mode (Require valid scanner alert)</span>
              <Switch
                checked={rules.signalOnlyMode}
                onCheckedChange={(v) => setRules({ ...rules, signalOnlyMode: v })}
              />
            </div>
          </div>

          <Button
            variant="default"
            className="mt-4 w-full"
            disabled={saving}
            onClick={handleSaveRules}
          >
            {saving ? 'Saving…' : '💾 Save & Enforce Guardrails'}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
