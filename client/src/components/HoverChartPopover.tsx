import React, { useEffect, useState } from 'react';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/reui/badge';

interface Candle {
  t: number;
  o: number;
  h: number;
  l: number;
  c: number;
  v: number;
}

interface ChartResponse {
  symbol: string;
  price: number | null;
  prevClose: number | null;
  candles: Candle[];
}

interface HoverChartPopoverProps {
  symbol: string;
  x: number;
  y: number;
}

const memCache = new Map<string, { ts: number; data: ChartResponse }>();

function formatISTTime(unixSec: number): string {
  try {
    return new Date(unixSec * 1000).toLocaleTimeString('en-IN', {
      timeZone: 'Asia/Kolkata',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
  } catch {
    return '';
  }
}

export function HoverChartPopover({ symbol, x, y }: HoverChartPopoverProps) {
  const [data, setData] = useState<ChartResponse | null>(() => {
    const c = memCache.get(symbol);
    return c && Date.now() - c.ts < 60_000 ? c.data : null;
  });
  const [loading, setLoading] = useState(!data);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const c = memCache.get(symbol);
    if (c && Date.now() - c.ts < 60_000) {
      setData(c.data);
      setLoading(false);
      setError(null);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError(null);

    fetch(`/api/chart/${encodeURIComponent(symbol)}`)
      .then((r) => r.json())
      .then((json) => {
        if (cancelled) return;
        if (json.error) throw new Error(json.error);
        memCache.set(symbol, { ts: Date.now(), data: json });
        setData(json);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Chart unavailable');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [symbol]);

  // Keep popover cleanly inside viewport (flip left/up when near edges)
  const popW = 392;
  const popH = 290;
  const left =
    x + 18 + popW > window.innerWidth - 12
      ? Math.max(12, x - popW - 14)
      : Math.max(12, x + 18);
  const top =
    y - 40 + popH > window.innerHeight - 12
      ? Math.max(12, window.innerHeight - popH - 12)
      : Math.max(12, y - 40);

  const candles = data?.candles || [];
  const price = data?.price ?? candles[candles.length - 1]?.c ?? null;
  const prevClose = data?.prevClose ?? null;
  const pct =
    price != null && prevClose != null && prevClose > 0
      ? ((price - prevClose) / prevClose) * 100
      : null;

  const dayOpen = candles.length ? candles[0].o : null;
  const highs = candles.map((c) => c.h);
  const lows = candles.map((c) => c.l);
  const maxP = highs.length ? Math.max(...highs) : 100;
  const minP = lows.length ? Math.min(...lows) : 0;
  const spanP = Math.max(0.05, maxP - minP);
  const midP = (maxP + minP) / 2;
  const maxV = candles.length ? Math.max(...candles.map((c) => c.v), 1) : 1;

  const w = 352;
  const h = 168;
  const padT = 8;
  const padR = 52; // space for right-side price axis labels
  const volHMax = 28;
  const gap = 8;
  const plotW = w - padR;
  const priceH = h - padT - volHMax - gap;
  const volBaseY = h - 2;

  const toY = (p: number) => padT + priceH - ((p - minP) / spanP) * priceH;
  const firstTime = candles.length ? formatISTTime(candles[0].t) : '';
  const midTime = candles.length > 2 ? formatISTTime(candles[Math.floor(candles.length / 2)].t) : '';
  const lastTime = candles.length ? formatISTTime(candles[candles.length - 1].t) : '';
  const showPrevClose = prevClose != null && prevClose >= minP && prevClose <= maxP;

  return (
    <div
      className="fixed z-50 pointer-events-none animate-modal"
      style={{ left, top }}
    >
      {/* Solid bg-popover avoids Tailwind v3 dropping opacity modifiers on hex CSS vars */}
      <Card
        className="w-[392px] border-border bg-popover p-3.5 text-popover-foreground shadow-[0_18px_48px_-8px_rgba(0,0,0,0.75)] ring-1 ring-border backdrop-blur-none"
        style={{ backgroundColor: 'var(--popover)' }}
      >
        <div className="mb-2 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="text-sm font-extrabold tracking-tight text-foreground">{symbol}</span>
            <Badge variant="secondary" size="xs">
              5m Intraday
            </Badge>
          </div>
          <div className="flex items-center gap-1.5 font-mono text-xs tabular-nums">
            {price != null && <span className="font-bold text-foreground">₹{price.toFixed(2)}</span>}
            {pct != null && (
              <span className={pct >= 0 ? 'text-gain font-semibold' : 'text-loss font-semibold'}>
                {pct >= 0 ? '▲ +' : '▼ '}
                {pct.toFixed(2)}%
              </span>
            )}
          </div>
        </div>

        {candles.length > 0 && (
          <div className="mb-2 grid grid-cols-4 gap-1 rounded-md border border-border bg-muted px-2 py-1 font-mono text-[10px] tabular-nums">
            <div>
              <span className="text-muted-foreground">O </span>
              <span className="font-semibold text-foreground">{dayOpen?.toFixed(1) ?? '—'}</span>
            </div>
            <div>
              <span className="text-muted-foreground">H </span>
              <span className="font-semibold text-gain">{maxP.toFixed(1)}</span>
            </div>
            <div>
              <span className="text-muted-foreground">L </span>
              <span className="font-semibold text-loss">{minP.toFixed(1)}</span>
            </div>
            <div className="text-right">
              <span className="text-muted-foreground">PC </span>
              <span className="font-semibold text-foreground">{prevClose?.toFixed(1) ?? '—'}</span>
            </div>
          </div>
        )}

        <div className="rounded-lg border border-border bg-background px-2 pt-1.5 pb-1">
          {loading ? (
            <div className="flex h-[168px] items-center justify-center text-[11px] text-muted-foreground">
              Loading 5m candles…
            </div>
          ) : error || candles.length === 0 ? (
            <div className="flex h-[168px] items-center justify-center text-[11px] text-muted-foreground">
              {error || 'No intraday candles available'}
            </div>
          ) : (
            <>
              <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-[168px]">
                {/* Horizontal gridlines */}
                {[maxP, midP, minP].map((level, idx) => (
                  <g key={idx}>
                    <line
                      x1={0}
                      y1={toY(level)}
                      x2={plotW}
                      y2={toY(level)}
                      stroke="var(--border)"
                      strokeWidth="0.75"
                    />
                    <text
                      x={plotW + 5}
                      y={toY(level) + 3}
                      fontSize="9"
                      fill="var(--muted-foreground)"
                      className="font-mono tabular-nums"
                    >
                      {level.toFixed(level >= 1000 ? 0 : 1)}
                    </text>
                  </g>
                ))}

                {/* Volume baseline separator */}
                <line
                  x1={0}
                  y1={padT + priceH + gap / 2}
                  x2={plotW}
                  y2={padT + priceH + gap / 2}
                  stroke="var(--border)"
                  strokeWidth="0.75"
                  strokeDasharray="2 2"
                />

                {/* Prev Close dashed line + tag */}
                {showPrevClose && prevClose != null && (
                  <g>
                    <line
                      x1={0}
                      y1={toY(prevClose)}
                      x2={plotW}
                      y2={toY(prevClose)}
                      stroke="var(--warning)"
                      strokeWidth="1"
                      strokeDasharray="3 3"
                      opacity="0.85"
                    />
                    <rect
                      x={plotW + 2}
                      y={toY(prevClose) - 6}
                      width={48}
                      height={12}
                      rx={2}
                      fill="var(--warning)"
                    />
                    <text
                      x={plotW + 26}
                      y={toY(prevClose) + 3}
                      textAnchor="middle"
                      fontSize="8.5"
                      fontWeight="700"
                      fill="#09090b"
                      className="font-mono tabular-nums"
                    >
                      {prevClose.toFixed(prevClose >= 1000 ? 0 : 1)}
                    </text>
                  </g>
                )}

                {candles.map((c, i) => {
                  const step = plotW / candles.length;
                  const cx = i * step + step / 2;
                  const bodyW = Math.max(1.8, Math.min(7, step * 0.65));
                  const isUp = c.c >= c.o;
                  const color = isUp ? 'var(--gain-color)' : 'var(--loss-color)';
                  const yOpen = toY(c.o);
                  const yClose = toY(c.c);
                  const yHigh = toY(c.h);
                  const yLow = toY(c.l);
                  const bodyTop = Math.min(yOpen, yClose);
                  const bodyH = Math.max(1.2, Math.abs(yOpen - yClose));

                  const volH = Math.max(1, (c.v / maxV) * volHMax);
                  return (
                    <g key={c.t}>
                      {/* Wick */}
                      <line x1={cx} y1={yHigh} x2={cx} y2={yLow} stroke={color} strokeWidth="1" />
                      {/* Body */}
                      <rect
                        x={cx - bodyW / 2}
                        y={bodyTop}
                        width={bodyW}
                        height={bodyH}
                        fill={color}
                        rx="0.5"
                      />
                      {/* Volume bar */}
                      <rect
                        x={cx - bodyW / 2}
                        y={volBaseY - volH}
                        width={bodyW}
                        height={volH}
                        fill={color}
                        opacity="0.55"
                      />
                    </g>
                  );
                })}
              </svg>
              <div className="mt-0.5 flex items-center justify-between pr-[48px] font-mono text-[9.5px] text-muted-foreground tabular-nums">
                <span>{firstTime}</span>
                <span>{midTime}</span>
                <span>{lastTime}</span>
              </div>
            </>
          )}
        </div>

        <div className="mt-1.5 flex items-center justify-between text-[10px] text-muted-foreground">
          <span>{candles.length} candles (NSE · IST)</span>
          <span>Click symbol to open Chartink ↗</span>
        </div>
      </Card>
    </div>
  );
}
