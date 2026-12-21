import React, { useMemo, useRef, useState } from 'react';
import {
  flexRender,
  getCoreRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useReactTable,
  type ColumnDef,
  type SortingState,
} from '@tanstack/react-table';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Crosshair,
  ExternalLink,
  FilterX,
  LineChart,
  SearchX,
  ShoppingCart,
  Star,
} from 'lucide-react';
import { Badge } from '@/components/reui/badge';
import { Button } from '@/components/ui/button';
import { resolveSector } from '@/data/sectors';
import { HoverChartPopover } from '@/components/HoverChartPopover';
import { formatRelVol, getChartinkUrl, getNormalizedRelVol } from '@/lib/trading';
import type { RelVolMode, StockRow } from '@/types/dashboard';

interface ReuiDataGridProps {
  data: StockRow[];
  isHistory?: boolean;
  relVolMode: RelVolMode;
  starredStocks: Set<string>;
  onToggleStar: (stock: string) => void;
  flashedStocks?: Set<string>;
  selectedStock?: string | null;
  onSelectStock?: (stock: string) => void;
  checkedStocks?: Set<string>;
  onToggleCheck?: (stock: string) => void;
  onToggleCheckAll?: (stocks: string[]) => void;
  dense?: boolean;
  execBlocked?: boolean;
  hasActiveFilters?: boolean;
  onResetFilters?: () => void;
  onOpenTV: (row: StockRow) => void;
  onOpenSizer: (stock: string, price: number, scanName: string) => void;
  onOpenBroker: (stock: string, price: number, scanName: string, broker: 'fyers' | 'dhan') => void;
  onCopyBasket: (row: StockRow) => void;
  onFilterScan?: (scanName: string) => void;
}

export function ReuiDataGrid({
  data,
  isHistory = false,
  relVolMode,
  starredStocks,
  onToggleStar,
  flashedStocks,
  selectedStock,
  onSelectStock,
  checkedStocks,
  onToggleCheck,
  onToggleCheckAll,
  dense = false,
  execBlocked = false,
  hasActiveFilters = false,
  onResetFilters,
  onOpenTV,
  onOpenSizer,
  onOpenBroker,
  onCopyBasket,
  onFilterScan,
}: ReuiDataGridProps) {
  const [sorting, setSorting] = useState<SortingState>([{ id: 'ts_ist', desc: true }]);
  const [hoverChart, setHoverChart] = useState<{ symbol: string; x: number; y: number } | null>(null);
  const hoverTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const handleSymbolEnter = (symbol: string, e: React.MouseEvent) => {
    const x = e.clientX;
    const y = e.clientY;
    if (hoverTimerRef.current) clearTimeout(hoverTimerRef.current);
    hoverTimerRef.current = setTimeout(() => {
      setHoverChart({ symbol, x, y });
    }, 180);
  };

  const handleSymbolLeave = () => {
    if (hoverTimerRef.current) clearTimeout(hoverTimerRef.current);
    setHoverChart(null);
  };

  const columns = useMemo<ColumnDef<StockRow>[]>(
    () => [
      ...(checkedStocks && onToggleCheck
        ? [
            {
              id: 'select',
              enableSorting: false,
              header: () => {
                const visibleSyms = data.map((d) => d.stock);
                const allChecked =
                  visibleSyms.length > 0 && visibleSyms.every((s) => checkedStocks.has(s));
                return (
                  <input
                    type="checkbox"
                    checked={allChecked}
                    onChange={() => onToggleCheckAll?.(visibleSyms)}
                    className="h-3.5 w-3.5 accent-primary cursor-pointer"
                    aria-label="Select all"
                  />
                );
              },
              cell: ({ row }: { row: { original: StockRow } }) => (
                <div onClick={(e) => e.stopPropagation()}>
                  <input
                    type="checkbox"
                    checked={checkedStocks.has(row.original.stock)}
                    onChange={() => onToggleCheck(row.original.stock)}
                    className="h-3.5 w-3.5 accent-primary cursor-pointer"
                    aria-label={`Select ${row.original.stock}`}
                  />
                </div>
              ),
            } as ColumnDef<StockRow>,
          ]
        : []),
      {
        id: 'ts_ist',
        accessorFn: (r) => r.ts_ist ?? 0,
        header: isHistory ? 'Date / Time' : 'Time',
        cell: ({ row }) => {
          const r = row.original;
          return (
            <span className="font-mono text-[11px] tabular-nums text-muted-foreground whitespace-nowrap">
              {isHistory && r.date_ist ? `${r.date_ist} ` : ''}
              {r.time_ist || '—'}
            </span>
          );
        },
      },
      {
        id: 'stock',
        accessorKey: 'stock',
        header: 'Symbol',
        cell: ({ row }) => {
          const r = row.original;
          const isStarred = starredStocks.has(r.stock);
          const normRv = getNormalizedRelVol(r.rel_vol, relVolMode);
          const scansN = Array.isArray(r.scans) ? r.scans.length : 1;
          const isHighConviction = normRv >= 2.0 && scansN >= 2;

          return (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleStar(r.stock);
                }}
                className="text-muted-foreground hover:text-amber-400 transition-colors cursor-pointer"
                title={isStarred ? 'Remove from Watchlist' : 'Add to Watchlist'}
              >
                <Star
                  className={`h-3.5 w-3.5 ${
                    isStarred ? 'fill-amber-400 text-amber-400' : ''
                  }`}
                />
              </button>
              <button
                type="button"
                onMouseEnter={(e) => handleSymbolEnter(r.stock, e)}
                onMouseLeave={handleSymbolLeave}
                onClick={(e) => {
                  e.stopPropagation();
                  handleSymbolLeave();
                  onOpenTV(r);
                }}
                className="flex items-center gap-2 font-semibold text-[13px] text-foreground hover:text-primary transition-colors cursor-pointer"
                title="Hover for 5m chart · Click to open Chartink"
              >
                <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-border/80 bg-gradient-to-br from-secondary to-muted font-mono text-[10px] font-bold text-foreground/80 shadow-sm">
                  {r.stock.slice(0, 2)}
                </span>
                <span>{r.stock}</span>
              </button>
              {isHighConviction && (
                <Badge variant="success-light" size="xs" radius="full" title="High Conviction: RV ≥ 2x & Multi-Scan">
                  ★ A+
                </Badge>
              )}
              {(r.streak_days ?? 1) >= 2 && (
                <Badge variant="focus-light" size="xs" radius="full">
                  {r.streak_days}d
                </Badge>
              )}
            </div>
          );
        },
      },
      {
        id: 'sector',
        accessorFn: (r) => resolveSector(r.stock, r.sector),
        header: 'Sector',
        cell: ({ getValue }) => (
          <Badge variant="secondary" size="sm">
            {String(getValue())}
          </Badge>
        ),
      },
      {
        id: 'rel_vol',
        accessorFn: (r) => getNormalizedRelVol(r.rel_vol, relVolMode),
        header: 'Rel Vol',
        cell: ({ row }) => {
          const r = row.original;
          if (r.rel_vol == null) return <span className="text-muted-foreground/50">—</span>;
          const normRv = getNormalizedRelVol(r.rel_vol, relVolMode);
          const tierSymbol = normRv >= 2 ? '★ ' : normRv >= 1.5 ? '◆ ' : '';
          return (
            <Badge
              variant={normRv >= 2 ? 'success-light' : normRv >= 1.5 ? 'info-light' : 'secondary'}
              size="sm"
              className="font-mono tabular-nums"
            >
              {tierSymbol}
              {formatRelVol(r.rel_vol, relVolMode)}
            </Badge>
          );
        },
      },
      {
        id: 'pct_change',
        accessorFn: (r) => (r.pct_change != null ? Number(r.pct_change) : -999),
        header: '% Chg',
        cell: ({ row }) => {
          const pct = row.original.pct_change != null ? Number(row.original.pct_change) : null;
          if (pct == null) return <span className="text-muted-foreground/50">—</span>;
          const isUp = pct > 0;
          const isDown = pct < 0;
          return (
            <span
              className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 font-mono text-[11px] font-semibold tabular-nums ${
                isUp ? 'pill-gain' : isDown ? 'pill-loss' : 'text-muted-foreground'
              }`}
            >
              <span aria-hidden="true">{isUp ? '▲' : isDown ? '▼' : '•'}</span>
              {isUp ? `+${pct.toFixed(2)}%` : `${pct.toFixed(2)}%`}
            </span>
          );
        },
      },
      {
        id: 'adr_pct',
        accessorFn: (r) => (r.adr_pct != null ? Number(r.adr_pct) : 0),
        header: 'ADR %',
        cell: ({ row }) => {
          const adr = row.original.adr_pct != null ? Number(row.original.adr_pct) : null;
          return adr != null ? (
            <span className="font-mono tabular-nums text-muted-foreground">{adr.toFixed(1)}%</span>
          ) : (
            <span className="text-muted-foreground/50">—</span>
          );
        },
      },
      {
        id: 'trigger_price',
        accessorFn: (r) => Number(r.trigger_price || 0),
        header: 'Price',
        cell: ({ row }) => (
          <span className="font-mono font-bold tabular-nums text-foreground">
            ₹{Number(row.original.trigger_price || 0).toFixed(2)}
          </span>
        ),
      },
      {
        id: 'count',
        accessorFn: (r) => r.count || 1,
        header: 'Hits',
        cell: ({ row }) => {
          const cnt = row.original.count || 1;
          return (
            <Badge variant={cnt >= 3 ? 'warning-light' : 'secondary'} size="sm" radius="full">
              {cnt}x
            </Badge>
          );
        },
      },
      {
        id: 'scan_name',
        accessorFn: (r) => r.scan_name || r.alert_name || 'Scanner',
        header: 'Scanner',
        cell: ({ row }) => {
          const r = row.original;
          const scansList = Array.isArray(r.scans) ? r.scans : [];
          const scansN = scansList.length || 1;
          const tooltip = scansList
            .map((s) => (typeof s === 'string' ? s : s.scan_name))
            .filter(Boolean)
            .join(' • ');
          return (
            <div
              className="flex max-w-[200px] items-center gap-1.5 truncate"
              title={tooltip || r.scan_name}
            >
              {scansN >= 2 && (
                <Badge variant="info-light" size="xs" radius="full">
                  ⚡{scansN}
                </Badge>
              )}
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  const sName = r.scan_name || r.alert_name;
                  if (sName && onFilterScan) onFilterScan(sName);
                }}
                className="truncate text-xs text-muted-foreground hover:text-primary hover:underline cursor-pointer text-left"
                title="Click to filter by this scanner"
              >
                {r.scan_name || r.alert_name || 'Scanner'}
              </button>
            </div>
          );
        },
      },
      {
        id: 'actions',
        enableSorting: false,
        header: () => <div className="text-right">Execute</div>,
        cell: ({ row }) => {
          const r = row.original;
          const price = Number(r.trigger_price || 0);
          return (
            <div className="flex items-center justify-end gap-1" onClick={(e) => e.stopPropagation()}>
              <Button
                size="xs"
                variant="secondary"
                onClick={() => onOpenTV(r)}
                title="Inline Chartink Chart (T / Enter)"
              >
                <LineChart className="h-3 w-3" />
              </Button>
              <a
                href={getChartinkUrl(r.stock)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-6 w-6 items-center justify-center rounded-md border border-border bg-secondary text-secondary-foreground hover:bg-accent transition-colors"
                title="Open Chartink in new tab"
              >
                <ExternalLink className="h-3 w-3" />
              </a>
              <Button
                size="xs"
                variant="secondary"
                onClick={() => onOpenSizer(r.stock, price, r.scan_name || '')}
                title="Position Sizer & Risk Calculator (S)"
              >
                <Crosshair className="h-3 w-3" />
              </Button>
              <Button
                size="xs"
                variant="fyers"
                className={execBlocked ? 'opacity-45 grayscale cursor-not-allowed' : ''}
                onClick={() => onOpenBroker(r.stock, price, r.scan_name || '', 'fyers')}
                title="1-Click Order in Fyers (F)"
              >
                Fyers
              </Button>
              <Button
                size="xs"
                variant="dhan"
                className={execBlocked ? 'opacity-45 grayscale cursor-not-allowed' : ''}
                onClick={() => onOpenBroker(r.stock, price, r.scan_name || '', 'dhan')}
                title="1-Click Order in Dhan (D)"
              >
                Dhan
              </Button>
              <Button
                size="xs"
                variant="secondary"
                onClick={() => onCopyBasket(r)}
                title="Copy Fyers v3 Basket JSON (B)"
              >
                <ShoppingCart className="h-3 w-3" />
              </Button>
            </div>
          );
        },
      },
    ],
    [
      isHistory,
      relVolMode,
      starredStocks,
      checkedStocks,
      execBlocked,
      onToggleStar,
      onToggleCheck,
      onToggleCheckAll,
      data,
      onOpenTV,
      onOpenSizer,
      onOpenBroker,
      onCopyBasket,
    ]
  );

  const table = useReactTable({
    data,
    columns,
    state: { sorting },
    onSortingChange: setSorting,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    initialState: {
      pagination: { pageSize: 15 },
    },
  });

  const pageIndex = table.getState().pagination.pageIndex;
  const pageSize = table.getState().pagination.pageSize;
  const pageCount = Math.max(1, table.getPageCount());
  const cellPad = dense ? 'px-3 py-1.5' : 'px-3.5 py-2.5';
  const pagedRows = table.getRowModel().rows;

  const emptyState = (
    <div className="py-14 text-center px-4">
      <div className="mx-auto flex max-w-xs flex-col items-center gap-2">
        <div className="flex h-10 w-10 items-center justify-center rounded-full bg-muted text-muted-foreground">
          <SearchX className="h-5 w-5" />
        </div>
        <div className="text-xs font-semibold text-foreground">
          {hasActiveFilters ? 'No matching signals' : 'Waiting for scanner signals'}
        </div>
        <p className="text-[11px] text-muted-foreground">
          {hasActiveFilters
            ? 'Try clearing your active search or quick filters.'
            : 'Live Chartink webhook alerts will appear here automatically.'}
        </p>
        {hasActiveFilters && onResetFilters && (
          <Button size="sm" variant="secondary" className="mt-1" onClick={onResetFilters}>
            <FilterX className="h-3.5 w-3.5" /> Reset Filters
          </Button>
        )}
      </div>
    </div>
  );

  return (
    <div className="w-full">
      {/* MOBILE CARD LIST (< md) */}
      <div className="md:hidden divide-y divide-border/70">
        {pagedRows.length === 0
          ? emptyState
          : pagedRows.map((row) => {
              const r = row.original;
              const price = Number(r.trigger_price || 0);
              const sector = resolveSector(r.stock, r.sector);
              const normRv = getNormalizedRelVol(r.rel_vol, relVolMode);
              const pct = r.pct_change != null ? Number(r.pct_change) : null;
              const isStarred = starredStocks.has(r.stock);
              const isFlashed = flashedStocks?.has(r.stock);
              const scansN = Array.isArray(r.scans) ? r.scans.length : 1;

              return (
                <div
                  key={row.id}
                  onClick={() => onSelectStock?.(r.stock)}
                  className={`p-3.5 space-y-2.5 transition-colors ${
                    isFlashed ? 'row-flash' : ''
                  } ${selectedStock === r.stock ? 'bg-primary/[0.06]' : ''}`}
                >
                  {/* Top Row: Star + Symbol + Price & %Chg */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onToggleStar(r.stock);
                        }}
                        className="p-1 -ml-1 text-muted-foreground hover:text-amber-400"
                      >
                        <Star
                          className={`h-4 w-4 ${
                            isStarred ? 'fill-amber-400 text-amber-400' : ''
                          }`}
                        />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onOpenTV(r);
                        }}
                        className="text-sm font-bold text-foreground truncate"
                      >
                        {r.stock}
                      </button>
                      {normRv >= 2 && scansN >= 2 && (
                        <Badge variant="success-light" size="xs" radius="full">
                          ★ A+
                        </Badge>
                      )}
                    </div>

                    <div className="text-right shrink-0">
                      <div className="font-mono text-sm font-bold tabular-nums text-foreground">
                        ₹{price.toFixed(2)}
                      </div>
                      {pct != null && (
                        <div
                          className={`font-mono text-[11px] font-semibold tabular-nums ${
                            pct > 0 ? 'text-gain' : pct < 0 ? 'text-loss' : 'text-muted-foreground'
                          }`}
                        >
                          {pct > 0 ? `▲ +${pct.toFixed(2)}%` : pct < 0 ? `▼ ${pct.toFixed(2)}%` : '0.00%'}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Meta Badges */}
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                    <span className="font-mono text-muted-foreground">
                      {isHistory && r.date_ist ? `${r.date_ist} ` : ''}
                      {r.time_ist || '—'}
                    </span>
                    <Badge variant="secondary" size="xs">
                      {sector}
                    </Badge>
                    {r.rel_vol != null && (
                      <Badge
                        variant={normRv >= 2 ? 'success-light' : normRv >= 1.5 ? 'info-light' : 'secondary'}
                        size="xs"
                        className="font-mono"
                      >
                        {normRv >= 2 ? '★ ' : normRv >= 1.5 ? '◆ ' : ''}
                        {formatRelVol(r.rel_vol, relVolMode)}
                      </Badge>
                    )}
                    <Badge variant={(r.count || 1) >= 3 ? 'warning-light' : 'secondary'} size="xs" radius="full">
                      {r.count || 1}x
                    </Badge>
                    <span className="truncate text-muted-foreground max-w-[160px]">
                      {r.scan_name || r.alert_name || 'Scanner'}
                    </span>
                  </div>

                  {/* Touch-Friendly Action Row */}
                  <div className="grid grid-cols-5 gap-1.5 pt-0.5" onClick={(e) => e.stopPropagation()}>
                    <Button size="sm" variant="secondary" onClick={() => onOpenTV(r)}>
                      <LineChart className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => onOpenSizer(r.stock, price, r.scan_name || '')}
                    >
                      <Crosshair className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      size="sm"
                      variant="fyers"
                      className={execBlocked ? 'opacity-45 grayscale' : ''}
                      onClick={() => onOpenBroker(r.stock, price, r.scan_name || '', 'fyers')}
                    >
                      Fyers
                    </Button>
                    <Button
                      size="sm"
                      variant="dhan"
                      className={execBlocked ? 'opacity-45 grayscale' : ''}
                      onClick={() => onOpenBroker(r.stock, price, r.scan_name || '', 'dhan')}
                    >
                      Dhan
                    </Button>
                    <Button size="sm" variant="secondary" onClick={() => onCopyBasket(r)}>
                      <ShoppingCart className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              );
            })}
      </div>

      {/* DESKTOP TABLE (md+) */}
      <div className="hidden md:block max-h-[65vh] overflow-auto">
        <table className="w-full border-collapse text-left text-xs">
          <thead className="sticky top-0 z-10 bg-card/95 backdrop-blur-md shadow-[0_1px_0_0_var(--border)]">
            {table.getHeaderGroups().map((hg) => (
              <tr key={hg.id}>
                {hg.headers.map((header) => {
                  const canSort = header.column.getCanSort();
                  const sorted = header.column.getIsSorted();
                  return (
                    <th
                      key={header.id}
                      onClick={canSort ? header.column.getToggleSortingHandler() : undefined}
                      className={`px-3.5 py-2.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground select-none whitespace-nowrap ${
                        canSort ? 'cursor-pointer hover:text-foreground' : ''
                      }`}
                    >
                      <div className="inline-flex items-center gap-1">
                        {flexRender(header.column.columnDef.header, header.getContext())}
                        {canSort &&
                          (sorted === 'asc' ? (
                            <ArrowUp className="h-3 w-3 text-primary" />
                          ) : sorted === 'desc' ? (
                            <ArrowDown className="h-3 w-3 text-primary" />
                          ) : (
                            <ArrowUpDown className="h-3 w-3 opacity-40" />
                          ))}
                      </div>
                    </th>
                  );
                })}
              </tr>
            ))}
          </thead>
          <tbody className="divide-y divide-border/60">
            {pagedRows.length === 0 ? (
              <tr>
                <td colSpan={columns.length}>{emptyState}</td>
              </tr>
            ) : (
              pagedRows.map((row) => {
                const r = row.original;
                const isFlashed = flashedStocks?.has(r.stock);
                const isSelected = selectedStock === r.stock;
                const normRv = getNormalizedRelVol(r.rel_vol, relVolMode);
                const scansN = Array.isArray(r.scans) ? r.scans.length : 1;
                const isHighConv = normRv >= 2.0 && scansN >= 2;
                return (
                  <tr
                    key={row.id}
                    onClick={() => onSelectStock?.(r.stock)}
                    className={`transition-colors cursor-pointer hover:bg-muted/45 ${
                      isFlashed ? 'row-flash' : ''
                    } ${isHighConv ? 'bg-primary/[0.04] border-l-2 border-l-primary' : ''} ${
                      !isHighConv && starredStocks.has(r.stock) ? 'border-l-2 border-l-amber-400/80' : ''
                    } ${
                      isSelected ? 'ring-1 ring-inset ring-primary bg-primary/[0.08]' : ''
                    }`}
                  >
                    {row.getVisibleCells().map((cell) => (
                      <td key={cell.id} className={`${cellPad} align-middle`}>
                        {flexRender(cell.column.columnDef.cell, cell.getContext())}
                      </td>
                    ))}
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* SHARED PAGINATION */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border bg-muted/30 px-4 py-2.5 text-xs text-muted-foreground">
        <div className="flex items-center gap-3">
          <span>
            <strong className="text-foreground">
              {data.length === 0 ? 0 : pageIndex * pageSize + 1}–
              {Math.min((pageIndex + 1) * pageSize, data.length)}
            </strong>{' '}
            of <strong className="text-foreground">{data.length}</strong>
          </span>
          <select
            value={pageSize}
            onChange={(e) => table.setPageSize(Number(e.target.value))}
            className="rounded-md border border-border bg-background px-2 py-1 text-xs text-foreground outline-none focus:border-primary"
          >
            {[15, 30, 50].map((sz) => (
              <option key={sz} value={sz}>
                {sz} / page
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-1">
          <Button
            size="sm"
            variant="secondary"
            disabled={!table.getCanPreviousPage()}
            onClick={() => table.previousPage()}
          >
            <ChevronLeft className="h-3.5 w-3.5" />
          </Button>
          <span className="px-2 font-mono text-[11px] tabular-nums text-foreground">
            {pageIndex + 1} / {pageCount}
          </span>
          <Button
            size="sm"
            variant="secondary"
            disabled={!table.getCanNextPage()}
            onClick={() => table.nextPage()}
          >
            <ChevronRight className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>
      {hoverChart && (
        <HoverChartPopover symbol={hoverChart.symbol} x={hoverChart.x} y={hoverChart.y} />
      )}
    </div>
  );
}
