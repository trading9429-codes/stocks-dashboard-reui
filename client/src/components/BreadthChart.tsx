import React, { useId, useMemo, useState } from 'react';
import type { BreadthHistoryItem } from '@/types/dashboard';

interface BreadthChartProps {
  history: BreadthHistoryItem[];
  height?: number;
  compact?: boolean;
}

export function BreadthChart({ history, height = 110, compact = false }: BreadthChartProps) {
  const uid = useId().replace(/:/g, '');
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  // Sort chronologically (oldest -> newest)
  const points = useMemo(() => {
    return [...history]
      .filter((h) => Number.isFinite(Number(h.ratio)))
      .sort((a, b) => new Date(a.recorded_at).getTime() - new Date(b.recorded_at).getTime());
  }, [history]);

  const width = 420;
  const padL = compact ? 26 : 32;
  const padR = 8;
  const padT = 10;
  const padB = compact ? 16 : 20;
  const innerW = width - padL - padR;
  const innerH = height - padT - padB;

  const { minVal, maxVal, y400, coords, linePath, areaPath } = useMemo(() => {
    const vals = points.map((p) => Number(p.ratio));
    const rawMin = vals.length ? Math.min(...vals, 300) : 200;
    const rawMax = vals.length ? Math.max(...vals, 500) : 600;
    const minV = Math.max(0, Math.floor((rawMin - 30) / 50) * 50);
    const maxV = Math.ceil((rawMax + 30) / 50) * 50;
    const span = Math.max(50, maxV - minV);

    const toY = (v: number) => padT + innerH - ((v - minV) / span) * innerH;
    const yThreshold = toY(400);

    const pts = points.map((p, i) => {
      const x =
        points.length === 1
          ? padL + innerW / 2
          : padL + (i / (points.length - 1)) * innerW;
      const y = toY(Number(p.ratio));
      return { x, y, val: Number(p.ratio), time: p.time_ist };
    });

    const lp = pts
      .map((pt, i) => `${i === 0 ? 'M' : 'L'}${pt.x.toFixed(1)},${pt.y.toFixed(1)}`)
      .join(' ');

    const ap =
      pts.length > 0
        ? `${lp} L${pts[pts.length - 1].x.toFixed(1)},${(padT + innerH).toFixed(1)} L${pts[0].x.toFixed(1)},${(padT + innerH).toFixed(1)} Z`
        : '';

    return {
      minVal: minV,
      maxVal: maxV,
      y400: yThreshold,
      coords: pts,
      linePath: lp,
      areaPath: ap,
    };
  }, [points, innerW, innerH, padL, padT]);

  if (points.length === 0) {
    return (
      <div
        className="flex items-center justify-center rounded-lg border border-dashed border-border text-[11px] text-muted-foreground"
        style={{ height }}
      >
        No 4.5R readings recorded today yet
      </div>
    );
  }

  const hovered = hoverIdx != null ? coords[hoverIdx] : null;
  const aboveHeight = Math.max(0, y400 - padT);

  return (
    <div className="relative w-full select-none">
      {hovered && (
        <div className="mb-1 flex items-center justify-between text-[10.5px] font-mono">
          <span className="text-muted-foreground">{hovered.time} IST</span>
          <span className={hovered.val > 400 ? 'text-gain font-bold' : 'text-loss font-bold'}>
            {hovered.val.toFixed(1)} · {hovered.val > 400 ? '✓ GO (>400)' : '✕ NO-GO'}
          </span>
        </div>
      )}

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full overflow-visible"
        style={{ height }}
        onMouseLeave={() => setHoverIdx(null)}
      >
        <defs>
          {/* Clip region strictly ABOVE the 400 threshold line */}
          <clipPath id={`above-400-${uid}`}>
            <rect x={padL} y={0} width={innerW} height={Math.max(0, y400)} />
          </clipPath>
          {/* Clip region strictly BELOW the 400 threshold line */}
          <clipPath id={`below-400-${uid}`}>
            <rect x={padL} y={y400} width={innerW} height={Math.max(0, padT + innerH - y400)} />
          </clipPath>
          <linearGradient id={`grad-above-${uid}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--gain-color)" stopOpacity="0.38" />
            <stop offset="100%" stopColor="var(--gain-color)" stopOpacity="0.06" />
          </linearGradient>
          <linearGradient id={`grad-below-${uid}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--loss-color)" stopOpacity="0.16" />
            <stop offset="100%" stopColor="var(--loss-color)" stopOpacity="0.02" />
          </linearGradient>
        </defs>

        {/* Subtle Y-axis labels */}
        <text x={padL - 4} y={padT + 4} textAnchor="end" fontSize="9" fill="currentColor" className="text-muted-foreground font-mono">
          {maxVal}
        </text>
        <text x={padL - 4} y={padT + innerH} textAnchor="end" fontSize="9" fill="currentColor" className="text-muted-foreground font-mono">
          {minVal}
        </text>

        {/* Highlighted zone background above 400 */}
        {aboveHeight > 0 && (
          <rect
            x={padL}
            y={padT}
            width={innerW}
            height={aboveHeight}
            fill="var(--gain-color)"
            fillOpacity="0.05"
          />
        )}

        {/* Shaded Areas: Above 400 (Gain) vs Below 400 (Loss) */}
        <path d={areaPath} fill={`url(#grad-above-${uid})`} clipPath={`url(#above-400-${uid})`} />
        <path d={areaPath} fill={`url(#grad-below-${uid})`} clipPath={`url(#below-400-${uid})`} />

        {/* 400 Threshold Line */}
        <line
          x1={padL}
          y1={y400}
          x2={padL + innerW}
          y2={y400}
          stroke="var(--warning)"
          strokeWidth="1.25"
          strokeDasharray="4 3"
        />
        <text
          x={padL - 4}
          y={y400 + 3}
          textAnchor="end"
          fontSize="9"
          fontWeight="700"
          fill="var(--warning)"
          className="font-mono"
        >
          400
        </text>

        {/* Line Stroke: Above 400 highlighted in Gain color, Below 400 in Loss color */}
        <path
          d={linePath}
          fill="none"
          stroke="var(--loss-color)"
          strokeWidth="1.75"
          strokeLinecap="round"
          strokeLinejoin="round"
          clipPath={`url(#below-400-${uid})`}
        />
        <path
          d={linePath}
          fill="none"
          stroke="var(--gain-color)"
          strokeWidth="2.25"
          strokeLinecap="round"
          strokeLinejoin="round"
          clipPath={`url(#above-400-${uid})`}
        />

        {/* Points & Hover Targets */}
        {coords.map((pt, i) => {
          const isAbove = pt.val > 400;
          const isActive = hoverIdx === i || i === coords.length - 1;
          return (
            <g key={i}>
              {isActive && (
                <circle
                  cx={pt.x}
                  cy={pt.y}
                  r={hoverIdx === i ? 4 : 3}
                  fill={isAbove ? 'var(--gain-color)' : 'var(--loss-color)'}
                  stroke="var(--card)"
                  strokeWidth="1.5"
                />
              )}
              <rect
                x={pt.x - Math.max(6, innerW / Math.max(2, coords.length * 2))}
                y={padT}
                width={Math.max(12, innerW / Math.max(1, coords.length))}
                height={innerH}
                fill="transparent"
                onMouseEnter={() => setHoverIdx(i)}
              />
            </g>
          );
        })}

        {/* X-axis start / end times */}
        <text
          x={padL}
          y={height - 3}
          textAnchor="start"
          fontSize="9"
          fill="currentColor"
          className="text-muted-foreground font-mono"
        >
          {coords[0]?.time || ''}
        </text>
        <text
          x={padL + innerW}
          y={height - 3}
          textAnchor="end"
          fontSize="9"
          fill="currentColor"
          className="text-muted-foreground font-mono"
        >
          {coords[coords.length - 1]?.time || ''}
        </text>
      </svg>
    </div>
  );
}
