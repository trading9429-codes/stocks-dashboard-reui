import React, { useEffect, useState } from 'react';
import { Bell, BellRing, Send, Volume2 } from 'lucide-react';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/reui/badge';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import type { AlertRules } from '@/types/dashboard';

interface AlertRulesModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  alertRules: AlertRules;
  availableScans: string[];
  onAlertRulesUpdate: (next: AlertRules) => void;
  onTestSoundToast: () => void;
  onTestDesktopNotification: () => void;
  onToast: (msg: string, variant?: 'new' | 'info' | 'warn' | 'error', title?: string) => void;
}

export function AlertRulesModal({
  open,
  onOpenChange,
  alertRules,
  availableScans,
  onAlertRulesUpdate,
  onTestSoundToast,
  onTestDesktopNotification,
  onToast,
}: AlertRulesModalProps) {
  const [gateByBreadth, setGateByBreadth] = useState(alertRules.gateByBreadth);
  const [highConvOnly, setHighConvOnly] = useState(alertRules.highConvictionOnly);
  const [minRelVol, setMinRelVol] = useState<number>(alertRules.minRelVol || 2.0);
  const [mutedText, setMutedText] = useState(alertRules.mutedScans.join(', '));
  const [saving, setSaving] = useState(false);
  const [sendingEod, setSendingEod] = useState(false);
  const [testingTg, setTestingTg] = useState(false);

  useEffect(() => {
    if (!open) return;
    setGateByBreadth(alertRules.gateByBreadth);
    setHighConvOnly(alertRules.highConvictionOnly);
    setMinRelVol(alertRules.minRelVol || 2.0);
    setMutedText((alertRules.mutedScans || []).join(', '));
  }, [open, alertRules]);

  const mutedSet = new Set(
    mutedText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
  );

  const toggleScanMute = (scan: string) => {
    const next = new Set(mutedSet);
    if (next.has(scan)) next.delete(scan);
    else next.add(scan);
    setMutedText(Array.from(next).join(', '));
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const payload = {
        gateByBreadth,
        highConvictionOnly: highConvOnly,
        minRelVol: Number(minRelVol) || 2.0,
        mutedScans: Array.from(mutedSet),
      };
      const res = await fetch('/api/alert-rules', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || `HTTP ${res.status}`);
      if (json.alertRules) onAlertRulesUpdate(json.alertRules);
      onToast('Smart Alert Rules saved & synced!', 'new', 'Alert Engine');
      onOpenChange(false);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to save rules', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleSendEod = async () => {
    setSendingEod(true);
    try {
      const res = await fetch('/api/eod-summary', { method: 'POST' });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || `HTTP ${res.status}`);
      onToast(`EOD Market Digest sent to Telegram (${json.signals ?? 0} signals)!`, 'new', 'Telegram EOD');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'EOD Digest failed', 'warn', 'Telegram EOD');
    } finally {
      setSendingEod(false);
    }
  };

  const handleTestTelegram = async () => {
    setTestingTg(true);
    try {
      const res = await fetch('/test-telegram');
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || `HTTP ${res.status}`);
      onToast('Test alert sent to Telegram!', 'new', 'Telegram Test');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Telegram not configured', 'warn', 'Telegram Test');
    } finally {
      setTestingTg(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md" onClose={() => onOpenChange(false)}>
        <div className="mb-4">
          <Badge variant="info-light" className="mb-1.5">
            🎛️ ZERO-NOISE ALERT ENGINE
          </Badge>
          <h2 className="text-base font-bold">Smart Alert Rules &amp; Testing</h2>
        </div>

        <div className="flex flex-col gap-3">
          <div className="flex items-start justify-between gap-3 rounded-xl border border-border bg-muted/40 p-3">
            <div>
              <div className="text-xs font-bold text-foreground">
                Suppress Alerts when 4.5R &lt; 400
              </div>
              <div className="mt-0.5 text-[11px] text-muted-foreground">
                Mutes sound, voice, toast, and Telegram/push when 4.5R &lt; 400 (still logs rows quietly).
              </div>
            </div>
            <Switch checked={gateByBreadth} onCheckedChange={setGateByBreadth} />
          </div>

          <div className="rounded-xl border border-border bg-muted/40 p-3 space-y-2.5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-xs font-bold text-foreground">
                  High-Conviction Alerts Only
                </div>
                <div className="mt-0.5 text-[11px] text-muted-foreground">
                  Only alert when Rel Vol ≥ threshold OR Multi-Scan ≥ 2.
                </div>
              </div>
              <Switch checked={highConvOnly} onCheckedChange={setHighConvOnly} />
            </div>

            <div className="flex items-center justify-between gap-2 pt-1 border-t border-border/60">
              <span className="text-[11px] font-medium text-muted-foreground">Min Rel Vol Threshold</span>
              <div className="flex gap-1">
                {[1.5, 2.0, 2.5, 3.0].map((v) => (
                  <Button
                    key={v}
                    size="xs"
                    variant={minRelVol === v ? 'default' : 'outline'}
                    onClick={() => setMinRelVol(v)}
                  >
                    {v.toFixed(1)}x
                  </Button>
                ))}
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-border bg-muted/40 p-3 space-y-2">
            <label className="block text-xs font-bold text-foreground">
              Muted Scanners (click to toggle or type)
            </label>
            {availableScans.length > 0 && (
              <div className="flex flex-wrap gap-1">
                {availableScans.slice(0, 10).map((scan) => {
                  const isMuted = mutedSet.has(scan);
                  return (
                    <Button
                      key={scan}
                      size="xs"
                      variant={isMuted ? 'destructive' : 'outline'}
                      onClick={() => toggleScanMute(scan)}
                    >
                      {isMuted ? `🔇 ${scan}` : scan}
                    </Button>
                  );
                })}
              </div>
            )}
            <Input
              placeholder="e.g. Noisy Scan 1, Test Scan"
              value={mutedText}
              onChange={(e) => setMutedText(e.target.value)}
            />
          </div>

          {/* Quick Alert Test Bar */}
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <Button size="sm" variant="outline" onClick={onTestSoundToast}>
              <Volume2 className="h-3.5 w-3.5" /> Test Sound
            </Button>
            <Button size="sm" variant="outline" onClick={onTestDesktopNotification}>
              <Bell className="h-3.5 w-3.5" /> Test Desktop
            </Button>
            <Button size="sm" variant="outline" disabled={testingTg} onClick={handleTestTelegram}>
              <BellRing className="h-3.5 w-3.5" /> {testingTg ? 'Sending…' : 'Test Telegram'}
            </Button>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          <Button variant="default" className="flex-1" disabled={saving} onClick={handleSave}>
            {saving ? 'Saving…' : 'Save & Sync Rules'}
          </Button>
          <Button variant="secondary" disabled={sendingEod} onClick={handleSendEod}>
            <Send className="h-3.5 w-3.5" /> {sendingEod ? 'Sending…' : 'EOD Digest'}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
