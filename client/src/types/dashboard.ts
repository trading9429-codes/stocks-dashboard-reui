export interface ScanHit {
  scan_name: string;
  scan_url?: string;
  time_ist?: string;
  trigger_price?: number;
}

export interface StockRow {
  stock: string;
  trigger_price: number | null;
  datetime?: string;
  ts_ist?: number;
  time_ist?: string;
  date_ist?: string;
  trade_date_ist?: string;
  count: number;
  lastUpdated?: string;
  scan_name?: string;
  scan_url?: string;
  alert_name?: string;
  scans?: ScanHit[] | string[];
  sector?: string;
  rel_vol?: number | null;
  pct_change?: number | null;
  adr_pct?: number | null;
  streak_days?: number;
  extra_data?: Record<string, unknown>;
}

export interface BreadthState {
  ratio: number | null;
  status: 'GO' | 'NO_GO' | 'UNKNOWN';
  threshold: number;
  recorded_at: string | null;
  time_ist: string | null;
  source: string | null;
  lastCheck: string | null;
  upCount: number | null;
  downCount: number | null;
  pollIntervalSec: number;
}

export interface BreadthHistoryItem {
  id?: number;
  ratio: number;
  status: string;
  threshold?: number;
  source?: string;
  time_ist: string;
  recorded_at: string;
}

export interface AlertRules {
  gateByBreadth: boolean;
  highConvictionOnly: boolean;
  minRelVol: number;
  mutedScans: string[];
}

export interface DisciplineRules {
  openingLockUntil: string;
  halfRiskUntil: string;
  riskPerTrade: number;
  lockRiskAmount: boolean;
  maxDailyLoss: number;
  maxTradesPerDay: number;
  postLossCooldownMin: number;
  signalOnlyMode: boolean;
}

export interface TradeJournalEntry {
  id: number;
  trade_date_ist?: string;
  stock: string;
  direction: 'long' | 'short';
  entry_price: number;
  locked_sl: number;
  target1?: number | null;
  target2?: number | null;
  qty: number;
  risk_amount: number;
  scan_name?: string | null;
  broker?: string | null;
  status: 'OPEN' | 'WIN' | 'LOSS' | 'BE';
  pnl: number;
  time_ist?: string;
  closed_at?: string | null;
}

export interface DisciplineState {
  rules: DisciplineRules;
  trades: TradeJournalEntry[];
}

export type RelVolMode = 'ratio' | 'pct100' | 'raw';

export type QuickFilter =
  | 'all'
  | 'aplus'
  | 'rv2'
  | 'rv1.5'
  | 'gainers'
  | 'confluence'
  | 'open'
  | 'power'
  | 'starred';

export interface ToastMessage {
  id: string;
  title?: string;
  message: string;
  variant: 'new' | 'info' | 'warn' | 'error';
  stockRow?: StockRow;
}
