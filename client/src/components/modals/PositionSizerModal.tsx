import React, { useEffect, useState } from 'react';
import { ShoppingCart, ShieldAlert, Lock } from 'lucide-react';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import {
  generateFyersBasket,
  getDhanOrderUrl,
  getFyersOrderUrl,
  type EvaluatedDiscipline,
} from '@/lib/trading';
import type { BreadthState, DisciplineState } from '@/types/dashboard';

interface PositionSizerModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  stock: string;
  initialPrice: number;
  scanName?: string;
  breadth: BreadthState;
  disciplineEval: EvaluatedDiscipline;
  onDisciplineUpdate: (next: DisciplineState) => void;
  onToast: (msg: string, variant?: 'new' | 'info' | 'warn' | 'error', title?: string) => void;
}

export function PositionSizerModal({
  open,
  onOpenChange,
  stock,
  initialPrice,
  scanName,
  breadth,
  disciplineEval,
  onDisciplineUpdate,
  onToast,
}: PositionSizerModalProps) {
  const [direction, setDirection] = useState<'long' | 'short'>('long');
  const [entry, setEntry] = useState<string>('100');
  const [sl, setSl] = useState<string>('99');
  const [risk, setRisk] = useState<string>('2500');
  const [chkSignal, setChkSignal] = useState(false);
  const [chkSl, setChkSl] = useState(false);
  const [chkRisk, setChkRisk] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    const p = initialPrice > 0 ? initialPrice : 100;
    setDirection('long');
    setEntry(p.toFixed(2));
    setSl((p * 0.99).toFixed(2));
    setRisk(String(disciplineEval.effectiveRisk));
    setChkSignal(false);
    setChkSl(false);
    setChkRisk(false);
  }, [open, stock, initialPrice, disciplineEval.effectiveRisk]);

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
  const positionValue = qty * entryNum;
  const t1 = direction === 'long' ? entryNum + rps * 1.5 : entryNum - rps * 1.5;
  const t2 = direction === 'long' ? entryNum + rps * 2.0 : entryNum - rps * 2.0;

  const isLockedRisk = disciplineEval.rules.lockRiskAmount;

  const handleCopyBasket = () => {
    const act = direction === 'short' ? 'SELL' : 'BUY';
    const basket = generateFyersBasket(stock, entryNum, slNum, qty, act);
    navigator.clipboard?.writeText(JSON.stringify(basket, null, 2)).then(() => {
      onToast(
        `Fyers Basket JSON for ${stock} copied! Qty: ${qty} @ ₹${entryNum.toFixed(2)}`,
        'new',
        'Fyers Basket'
      );
    });
  };

  const handleCommitAndOpen = async (broker: 'fyers' | 'dhan') => {
    if (disciplineEval.blocked) {
      onToast(disciplineEval.reason, 'warn', 'Execution Locked');
      return;
    }
    if (!chkSignal || !chkSl || !chkRisk) {
      onToast(
        'Check all 3 Pre-Trade Plan boxes (Signal + Locked SL + Fixed Risk) first!',
        'warn',
        'Plan Required'
      );
      return;
    }
    if (qty <= 0) {
      onToast('Invalid Entry / SL — quantity is 0.', 'warn', 'Position Sizer');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/discipline/trades', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          stock,
          direction,
          entry_price: entryNum,
          locked_sl: slNum,
          target1: t1,
          target2: t2,
          qty,
          risk_amount: riskNum,
          scan_name: scanName || null,
          broker,
        }),
      });
      const data = await res.json();
      if (data.discipline) onDisciplineUpdate(data.discipline);
    } catch {
      // still open broker window if offline
    } finally {
      setSubmitting(false);
    }

    const act = direction === 'short' ? 'SELL' : 'BUY';
    const url = broker === 'dhan' ? getDhanOrderUrl(stock, act) : getFyersOrderUrl(stock);
    window.open(url, '_blank', 'noopener,noreferrer');
    onToast(
      `Committed ${stock} (${qty} qty, SL ₹${slNum.toFixed(2)}) & opened ${broker.toUpperCase()}`,
      'new',
      'Plan Committed'
    );
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md" onClose={() => onOpenChange(false)}>
        <div className="mb-3">
          <Badge variant="info" className="mb-1">
            ⚡ RISK &amp; POSITION SIZER
          </Badge>
          <div className="flex items-center gap-2">
            <h2 className="text-lg font-extrabold tracking-tight text-white">{stock}</h2>
            {scanName && <Badge variant="secondary">{scanName}</Badge>}
          </div>
        </div>

        {breadth.status === 'NO_GO' && (
          <div className="mb-3 flex items-center gap-2 rounded-lg border border-red-500/40 bg-red-500/15 px-3 py-2 text-xs text-red-200">
            <ShieldAlert className="h-4 w-4 shrink-0 text-red-400" />
            <span>
              <strong>NO-GO Regime (4.5R = {breadth.ratio?.toFixed(1)}):</strong> Breadth is below 400. Trade with extreme caution or stand down.
            </span>
          </div>
        )}

        {/* Direction Toggle */}
        <div className="mb-3 grid grid-cols-2 gap-2 rounded-xl border border-slate-800 bg-[#050811] p-1">
          <button
            type="button"
            onClick={() => {
              setDirection('long');
              if (entryNum > 0) setSl((entryNum * 0.99).toFixed(2));
            }}
            className={`rounded-lg py-1.5 text-xs font-bold transition-colors cursor-pointer ${
              direction === 'long'
                ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            🟢 LONG / BUY
          </button>
          <button
            type="button"
            onClick={() => {
              setDirection('short');
              if (entryNum > 0) setSl((entryNum * 1.01).toFixed(2));
            }}
            className={`rounded-lg py-1.5 text-xs font-bold transition-colors cursor-pointer ${
              direction === 'short'
                ? 'bg-red-500/20 text-red-300 border border-red-500/40'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            🔴 SHORT / SELL
          </button>
        </div>

        {/* Entry & SL */}
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-slate-400">
              Entry Price (₹)
            </label>
            <Input
              type="number"
              step="0.05"
              value={entry}
              onChange={(e) => setEntry(e.target.value)}
              className="font-mono"
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-slate-400">
              Stop Loss (₹)
            </label>
            <Input
              type="number"
              step="0.05"
              value={sl}
              onChange={(e) => setSl(e.target.value)}
              className="font-mono"
            />
          </div>
        </div>

        {/* Quick SL % chips */}
        <div className="mt-2 flex items-center gap-1.5">
          <span className="text-[11px] text-slate-500 mr-1">Quick SL:</span>
          {[0.5, 1.0, 1.5, 2.0].map((pct) => (
            <Button
              key={pct}
              size="xs"
              variant="outline"
              onClick={() => applySlPct(pct)}
            >
              {pct.toFixed(1)}%
            </Button>
          ))}
        </div>

        {/* Risk per trade */}
        <div className="mt-3">
          <div className="mb-1 flex items-center justify-between">
            <label className="text-[11px] font-semibold text-slate-400">
              Risk Per Trade (₹)
            </label>
            {isLockedRisk && (
              <span className="inline-flex items-center gap-1 font-mono text-[10.5px] text-amber-400">
                <Lock className="h-3 w-3" /> Locked ₹{disciplineEval.effectiveRisk.toLocaleString('en-IN')}
              </span>
            )}
          </div>
          <Input
            type="number"
            step="100"
            value={risk}
            disabled={isLockedRisk}
            onChange={(e) => setRisk(e.target.value)}
            className="font-mono"
          />
          {!isLockedRisk && (
            <div className="mt-1.5 flex gap-1.5">
              {[1250, 2500, 5000].map((v) => (
                <Button
                  key={v}
                  size="xs"
                  variant={Number(risk) === v ? 'default' : 'secondary'}
                  onClick={() => setRisk(String(v))}
                >
                  ₹{v.toLocaleString('en-IN')}
                </Button>
              ))}
            </div>
          )}
        </div>

        {/* Calculated Output + Risk/Reward Bar */}
        <div className="mt-3 rounded-xl border border-slate-800 bg-[#050811]/85 p-3 font-mono space-y-2.5">
          <div className="grid grid-cols-3 gap-2">
            <div>
              <div className="text-[10px] uppercase text-slate-500">Qty</div>
              <div className="text-lg font-extrabold text-emerald-400">{qty}</div>
            </div>
            <div>
              <div className="text-[10px] uppercase text-slate-500">Capital</div>
              <div className="text-xs font-bold text-slate-200">
                ₹{Math.round(positionValue).toLocaleString('en-IN')}
              </div>
            </div>
            <div>
              <div className="text-[10px] uppercase text-slate-500">1.5R / 2R</div>
              <div className="text-[11px] font-bold text-blue-300">
                {t1 > 0 ? `${t1.toFixed(1)} / ${t2.toFixed(1)}` : '—'}
              </div>
            </div>
          </div>
          {rps > 0 && (
            <div className="space-y-1">
              <div className="flex justify-between text-[10px] text-slate-400">
                <span>SL {((rps / Math.max(1, entryNum)) * 100).toFixed(2)}%</span>
                <span>Risk ₹{Math.round(riskNum).toLocaleString('en-IN')} → 2R +₹{Math.round(riskNum * 2).toLocaleString('en-IN')}</span>
              </div>
              <div className="flex h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                <div className="w-1/3 bg-orange-500/80" title="1R Risk" />
                <div className="w-2/3 bg-sky-400/90" title="2R Target" />
              </div>
            </div>
          )}
        </div>

        {/* 3-Step Pre-Trade Plan Gate */}
        <div className="mt-3 flex flex-col gap-2 rounded-xl border border-blue-500/30 bg-[#050811]/70 p-3 text-xs">
          <div className="text-[10.5px] font-bold uppercase tracking-wider text-blue-300">
            3-Step Pre-Trade Discipline Gate
          </div>
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={chkSignal}
              onChange={(e) => setChkSignal(e.target.checked)}
              className="h-4 w-4 accent-emerald-500"
            />
            <span>Valid scanner signal &amp; confluence confirmed</span>
          </label>
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={chkSl}
              onChange={(e) => setChkSl(e.target.checked)}
              className="h-4 w-4 accent-emerald-500"
            />
            <span>Locked SL at ₹{slNum.toFixed(2)} (I will NOT widen SL)</span>
          </label>
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={chkRisk}
              onChange={(e) => setChkRisk(e.target.checked)}
              className="h-4 w-4 accent-emerald-500"
            />
            <span>Fixed risk ₹{Math.round(riskNum).toLocaleString('en-IN')} accepted</span>
          </label>
        </div>

        {/* Actions */}
        <div className="mt-4 flex flex-wrap gap-2">
          <Button
            variant="fyers"
            className="flex-1 min-w-[130px]"
            disabled={submitting}
            onClick={() => handleCommitAndOpen('fyers')}
          >
            ⚡ Commit &amp; Fyers
          </Button>
          <Button
            variant="dhan"
            className="flex-1 min-w-[130px]"
            disabled={submitting}
            onClick={() => handleCommitAndOpen('dhan')}
          >
            ⚡ Commit &amp; Dhan
          </Button>
          <Button
            variant="secondary"
            className="flex-1 min-w-[130px]"
            onClick={handleCopyBasket}
          >
            <ShoppingCart className="h-3.5 w-3.5" />
            Fyers Basket
          </Button>
          <Button
            variant="outline"
            className="flex-1 min-w-[130px]"
            onClick={() => {
              const summary = `${stock} ${direction.toUpperCase()} | Entry ₹${entryNum.toFixed(
                2
              )} | SL ₹${slNum.toFixed(2)} | Qty ${qty} | T1 ₹${t1.toFixed(2)} | T2 ₹${t2.toFixed(
                2
              )} | Risk ₹${Math.round(riskNum)}`;
              navigator.clipboard?.writeText(summary).then(() => {
                onToast('Trade plan levels copied to clipboard', 'new', 'Plan Copied');
              });
            }}
          >
            📋 Copy Plan
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
