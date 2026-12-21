import type {
  DisciplineRules,
  DisciplineState,
  RelVolMode,
  StockRow,
  TradeJournalEntry,
} from '@/types/dashboard';

export function getNowISTParts() {
  const istStr = new Date().toLocaleString('en-GB', {
    timeZone: 'Asia/Kolkata',
    hour12: false,
  });
  const timePart = istStr.split(', ')[1] || '00:00:00';
  const [hh, mm, ss] = timePart.split(':').map((n) => parseInt(n, 10) || 0);
  const dayName = new Date().toLocaleDateString('en-US', {
    timeZone: 'Asia/Kolkata',
    weekday: 'short',
  });
  const isWeekday = dayName !== 'Sat' && dayName !== 'Sun';
  return {
    hh,
    mm,
    ss,
    mins: hh * 60 + mm,
    secsOfDay: hh * 3600 + mm * 60 + ss,
    isWeekday,
  };
}

export function getMarketSessionLabel() {
  const { mins, isWeekday } = getNowISTParts();
  if (!isWeekday) return { open: false, label: 'Weekend', session: 'Closed' };
  if (mins < 9 * 60) return { open: false, label: 'Pre-Open Wait', session: 'Off-Hours' };
  if (mins < 9 * 60 + 15) return { open: false, label: 'Pre-Open', session: 'Pre-Market' };
  if (mins <= 15 * 60 + 30) {
    if (mins < 9 * 60 + 45) return { open: true, label: 'Market Open', session: '🚀 Open Drive' };
    if (mins < 11 * 60 + 30) return { open: true, label: 'Market Open', session: '⚡ Morning' };
    if (mins < 14 * 60) return { open: true, label: 'Market Open', session: '🌤️ Midday' };
    return { open: true, label: 'Market Open', session: '🔥 Power Hour' };
  }
  return { open: false, label: 'Market Closed', session: 'Post-Market' };
}

export function parseHHMMToSecs(hhmm?: string): number {
  const [h, m] = String(hhmm || '09:30')
    .split(':')
    .map((n) => parseInt(n, 10) || 0);
  return h * 3600 + m * 60;
}

export function fmtCountdown(secs: number): string {
  const s = Math.max(0, Math.ceil(secs));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}m ${String(r).padStart(2, '0')}s`;
}

export interface EvaluatedDiscipline {
  blocked: boolean;
  severity: 'clear' | 'warn' | 'locked';
  pill: string;
  reason: string;
  tradesCount: number;
  maxTrades: number;
  realizedPnl: number;
  maxLoss: number;
  effectiveRisk: number;
  isHalfRisk: boolean;
  rules: DisciplineRules;
}

export const DEFAULT_DISCIPLINE_RULES: DisciplineRules = {
  openingLockUntil: '09:30',
  halfRiskUntil: '10:00',
  riskPerTrade: 2500,
  lockRiskAmount: true,
  maxDailyLoss: 5000,
  maxTradesPerDay: 3,
  postLossCooldownMin: 15,
  signalOnlyMode: true,
};

export function evaluateDiscipline(state: DisciplineState): EvaluatedDiscipline {
  const rules = { ...DEFAULT_DISCIPLINE_RULES, ...(state.rules || {}) };
  const trades: TradeJournalEntry[] = Array.isArray(state.trades) ? state.trades : [];
  const realizedPnl = trades.reduce((acc, t) => acc + (Number(t.pnl) || 0), 0);
  const tradesCount = trades.length;
  const maxTrades = Number(rules.maxTradesPerDay) || 3;
  const maxLoss = Number(rules.maxDailyLoss) || 5000;
  const baseRisk = Number(rules.riskPerTrade) || 2500;

  const nowIST = getNowISTParts();
  const marketStartSecs = 9 * 3600 + 15 * 60;
  const openLockSecs = parseHHMMToSecs(rules.openingLockUntil);
  const halfRiskSecs = parseHHMMToSecs(rules.halfRiskUntil);

  const isHalfRisk =
    nowIST.isWeekday && nowIST.secsOfDay >= openLockSecs && nowIST.secsOfDay < halfRiskSecs;
  const effectiveRisk = isHalfRisk ? Math.max(100, Math.round(baseRisk / 2)) : baseRisk;

  if (realizedPnl <= -maxLoss) {
    return {
      blocked: true,
      severity: 'locked',
      pill: '⛔ MAX LOSS HIT — DAY LOCKED',
      reason: `Daily Max Loss (-₹${maxLoss.toLocaleString('en-IN')}) reached. Execution locked to protect capital.`,
      tradesCount,
      maxTrades,
      realizedPnl,
      maxLoss,
      effectiveRisk,
      isHalfRisk,
      rules,
    };
  }

  if (tradesCount >= maxTrades) {
    return {
      blocked: true,
      severity: 'locked',
      pill: `🔒 MAX TRADES (${tradesCount}/${maxTrades})`,
      reason: `Daily trade limit (${maxTrades} trades) reached. Stop trading to avoid overtrading & brokerage bleed.`,
      tradesCount,
      maxTrades,
      realizedPnl,
      maxLoss,
      effectiveRisk,
      isHalfRisk,
      rules,
    };
  }

  if (nowIST.isWeekday && nowIST.secsOfDay >= marketStartSecs && nowIST.secsOfDay < openLockSecs) {
    const rem = openLockSecs - nowIST.secsOfDay;
    return {
      blocked: true,
      severity: 'warn',
      pill: `⏳ OPENING LOCK (${fmtCountdown(rem)})`,
      reason: `No early 9:16 trades! Execution unlocks at ${rules.openingLockUntil} IST (${fmtCountdown(rem)} left).`,
      tradesCount,
      maxTrades,
      realizedPnl,
      maxLoss,
      effectiveRisk,
      isHalfRisk,
      rules,
    };
  }

  const cooldownMin = Number(rules.postLossCooldownMin) || 0;
  if (cooldownMin > 0) {
    const lastLoss = trades.find((t) => t.status === 'LOSS' && t.closed_at);
    if (lastLoss && lastLoss.closed_at) {
      const elapsedSec = (Date.now() - new Date(lastLoss.closed_at).getTime()) / 1000;
      const remSec = cooldownMin * 60 - elapsedSec;
      if (remSec > 0) {
        return {
          blocked: true,
          severity: 'warn',
          pill: `⏳ LOSS COOLDOWN (${fmtCountdown(remSec)})`,
          reason: `Revenge-trade protection active for ${fmtCountdown(remSec)} after your last loss.`,
          tradesCount,
          maxTrades,
          realizedPnl,
          maxLoss,
          effectiveRisk,
          isHalfRisk,
          rules,
        };
      }
    }
  }

  return {
    blocked: false,
    severity: isHalfRisk ? 'warn' : 'clear',
    pill: isHalfRisk
      ? `🛡️ HALF-RISK START (₹${effectiveRisk.toLocaleString('en-IN')})`
      : '🟢 DISCIPLINE CLEAR',
    reason: '',
    tradesCount,
    maxTrades,
    realizedPnl,
    maxLoss,
    effectiveRisk,
    isHalfRisk,
    rules,
  };
}

export function getNormalizedRelVol(raw: number | null | undefined, mode: RelVolMode): number {
  if (raw == null || !Number.isFinite(Number(raw))) return 0;
  const num = Number(raw);
  if (mode === 'pct100') return num / 100;
  return num;
}

export function formatRelVol(raw: number | null | undefined, mode: RelVolMode): string {
  if (raw == null || !Number.isFinite(Number(raw))) return '—';
  const num = Number(raw);
  if (mode === 'raw') {
    if (num >= 1_000_000) return `${(num / 1_000_000).toFixed(2)}M`;
    if (num >= 1_000) return `${(num / 1_000).toFixed(1)}K`;
    return String(Math.round(num));
  }
  const val = mode === 'pct100' ? num / 100 : num;
  return `${val.toFixed(2)}x`;
}

export function generateFyersBasket(
  stock: string,
  entryPrice: number,
  slPrice: number,
  qty: number,
  direction: 'BUY' | 'SELL' = 'BUY'
) {
  const sym = `NSE:${String(stock).toUpperCase()}-EQ`;
  return [
    {
      symbol: sym,
      qty: Math.max(1, parseInt(String(qty), 10) || 1),
      type: 1,
      side: direction === 'SELL' ? -1 : 1,
      productType: 'INTRADAY',
      limitPrice: parseFloat(Number(entryPrice || 0).toFixed(2)),
      stopPrice: slPrice > 0 ? parseFloat(Number(slPrice).toFixed(2)) : 0,
      validity: 'DAY',
      disclosedQty: 0,
      offlineOrder: false,
      stopLoss: 0,
      takeProfit: 0,
    },
  ];
}

export function getFyersOrderUrl(stock: string): string {
  return `https://trade.fyers.in/?symbol=${encodeURIComponent(`NSE:${stock.toUpperCase()}-EQ`)}`;
}

export function getDhanOrderUrl(stock: string, direction: 'BUY' | 'SELL' = 'BUY'): string {
  return `https://web.dhan.co/index/order?symbol=${encodeURIComponent(`NSE:${stock.toUpperCase()}`)}&type=${direction}`;
}

export function getChartinkUrl(stock: string): string {
  return `https://chartink.com/stocks-new?symbol=${encodeURIComponent(stock.toUpperCase())}`;
}

export function exportRowsToCsv(rows: StockRow[], filename: string) {
  const headers = ['Time', 'Stock', 'Sector', 'Rel Vol', '% Chg', 'ADR %', 'Price', 'Count', 'Scan'];
  const csvLines = [
    headers.join(','),
    ...rows.map((r) =>
      [
        `"${(r.date_ist ? `${r.date_ist} ` : '') + (r.time_ist || '')}"`,
        `"${r.stock}"`,
        `"${r.sector || ''}"`,
        r.rel_vol ?? '',
        r.pct_change ?? '',
        r.adr_pct ?? '',
        r.trigger_price ?? '',
        r.count ?? 1,
        `"${(r.scan_name || '').replace(/"/g, '""')}"`,
      ].join(',')
    ),
  ];
  const blob = new Blob([csvLines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
