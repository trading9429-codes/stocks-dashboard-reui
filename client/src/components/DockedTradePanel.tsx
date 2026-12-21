import React, { useEffect, useState } from 'react';
import { ClipboardList, Crosshair, Lock, Settings2, ShoppingCart } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/reui/badge';
import {
  generateFyersBasket,
  getDhanOrderUrl,
  getFyersOrderUrl,
  type EvaluatedDiscipline,
} from '@/lib/trading';
import type { BreadthState, DisciplineState, StockRow } from '@/types/dashboard';

interface DockedTradePanelProps {
  selectedRow: StockRow | null;
  breadth: BreadthState;
  discipline: DisciplineState;
  disciplineEval: EvaluatedDiscipline;
  onDisciplineUpdate: (next: DisciplineState) => void;
  onOpenDisciplineModal: () => void;
  onToast: (msg: string, variant?: 'new' | 'info' | 'warn' | 'error', title?: string) => void;
}

export function DockedTradePanel({
  selectedRow,
  breadth,
  discipline,
  disciplineEval,
  onDisciplineUpdate,
  onOpenDisciplineModal,
  onToast,
}: DockedTradePanelProps) {
  const stock = selectedRow?.stock || 'SELECT STOCK';
  const initialPrice = Number(selectedRow?.trigger_price || 0);

  const [direction, setDirection] = useState<'long' | 'short'>('long');
  const [entry, setEntry] = useState<string>('100.00');
  const [sl, setSl] = useState<string>('99.00');
  const [risk, setRisk] = useState<string>('2500');
  const [chkSignal, setChkSignal] = useState(false);
  const [chkSl, setChkSl] = useState(false);
  const [chkRisk, setChkRisk] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const p = initialPrice > 0 ? initialPrice : 100;
    setDirection('long');
    setEntry(p.toFixed(2));
    setSl((p * 0.99).toFixed(2));
    setRisk(String(disciplineEval.effectiveRisk));
    setChkSignal(false);
    setChkSl(false);
    setChkRisk(false);
  }, [selectedRow?.stock, initialPrice, disciplineEval.effectiveRisk]);

  const applySlPct = (pct: number) => {
    const e = parseFloat(entry) || 0;
    if (e <= 0) return;
    const nextSl = direction === 'long' ? e * (1 - pct / 100) : e * (1 + pct / 100);
    setSl(nextSl.toFixed(2));
  };

  const entryNum = parseFloat(entry) || 0;
  const slNum = parseFloat(sl) || 0;
  const riskNum = parseFloat(risk) || disciplineEval.effectiveRisk;
  const rps = Math.abs(entryNum - slNum);
  const qty = rps > 0 ? Math.floor(riskNum / rps) : 0;
  const t1 = direction === 'long' ? entryNum + rps * 1.5 : entryNum - rps * 1.5;
  const t2 = direction === 'long' ? entryNum + rps * 2.0 : entryNum - rps * 2.0;
  const isLockedRisk = disciplineEval.rules.lockRiskAmount;

  const handleCommitAndOpen = async (broker: 'fyers' | 'dhan') => {
    if (!selectedRow) {
      onToast('Select a stock row from the scanner first', 'warn');
      return;
    }
    if (disciplineEval.blocked) {
      onToast(disciplineEval.reason, 'warn', 'Execution Locked');
      onOpenDisciplineModal();
      return;
    }
    if (!chkSignal || !chkSl || !chkRisk) {
      onToast('Check all 3 Pre-Trade Plan boxes first!', 'warn', 'Plan Required');
      return;
    }
    if (qty <= 0) {
      onToast('Invalid Entry / SL — quantity is 0.', 'warn');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/discipline/trades', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          stock: selectedRow.stock,
          direction,
          entry_price: entryNum,
          locked_sl: slNum,
          target1: t1,
          target2: t2,
          qty,
          risk_amount: riskNum,
          scan_name: selectedRow.scan_name || null,
          broker,
        }),
      });
      const data = await res.json();
      if (data.discipline) onDisciplineUpdate(data.discipline);
    } catch {
      // ignore offline
    } finally {
      setSubmitting(false);
    }

    const act = direction === 'short' ? 'SELL' : 'BUY';
    const url = broker === 'dhan' ? getDhanOrderUrl(selectedRow.stock, act) : getFyersOrderUrl(selectedRow.stock);
    window.open(url, '_blank', 'noopener,noreferrer');
    onToast(
      `Committed ${selectedRow.stock} (${qty} qty, SL ₹${slNum.toFixed(2)}) & opened ${broker.toUpperCase()}`,
      'new',
      'Plan Committed'
    );
  };

  const markOutcome = async (id: number, outcome: 'WIN' | 'LOSS' | 'BE', riskAmount: number) => {
    let pnl = 0;
    if (outcome === 'WIN') {
      const inp = window.prompt('Net Profit (₹):', String(Math.round(riskAmount * 1.5)));
      if (inp === null) return;
      pnl = Math.abs(parseFloat(inp) || Math.round(riskAmount * 1.5));
    } else if (outcome === 'LOSS') {
      const inp = window.prompt('Net Loss (₹):', String(Math.round(riskAmount)));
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
      onToast(`Trade marked ${outcome}`, outcome === 'LOSS' ? 'warn' : 'new');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Update failed', 'error');
    }
  };

  return (
    <div className="space-y-3 xl:sticky xl:top-16">
      {/* DOCKED POSITION SIZER BENTO */}
      <Card className="p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Crosshair className="h-4 w-4 text-primary shrink-0" />
            <div className="truncate">
              <div className="text-xs font-bold text-foreground truncate">{stock}</div>
              <div className="text-[10.5px] text-muted-foreground">
                {selectedRow?.scan_name || 'Click any row to load'}
              </div>
            </div>
          </div>
          <Badge variant={breadth.status === 'GO' ? 'success-light' : 'destructive-light'} size="xs">
            {breadth.status === 'GO' ? 'GO' : 'NO-GO'}
          </Badge>
        </div>

        {/* Long / Short */}
        <div className="grid grid-cols-2 gap-1 rounded-lg border border-border bg-muted/40 p-1">
          <button
            type="button"
            onClick={() => {
              setDirection('long');
              if (entryNum > 0) setSl((entryNum * 0.99).toFixed(2));
            }}
            className={`rounded-md py-1 text-[11px] font-bold transition-colors cursor-pointer ${
              direction === 'long' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground'
            }`}
          >
            ▲ LONG
          </button>
          <button
            type="button"
            onClick={() => {
              setDirection('short');
              if (entryNum > 0) setSl((entryNum * 1.01).toFixed(2));
            }}
            className={`rounded-md py-1 text-[11px] font-bold transition-colors cursor-pointer ${
              direction === 'short' ? 'bg-destructive text-destructive-foreground' : 'text-muted-foreground'
            }`}
          >
            ▼ SHORT
          </button>
        </div>

        {/* Entry & SL */}
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="mb-1 block text-[10.5px] text-muted-foreground">Entry (₹)</label>
            <Input
              type="number"
              step="0.05"
              value={entry}
              onChange={(e) => setEntry(e.target.value)}
              className="font-mono h-7"
            />
          </div>
          <div>
            <label className="mb-1 block text-[10.5px] text-muted-foreground">Stop Loss (₹)</label>
            <Input
              type="number"
              step="0.05"
              value={sl}
              onChange={(e) => setSl(e.target.value)}
              className="font-mono h-7"
            />
          </div>
        </div>

        <div className="flex items-center justify-between gap-1">
          <div className="flex gap-1">
            {[0.5, 1.0, 1.5, 2.0].map((pct) => (
              <Button key={pct} size="xs" variant="outline" onClick={() => applySlPct(pct)}>
                {pct}%
              </Button>
            ))}
          </div>
          <span className="inline-flex items-center gap-1 font-mono text-[10.5px] text-muted-foreground">
            {isLockedRisk && <Lock className="h-3 w-3 text-warning" />}
            ₹{Math.round(riskNum).toLocaleString('en-IN')}
          </span>
        </div>

        {/* Qty / Targets */}
        <div className="grid grid-cols-3 gap-2 rounded-lg border border-border bg-muted/40 p-2.5 font-mono">
          <div>
            <div className="text-[10px] text-muted-foreground">QTY</div>
            <div className="text-base font-extrabold text-primary">{qty}</div>
          </div>
          <div>
            <div className="text-[10px] text-muted-foreground">1.5R</div>
            <div className="text-xs font-bold text-foreground">{t1 > 0 ? t1.toFixed(1) : '—'}</div>
          </div>
          <div>
            <div className="text-[10px] text-muted-foreground">2.0R</div>
            <div className="text-xs font-bold text-foreground">{t2 > 0 ? t2.toFixed(1) : '—'}</div>
          </div>
        </div>

        {/* 3-Step Gate */}
        <div className="space-y-1.5 rounded-lg border border-border bg-background/50 p-2.5 text-[11px]">
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={chkSignal}
              onChange={(e) => setChkSignal(e.target.checked)}
              className="accent-primary"
            />
            <span>Valid signal &amp; confluence</span>
          </label>
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={chkSl}
              onChange={(e) => setChkSl(e.target.checked)}
              className="accent-primary"
            />
            <span>Honor locked SL ₹{slNum.toFixed(2)}</span>
          </label>
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={chkRisk}
              onChange={(e) => setChkRisk(e.target.checked)}
              className="accent-primary"
            />
            <span>Fixed risk ₹{Math.round(riskNum).toLocaleString('en-IN')}</span>
          </label>
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          <Button
            size="sm"
            variant="fyers"
            disabled={submitting || !selectedRow}
            onClick={() => handleCommitAndOpen('fyers')}
          >
            Commit &amp; Fyers
          </Button>
          <Button
            size="sm"
            variant="dhan"
            disabled={submitting || !selectedRow}
            onClick={() => handleCommitAndOpen('dhan')}
          >
            Commit &amp; Dhan
          </Button>
        </div>

        <Button
          size="xs"
          variant="outline"
          className="w-full"
          disabled={!selectedRow}
          onClick={() => {
            if (!selectedRow) return;
            const basket = generateFyersBasket(
              selectedRow.stock,
              entryNum,
              slNum,
              qty,
              direction === 'short' ? 'SELL' : 'BUY'
            );
            navigator.clipboard?.writeText(JSON.stringify(basket, null, 2)).then(() => {
              onToast(`Copied Fyers Basket JSON for ${selectedRow.stock}`, 'new');
            });
          }}
        >
          <ShoppingCart className="h-3 w-3" /> Copy Fyers Basket JSON
        </Button>
      </Card>

      {/* DOCKED TODAY'S TRADE JOURNAL BENTO */}
      <Card className="p-4 space-y-2.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ClipboardList className="h-4 w-4 text-primary" />
            <span className="text-xs font-bold text-foreground">
              Today&apos;s Journal ({disciplineEval.tradesCount}/{disciplineEval.maxTrades})
            </span>
          </div>
          <Button size="xs" variant="ghost" onClick={onOpenDisciplineModal} title="Edit Guardrail Rules">
            <Settings2 className="h-3.5 w-3.5" /> Rules
          </Button>
        </div>

        <div className="flex items-center justify-between rounded-lg border border-border bg-muted/40 px-3 py-1.5 font-mono text-xs">
          <span className="text-muted-foreground">Day P&amp;L</span>
          <span
            className={`font-bold ${
              disciplineEval.realizedPnl > 0
                ? 'text-gain'
                : disciplineEval.realizedPnl < 0
                ? 'text-loss'
                : 'text-foreground'
            }`}
          >
            {disciplineEval.realizedPnl >= 0 ? '+' : '-'}₹
            {Math.abs(Math.round(disciplineEval.realizedPnl)).toLocaleString('en-IN')}
          </span>
        </div>

        {discipline.trades.length === 0 ? (
          <div className="rounded-lg border border-dashed border-border py-4 text-center text-[11px] text-muted-foreground">
            No trades committed yet today.
          </div>
        ) : (
          <div className="max-h-52 overflow-y-auto space-y-1.5">
            {discipline.trades.map((t) => (
              <div
                key={t.id}
                className="flex items-center justify-between gap-2 rounded-lg border border-border bg-background/60 px-2.5 py-2 text-xs"
              >
                <div className="min-w-0">
                  <div className="font-bold text-foreground truncate">
                    {t.stock}{' '}
                    <span className="font-normal text-[10.5px] text-muted-foreground">
                      {t.direction.toUpperCase()} · {t.qty}
                    </span>
                  </div>
                  <div className="font-mono text-[10.5px] text-muted-foreground">
                    E: ₹{Number(t.entry_price).toFixed(1)} · SL: ₹{Number(t.locked_sl).toFixed(1)}
                  </div>
                </div>
                {t.status === 'OPEN' ? (
                  <div className="flex gap-1 shrink-0">
                    <Button size="xs" variant="dhan" onClick={() => markOutcome(t.id, 'WIN', t.risk_amount)}>
                      W
                    </Button>
                    <Button size="xs" variant="destructive" onClick={() => markOutcome(t.id, 'LOSS', t.risk_amount)}>
                      L
                    </Button>
                    <Button size="xs" variant="outline" onClick={() => markOutcome(t.id, 'BE', t.risk_amount)}>
                      BE
                    </Button>
                  </div>
                ) : (
                  <Badge
                    variant={
                      t.status === 'WIN'
                        ? 'success-light'
                        : t.status === 'LOSS'
                        ? 'destructive-light'
                        : 'secondary'
                    }
                    size="xs"
                  >
                    {t.status}
                  </Badge>
                )}
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
