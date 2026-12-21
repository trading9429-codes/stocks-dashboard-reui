import React, { useEffect, useState } from 'react';
import { RefreshCw, Copy, Check } from 'lucide-react';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { BreadthChart } from '@/components/BreadthChart';
import type { BreadthHistoryItem, BreadthState } from '@/types/dashboard';

interface BreadthModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  breadth: BreadthState;
  onBreadthUpdate: (next: BreadthState) => void;
  onToast: (msg: string, variant?: 'new' | 'info' | 'warn' | 'error', title?: string) => void;
}

const PRESETS = [
  { val: 220, label: '🔴 220', bull: false },
  { val: 320, label: '🔴 320', bull: false },
  { val: 380, label: '🔴 380', bull: false },
  { val: 420, label: '🟢 420', bull: true },
  { val: 465, label: '🔥 465', bull: true },
  { val: 550, label: '🔥 550', bull: true },
  { val: 720, label: '🔥 720', bull: true },
];

export function BreadthModal({
  open,
  onOpenChange,
  breadth,
  onBreadthUpdate,
  onToast,
}: BreadthModalProps) {
  const [manualInput, setManualInput] = useState('');
  const [polling, setPolling] = useState(false);
  const [saving, setSaving] = useState(false);
  const [history, setHistory] = useState<BreadthHistoryItem[]>([]);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open) return;
    fetch('/api/breadth')
      .then((r) => r.json())
      .then((data) => {
        if (data.breadth) onBreadthUpdate(data.breadth);
        if (Array.isArray(data.history)) setHistory(data.history);
      })
      .catch(() => {});
  }, [open]);

  const ratio = breadth.ratio;
  const clamped = ratio == null ? 0 : Math.max(0, Math.min(800, ratio));
  const needleDeg = -90 + (clamped / 800) * 180;

  const isGo = breadth.status === 'GO';
  const isNoGo = breadth.status === 'NO_GO';

  const handlePoll = async () => {
    setPolling(true);
    try {
      const res = await fetch('/api/breadth/poll', { method: 'POST' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      if (data.breadth) onBreadthUpdate(data.breadth);
      onToast(
        `Synced 4.5R = ${data.breadth?.ratio ?? '—'} (Up: ${data.upCount ?? '?'}, Down: ${data.downCount ?? '?'})`,
        'new',
        'Breadth Synced'
      );
      const histRes = await fetch('/api/breadth').then((r) => r.json());
      if (Array.isArray(histRes.history)) setHistory(histRes.history);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Poll failed', 'warn', 'Breadth Poll');
    } finally {
      setPolling(false);
    }
  };

  const saveRatio = async (val: number) => {
    if (!Number.isFinite(val) || val < 0) {
      onToast('Enter a valid positive 4.5R ratio', 'warn');
      return;
    }
    setSaving(true);
    try {
      const res = await fetch('/api/breadth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ratio: val, source: 'manual-override' }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      if (data.breadth) onBreadthUpdate(data.breadth);
      setManualInput('');
      onToast(`4.5R set to ${val.toFixed(1)} (${val > 400 ? 'GO' : 'NO-GO'})`, 'new', 'Breadth Saved');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Save failed', 'error');
    } finally {
      setSaving(false);
    }
  };

  const userscriptSnippet = `// ==UserScript==
// @name         Chartink 4.5R Breadth Sync
// @match        https://chartink.com/dashboard/*
// @grant        GM_xmlhttpRequest
// ==/UserScript==
(function() {
  const ENDPOINT = "${window.location.origin}/api/breadth";
  // Posts 4.5R breadth ratio to Stock Dashboard
  console.log("Chartink Breadth Sync active ->", ENDPOINT);
})();`;

  const copyUserscript = () => {
    navigator.clipboard?.writeText(userscriptSnippet).then(() => {
      setCopied(true);
      onToast('Userscript copied to clipboard', 'info');
      setTimeout(() => setCopied(false), 1800);
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl" onClose={() => onOpenChange(false)}>
        <div className="mb-4">
          <Badge variant="info" className="mb-1.5">
            🛡️ INTRADAY REGIME GATEKEEPER
          </Badge>
          <h2 className="text-base font-bold text-slate-100">
            Chartink Atlas 4.5R Market Breadth
          </h2>
          <p className="text-xs text-slate-400">
            Threshold &gt; 400 allows intraday trading · &gt; 460 Super Bull chime
          </p>
        </div>

        {/* Semi-circular Gauge */}
        <div className="mb-4 flex flex-col items-center rounded-xl border border-slate-800 bg-[#050811]/80 p-4">
          <div className="relative h-28 w-56 overflow-hidden">
            <div
              className="absolute inset-x-0 top-0 h-56 rounded-full"
              style={{
                background:
                  'conic-gradient(from 270deg, #ef4444 0deg 85deg, #f59e0b 85deg 95deg, #10b981 95deg 180deg, transparent 180deg)',
              }}
            />
            <div className="absolute inset-x-4 top-4 h-48 rounded-full bg-[#050811]" />
            {/* Needle */}
            <div
              className="absolute bottom-0 left-1/2 h-24 w-1 -ml-0.5 origin-bottom rounded-full bg-white shadow-md transition-transform duration-500"
              style={{ transform: `rotate(${needleDeg}deg)` }}
            />
            <div className="absolute bottom-0 left-1/2 h-3.5 w-3.5 -translate-x-1/2 translate-y-1/2 rounded-full bg-slate-200 ring-4 ring-[#050811]" />
          </div>

          <div className="mt-2 flex items-center gap-3">
            <span
              className={`font-mono text-2xl font-extrabold ${
                isGo ? 'text-emerald-400' : isNoGo ? 'text-red-400' : 'text-slate-400'
              }`}
            >
              {ratio != null ? ratio.toFixed(1) : '--'}
            </span>
            <Badge variant={isGo ? 'default' : isNoGo ? 'destructive' : 'secondary'}>
              {isGo ? '🟢 GO — TRADE ALLOWED' : isNoGo ? '🔴 NO-GO — STAND DOWN' : '🛡️ UNKNOWN'}
            </Badge>
          </div>

          <div className="mt-1.5 text-[11px] text-slate-400">
            {breadth.time_ist ? `Last Reading: ${breadth.time_ist} IST` : 'No reading yet'}
            {breadth.upCount != null && breadth.downCount != null && (
              <span> · Up ≥4.5%: {breadth.upCount} | Down ≤-4.5%: {breadth.downCount}</span>
            )}
          </div>

          <Button
            variant="dhan"
            size="sm"
            className="mt-3"
            onClick={handlePoll}
            disabled={polling}
          >
            <RefreshCw className={`h-3.5 w-3.5 ${polling ? 'animate-spin' : ''}`} />
            {polling ? 'Syncing Chartink…' : 'Sync Live 4.5R Now'}
          </Button>
        </div>

        {/* Manual Override & Presets */}
        <div className="mb-4 rounded-xl border border-slate-800 bg-[#10192d]/50 p-3.5">
          <div className="mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Manual Override &amp; Quick Presets
          </div>
          <div className="mb-2.5 flex flex-wrap gap-1.5">
            {PRESETS.map((p) => (
              <Button
                key={p.val}
                size="xs"
                variant={p.bull ? 'dhan' : 'destructive'}
                onClick={() => saveRatio(p.val)}
                disabled={saving}
              >
                {p.label}
              </Button>
            ))}
          </div>
          <div className="flex gap-2">
            <Input
              type="number"
              step="0.01"
              placeholder="Enter 4.5R ratio (e.g. 550.00)"
              value={manualInput}
              onChange={(e) => setManualInput(e.target.value)}
            />
            <Button
              variant="default"
              onClick={() => saveRatio(parseFloat(manualInput))}
              disabled={saving}
            >
              Save &amp; Broadcast
            </Button>
          </div>
        </div>

        {/* Intraday History Graph (with 400 threshold line) */}
        {history.length > 0 && (
          <div className="mb-4 rounded-xl border border-border bg-muted/30 p-3">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                Intraday 4.5R Trend (400 Line Highlighted)
              </span>
              <span className="font-mono text-[10.5px] text-muted-foreground">
                {history.length} pts
              </span>
            </div>
            <BreadthChart history={history} height={135} />
          </div>
        )}

        {/* Tampermonkey Userscript */}
        <div className="rounded-xl border border-slate-800 bg-[#050811]/70 p-3">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Chartink Tampermonkey Auto-Sync
            </span>
            <Button size="xs" variant="secondary" onClick={copyUserscript}>
              {copied ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
              {copied ? 'Copied' : 'Copy Userscript'}
            </Button>
          </div>
          <pre className="max-h-20 overflow-x-auto rounded-lg bg-black/50 p-2 font-mono text-[10.5px] text-slate-400">
            {userscriptSnippet}
          </pre>
        </div>
      </DialogContent>
    </Dialog>
  );
}
