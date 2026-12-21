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

  // Keep popover inside viewport
  const left = Math.min(window.innerWidth - 360, Math.max(12, x + 16));
  const top = Math.min(window.innerHeight - 250, Math.max(12, y - 40));

  const candles = data?.candles || [];
  const price = data?.price ?? candles[candles.length - 1]?.c ?? null;
  const prevClose = data?.prevClose ?? null;
  const pct =
    price != null && prevClose != null && prevClose > 0
      ? ((price - prevClose) / prevClose) * 100
      : null;

  const w = 316;
  const h = 135;
  const padT = 8;
  const padB = 26; // bottom 22px for volume bars
  const priceH = h - padT - padB;

  const highs = candles.map((c) => c.h);
  const lows = candles.map((c) => c.l);
  const maxP = highs.length ? Math.max(...highs) : 100;
  const minP = lows.length ? Math.min(...lows) : 0;
  const spanP = Math.max(0.05, maxP - minP);
  const maxV = candles.length ? Math.max(...candles.map((c) => c.v), 1) : 1;

  const toY = (p: number) => padT + priceH - ((p - minP) / spanP) * priceH;

  return (
    <div
      className="fixed z-50 pointer-events-none animate-modal"
      style={{ left, top }}
    >
      <Card className="w-[344px] border-border bg-card/95 p-3 shadow-2xl backdrop-blur-xl">
        <div className="mb-2 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="text-xs font-extrabold text-foreground">{symbol}</span>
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

        {loading ? (
          <div className="flex h-[135px] items-center justify-center text-[11px] text-muted-foreground">
            Loading 5m candles…
          </div>
        ) : error || candles.length === 0 ? (
          <div className="flex h-[135px] items-center justify-center text-[11px] text-muted-foreground">
            {error || 'No intraday candles available'}
          </div>
        ) : (
          <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-[135px] overflow-visible">
            {/* Prev Close dashed line */}
            {prevClose != null && prevClose >= minP && prevClose <= maxP && (
              <line
                x1={0}
                y1={toY(prevClose)}
                x2={w}
                y2={toY(prevClose)}
                stroke="var(--muted-foreground)"
                strokeWidth="0.8"
                strokeDasharray="3 3"
                opacity="0.5"
              />
            )}

            {candles.map((c, i) => {
              const step = w / candles.length;
              const cx = i * step + step / 2;
              const bodyW = Math.max(1.5, step * 0.62);
              const isUp = c.c >= c.o;
              const color = isUp ? 'var(--gain-color)' : 'var(--loss-color)';
              const yOpen = toY(c.o);
              const yClose = toY(c.c);
              const yHigh = toY(c.h);
              const yLow = toY(c.l);
              const bodyTop = Math.min(yOpen, yClose);
              const bodyH = Math.max(1, Math.abs(yOpen - yClose));

              const volH = (c.v / maxV) * 20;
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
                    y={h - volH}
                    width={bodyW}
                    height={volH}
                    fill={color}
                    opacity="0.35"
                  />
                </g>
              );
            })}
          </svg>
        )}

        <div className="mt-1.5 flex items-center justify-between text-[10px] text-muted-foreground">
          <span>{candles.length} candles (NSE)</span>
          <span>Click symbol to open Chartink ↗</span>
        </div>
      </Card>
    </div>
  );
}
