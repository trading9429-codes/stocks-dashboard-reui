import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  Bell,
  BellOff,
  Building2,
  ClipboardList,
  Copy,
  Crosshair,
  Download,
  ExternalLink,
  Eye,
  FilterX,
  Flame,
  Gauge,
  History,
  Keyboard,
  LayoutGrid,
  LayoutList,
  LineChart,
  Maximize2,
  Mic,
  MicOff,
  Minimize2,
  Moon,
  PanelRight,
  Radio,
  Search,
  Shield,
  ShieldAlert,
  ShieldCheck,
  ShoppingCart,
  SlidersHorizontal,
  Sun,
  Trash2,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';
import { Badge } from '@/components/reui/badge';
import { ReuiDataGrid } from '@/components/reui/ReuiDataGrid';
import { DockedTradePanel } from '@/components/DockedTradePanel';
import { BreadthChart } from '@/components/BreadthChart';
import { ToastStack } from '@/components/ToastStack';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { BreadthModal } from '@/components/modals/BreadthModal';
import { PositionSizerModal } from '@/components/modals/PositionSizerModal';
import { DisciplineModal } from '@/components/modals/DisciplineModal';
import { AlertRulesModal } from '@/components/modals/AlertRulesModal';
import { HotkeysModal } from '@/components/modals/HotkeysModal';
import { ConfirmModal } from '@/components/modals/ConfirmModal';
import { CommandPaletteModal } from '@/components/modals/CommandPaletteModal';
import { AlertLogModal, type AlertLogEntry } from '@/components/modals/AlertLogModal';
import { resolveSector } from '@/data/sectors';
import {
  DEFAULT_DISCIPLINE_RULES,
  evaluateDiscipline,
  exportRowsToCsv,
  generateFyersBasket,
  getChartinkUrl,
  getMarketSessionLabel,
  getNormalizedRelVol,
} from '@/lib/trading';
import type {
  AlertRules,
  BreadthHistoryItem,
  BreadthState,
  DisciplineState,
  QuickFilter,
  RelVolMode,
  StockRow,
  ToastMessage,
} from '@/types/dashboard';

type ColorMode = 'dark' | 'light';
type ShadcnAccent = 'zinc' | 'emerald' | 'blue' | 'violet' | 'orange' | 'cb-safe';
type LayoutMode = 'bento' | 'saas' | 'terminal';
type SaasTab = 'overview' | 'scanner' | 'journal' | 'history';

const SHADCN_ACCENTS: { id: ShadcnAccent; label: string; dot: string }[] = [
  { id: 'zinc', label: 'Zinc', dot: 'bg-zinc-400' },
  { id: 'emerald', label: 'Emerald', dot: 'bg-emerald-500' },
  { id: 'blue', label: 'Blue', dot: 'bg-blue-500' },
  { id: 'violet', label: 'Violet', dot: 'bg-violet-500' },
  { id: 'orange', label: 'Orange', dot: 'bg-orange-500' },
  { id: 'cb-safe', label: 'CB Safe', dot: 'bg-sky-400 ring-2 ring-orange-400/70' },
];

function urlBase64ToUint8Array(base64String: string) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

function applicationServerKeyMatches(sub: PushSubscription, vapidPublicKey: string): boolean {
  try {
    const existing = sub.options?.applicationServerKey;
    if (!existing) return false;
    const expected = urlBase64ToUint8Array(vapidPublicKey);
    const actual = new Uint8Array(existing);
    if (actual.length !== expected.length) return false;
    return actual.every((byte, idx) => byte === expected[idx]);
  } catch {
    return false;
  }
}

export default function App() {
  const [colorMode, setColorMode] = useState<ColorMode>(
    () => (localStorage.getItem('stocks_color_mode') as ColorMode) || 'dark'
  );
  const [accent, setAccent] = useState<ShadcnAccent>(
    () => (localStorage.getItem('stocks_shadcn_accent') as ShadcnAccent) || 'emerald'
  );
  const [layoutMode, setLayoutMode] = useState<LayoutMode>(
    () => (localStorage.getItem('stocks_layout_mode') as LayoutMode) || 'bento'
  );
  const [saasTab, setSaasTab] = useState<SaasTab>('overview');

  const [liveData, setLiveData] = useState<StockRow[]>([]);
  const [historyData, setHistoryData] = useState<StockRow[]>([]);
  const [breadth, setBreadth] = useState<BreadthState>({
    ratio: null,
    status: 'UNKNOWN',
    threshold: 400,
    recorded_at: null,
    time_ist: null,
    source: null,
    lastCheck: null,
    upCount: null,
    downCount: null,
    pollIntervalSec: 45,
  });
  const [alertRules, setAlertRules] = useState<AlertRules>({
    gateByBreadth: true,
    highConvictionOnly: false,
    minRelVol: 2.0,
    mutedScans: [],
  });
  const [discipline, setDiscipline] = useState<DisciplineState>({
    rules: DEFAULT_DISCIPLINE_RULES,
    trades: [],
  });

  const [wsStatus, setWsStatus] = useState<'connected' | 'connecting' | 'disconnected'>('connecting');
  const [istTime, setIstTime] = useState<string>('--:--:--');
  const [tick, setTick] = useState(0);

  const [activeTab, setActiveTab] = useState<'live' | 'history'>('live');
  const [soundOn, setSoundOn] = useState<boolean>(() => localStorage.getItem('stocks_sound') !== 'false');
  const [voiceOn, setVoiceOn] = useState<boolean>(() => localStorage.getItem('stocks_voice') === 'true');
  const [pushOn, setPushOn] = useState<boolean>(
    () => typeof Notification !== 'undefined' && Notification.permission === 'granted' && localStorage.getItem('stocks_desktop_notif') !== 'false'
  );
  const [stretchMode, setStretchMode] = useState<boolean>(
    () => localStorage.getItem('stocks_stretch') !== 'false'
  );
  const [relVolMode, setRelVolMode] = useState<RelVolMode>(
    () => (localStorage.getItem('stocks_relvol_mode') as RelVolMode) || 'ratio'
  );

  const [liveSearch, setLiveSearch] = useState('');
  const [histSearch, setHistSearch] = useState('');
  const [quickFilter, setQuickFilter] = useState<QuickFilter>('all');
  const [sectorFilter, setSectorFilter] = useState<string | null>(null);
  const [scanFilter, setScanFilter] = useState<string | null>(null);
  const [zenMode, setZenMode] = useState<boolean>(false);
  const [denseRows, setDenseRows] = useState<boolean>(
    () => localStorage.getItem('stocks_dense') !== 'false'
  );
  const [selectedStock, setSelectedStock] = useState<string | null>(null);
  const [checkedStocks, setCheckedStocks] = useState<Set<string>>(new Set());
  const [cmdOpen, setCmdOpen] = useState(false);
  const [fontScale, setFontScale] = useState<'sm' | 'md' | 'lg'>(
    () => (localStorage.getItem('stocks_font_scale') as 'sm' | 'md' | 'lg') || 'md'
  );
  const [breadthHistory, setBreadthHistory] = useState<BreadthHistoryItem[]>([]);

  const [starredStocks, setStarredStocks] = useState<Set<string>>(() => {
    try {
      const saved = localStorage.getItem('stocks_starred');
      return saved ? new Set(JSON.parse(saved)) : new Set();
    } catch {
      return new Set();
    }
  });
  const [flashedStocks, setFlashedStocks] = useState<Set<string>>(new Set());

  const [breadthOpen, setBreadthOpen] = useState(false);
  const [disciplineOpen, setDisciplineOpen] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [hotkeysOpen, setHotkeysOpen] = useState(false);
  const [alertLogOpen, setAlertLogOpen] = useState(false);
  const [alertLog, setAlertLog] = useState<AlertLogEntry[]>([]);
  const openChartink = useCallback((row: StockRow) => {
    window.open(getChartinkUrl(row.stock), '_blank', 'noopener,noreferrer');
  }, []);
  const [sizerTarget, setSizerTarget] = useState<{
    open: boolean;
    stock: string;
    price: number;
    scanName: string;
  }>({ open: false, stock: '', price: 0, scanName: '' });
  const [confirmState, setConfirmState] = useState<{
    open: boolean;
    title: string;
    message: string;
    onConfirm: () => void;
  }>({ open: false, title: '', message: '', onConfirm: () => {} });

  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const liveSearchRef = useRef<HTMLInputElement | null>(null);
  const soundRef = useRef(soundOn);
  const voiceRef = useRef(voiceOn);
  const pushRef = useRef(pushOn);
  const breadthRef = useRef(breadth);
  const alertRulesRef = useRef(alertRules);
  const relVolModeRef = useRef(relVolMode);

  soundRef.current = soundOn;
  voiceRef.current = voiceOn;
  pushRef.current = pushOn;
  breadthRef.current = breadth;
  alertRulesRef.current = alertRules;
  relVolModeRef.current = relVolMode;

  useEffect(() => {
    if (colorMode === 'dark') document.documentElement.classList.add('dark');
    else document.documentElement.classList.remove('dark');
    localStorage.setItem('stocks_color_mode', colorMode);
  }, [colorMode]);

  useEffect(() => {
    document.documentElement.setAttribute('data-accent', accent);
    localStorage.setItem('stocks_shadcn_accent', accent);
  }, [accent]);

  useEffect(() => {
    localStorage.setItem('stocks_layout_mode', layoutMode);
  }, [layoutMode]);

  useEffect(() => {
    const px = fontScale === 'sm' ? '14px' : fontScale === 'lg' ? '18px' : '16px';
    document.documentElement.style.fontSize = px;
    localStorage.setItem('stocks_font_scale', fontScale);
  }, [fontScale]);

  useEffect(() => {
    fetch('/api/breadth')
      .then((r) => r.json())
      .then((d) => {
        if (Array.isArray(d.history)) setBreadthHistory(d.history);
      })
      .catch(() => {});
  }, [breadth.ratio]);

  const showToast = useCallback(
    (
      message: string,
      variant: ToastMessage['variant'] = 'info',
      title?: string,
      stockRow?: StockRow
    ) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-4), { id, message, variant, title, stockRow }]);
    },
    []
  );

  useEffect(() => {
    const updateClock = () => {
      setIstTime(
        new Date().toLocaleTimeString('en-IN', {
          timeZone: 'Asia/Kolkata',
          hour12: false,
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        })
      );
      setTick((t) => t + 1);
    };
    updateClock();
    const id = setInterval(updateClock, 1000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const openSizerStock = params.get('openSizer');
    if (openSizerStock) {
      const openSizerPrice = parseFloat(params.get('price') || '0');
      setSizerTarget({
        open: true,
        stock: openSizerStock,
        price: Number.isFinite(openSizerPrice) ? openSizerPrice : 0,
        scanName: '',
      });
      params.delete('openSizer');
      params.delete('price');
      const nextSearch = params.toString();
      window.history.replaceState({}, '', `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ''}${window.location.hash}`);
    }

    if (!('serviceWorker' in navigator)) return;

    const handleSwMessage = (event: MessageEvent) => {
      const msg = event.data;
      if (msg && msg.type === 'OPEN_SIZER' && msg.stock) {
        const price = parseFloat(String(msg.price || '0'));
        setSizerTarget({
          open: true,
          stock: String(msg.stock),
          price: Number.isFinite(price) ? price : 0,
          scanName: '',
        });
      }
    };
    navigator.serviceWorker.addEventListener('message', handleSwMessage);

    navigator.serviceWorker
      .register('/sw.js')
      .then(async (reg) => {
        if (!('pushManager' in reg)) return;
        const userDisabled = localStorage.getItem('stocks_desktop_notif') === 'false';
        const existingSub = await reg.pushManager.getSubscription();
        if (!existingSub) return;

        if (userDisabled || Notification.permission !== 'granted') {
          setPushOn(false);
          return;
        }

        // Verify the stored subscription matches the server's current VAPID public key
        try {
          const keyRes = await fetch('/vapid-public-key');
          if (keyRes.ok) {
            const { publicKey } = await keyRes.json();
            if (publicKey) {
              let activeSub = existingSub;
              if (!applicationServerKeyMatches(existingSub, publicKey)) {
                console.warn('[push] VAPID key rotated — re-subscribing');
                await existingSub.unsubscribe().catch(() => {});
                activeSub = await reg.pushManager.subscribe({
                  userVisibleOnly: true,
                  applicationServerKey: urlBase64ToUint8Array(publicKey),
                });
              }
              const subRes = await fetch('/subscribe', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ subscription: activeSub }),
              });
              if (!subRes.ok) {
                console.warn('[push] failed to sync subscription with server:', subRes.status);
              }
            }
          }
        } catch (err) {
          console.warn('[push] subscription sync check failed:', err);
        }

        setPushOn(true);
      })
      .catch((err) => {
        console.warn('[sw] registration failed:', err);
      });

    return () => {
      navigator.serviceWorker.removeEventListener('message', handleSwMessage);
    };
  }, []);

  const showDesktopNotification = useCallback(
    async (
      title: string,
      options: NotificationOptions & {
        renotify?: boolean;
        data?: { url?: string; stock?: string; price?: number | null };
      },
      fallbackUrl?: string
    ): Promise<boolean> => {
      if (typeof Notification === 'undefined' || Notification.permission !== 'granted') {
        return false;
      }

      if ('serviceWorker' in navigator) {
        try {
          const reg = await navigator.serviceWorker.getRegistration();
          if (reg && reg.active) {
            await reg.showNotification(title, options);
            return true;
          }
        } catch (err) {
          console.warn('[notif] ServiceWorker showNotification failed, falling back:', err);
        }
      }

      try {
        const { renotify: _renotify, actions: _actions, ...windowOpts } = options as NotificationOptions & {
          renotify?: boolean;
          actions?: unknown;
        };
        const n = new Notification(title, windowOpts);
        n.onclick = () => {
          window.focus();
          const url = fallbackUrl || options.data?.url;
          if (url && url.startsWith('http')) {
            window.open(url, '_blank', 'noopener,noreferrer');
          }
        };
        return true;
      } catch (err) {
        console.warn('[notif] window Notification failed:', err);
        return false;
      }
    },
    []
  );

  const playAlertSound = useCallback(() => {
    if (!soundRef.current) return;
    try {
      if (audioRef.current) {
        audioRef.current.currentTime = 0;
        audioRef.current.play().catch(() => {});
      }
    } catch {
      // ignore
    }
  }, []);

  const speakAlert = useCallback((stock: string) => {
    if (!voiceRef.current || !('speechSynthesis' in window)) return;
    try {
      const utter = new SpeechSynthesisUtterance(`${stock} alert`);
      utter.rate = 1.05;
      window.speechSynthesis.speak(utter);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    let ws: WebSocket | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let closedByCleanup = false;

    const connect = () => {
      setWsStatus('connecting');
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      ws = new WebSocket(`${proto}//${window.location.host}/ws`);

      ws.onopen = () => setWsStatus('connected');

      ws.onmessage = (ev) => {
        try {
          const msg = JSON.parse(ev.data);
          if (msg.type === 'init') {
            if (Array.isArray(msg.liveStocks)) setLiveData(msg.liveStocks);
            if (Array.isArray(msg.historyStocks)) setHistoryData(msg.historyStocks);
            if (msg.breadth) setBreadth(msg.breadth);
            if (msg.alertRules) setAlertRules(msg.alertRules);
            if (msg.discipline) setDiscipline(msg.discipline);
          } else if (msg.type === 'delta' && Array.isArray(msg.liveDelta)) {
            const deltaRows: StockRow[] = msg.liveDelta;
            setLiveData((prev) => {
              const map = new Map(prev.map((item) => [item.stock, item]));
              deltaRows.forEach((row) => map.set(row.stock, row));
              return Array.from(map.values()).sort(
                (a, b) => (b.ts_ist ?? 0) - (a.ts_ist ?? 0)
              );
            });

            const newSyms = new Set(deltaRows.map((d) => d.stock));
            setFlashedStocks(newSyms);
            setTimeout(() => setFlashedStocks(new Set()), 2300);

            const rules = alertRulesRef.current;
            const curBreadth = breadthRef.current;
            const breadthSuppressed =
              rules.gateByBreadth &&
              ((curBreadth.ratio != null && curBreadth.ratio < (curBreadth.threshold || 400)) ||
                curBreadth.status === 'NO_GO');
            const mutedSet = new Set(
              (rules.mutedScans || []).map((s) => String(s).trim().toLowerCase()).filter(Boolean)
            );

            const alertable = deltaRows.filter((d) => {
              const scan = String(d.scan_name || '').trim().toLowerCase();
              if (scan && mutedSet.has(scan)) return false;
              if (rules.highConvictionOnly) {
                const rv = getNormalizedRelVol(d.rel_vol, relVolModeRef.current);
                const scansN = Array.isArray(d.scans) ? d.scans.length : 1;
                if (rv < (rules.minRelVol || 2.0) && scansN < 2) return false;
              }
              return true;
            });

            if (alertable.length > 0) {
              const nowStr = new Date().toLocaleTimeString('en-IN', {
                timeZone: 'Asia/Kolkata',
                hour12: true,
                hour: '2-digit',
                minute: '2-digit',
              });
              const newEntries: AlertLogEntry[] = alertable.map((row) => ({
                id: `${Date.now()}-${row.stock}-${Math.random().toString(36).slice(2, 6)}`,
                time: row.time_ist || nowStr,
                row,
                suppressed: breadthSuppressed,
              }));
              setAlertLog((prev) => [...newEntries, ...prev].slice(0, 30));
            }

            if (alertable.length > 0 && !breadthSuppressed) {
              playAlertSound();
              speakAlert(
                alertable.length === 1
                  ? alertable[0].stock
                  : `${alertable[0].stock} and ${alertable.length - 1} more`
              );
              if (
                pushRef.current &&
                typeof Notification !== 'undefined' &&
                Notification.permission === 'granted'
              ) {
                const individual = alertable.length > 5 ? alertable.slice(0, 4) : alertable;
                individual.forEach((item) => {
                  const chartUrl = getChartinkUrl(item.stock);
                  void showDesktopNotification(
                    `${item.stock} @ ₹${Number(item.trigger_price || 0).toFixed(1)}`,
                    {
                      body: `${item.scan_name || 'Scanner Alert'}${item.rel_vol ? ` · RV ${Number(item.rel_vol).toFixed(1)}x` : ''}`,
                      icon: '/res/icon.svg',
                      badge: '/res/icon.svg',
                      tag: `stock-${item.stock}-${item.count || 1}`,
                      renotify: false,
                      data: {
                        url: chartUrl,
                        stock: item.stock,
                        price: item.trigger_price,
                      },
                    },
                    chartUrl
                  );
                });
                if (alertable.length > 5) {
                  const rest = alertable.slice(4);
                  void showDesktopNotification(
                    `+${rest.length} more scanner alerts`,
                    {
                      body: rest.map((r) => r.stock).join(', '),
                      icon: '/res/icon.svg',
                      tag: `stock-batch-${Date.now()}`,
                      renotify: false,
                      data: { url: '/' },
                    }
                  );
                }
              }
              showToast(
                `${alertable
                  .map((a) => `${a.stock} @ ₹${Number(a.trigger_price || 0).toFixed(1)}`)
                  .join(', ')}`,
                'new',
                `Scanner Alert${alertable[0].scan_name ? ` · ${alertable[0].scan_name}` : ''}`,
                alertable[0]
              );
            }
          } else if (msg.type === 'breadth' && msg.breadth) {
            setBreadth(msg.breadth);
          } else if (msg.type === 'alertRules' && msg.alertRules) {
            setAlertRules(msg.alertRules);
          } else if (msg.type === 'discipline' && msg.discipline) {
            setDiscipline(msg.discipline);
          }
        } catch {
          // ignore
        }
      };

      ws.onclose = () => {
        setWsStatus('disconnected');
        if (!closedByCleanup) reconnectTimer = setTimeout(connect, 3000);
      };

      ws.onerror = () => ws?.close();
    };

    connect();
    return () => {
      closedByCleanup = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      ws?.close();
    };
  }, [playAlertSound, speakAlert, showToast, showDesktopNotification]);

  const marketSession = useMemo(() => getMarketSessionLabel(), [tick]);
  const disciplineEval = useMemo(() => evaluateDiscipline(discipline), [discipline, tick]);

  const toggleStar = useCallback((stock: string) => {
    setStarredStocks((prev) => {
      const next = new Set(prev);
      if (next.has(stock)) next.delete(stock);
      else next.add(stock);
      localStorage.setItem('stocks_starred', JSON.stringify(Array.from(next)));
      return next;
    });
  }, []);

  const toggleSound = () => {
    const next = !soundOn;
    setSoundOn(next);
    localStorage.setItem('stocks_sound', String(next));
    if (next && audioRef.current) {
      audioRef.current.currentTime = 0;
      audioRef.current.play().catch(() => {});
    }
  };

  const toggleVoice = () => {
    const next = !voiceOn;
    setVoiceOn(next);
    localStorage.setItem('stocks_voice', String(next));
    showToast(`Voice announcer ${next ? 'enabled' : 'disabled'}`, 'info');
  };

  const togglePush = async () => {
    if (!('Notification' in window)) {
      showToast('Desktop notifications are not supported in this browser', 'warn');
      return;
    }

    if (pushOn) {
      setPushOn(false);
      localStorage.setItem('stocks_desktop_notif', 'false');
      if ('serviceWorker' in navigator) {
        try {
          const reg = await navigator.serviceWorker.ready;
          const existing = await reg.pushManager.getSubscription();
          if (existing) {
            await fetch('/unsubscribe', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ endpoint: existing.endpoint }),
            });
            await existing.unsubscribe();
          }
        } catch {
          // ignore
        }
      }
      showToast('Alerts disabled', 'info');
      return;
    }

    if (Notification.permission === 'denied') {
      showToast(
        'Blocked by browser. Click the Lock/Tune icon in the address bar → Site Settings → set Notifications to Allow, then reload.',
        'warn',
        'Notifications Blocked'
      );
      return;
    }

    const perm = await Notification.requestPermission();
    if (perm !== 'granted') {
      showToast(
        'Notification permission was not granted. Allow it from the address bar Lock icon.',
        'warn',
        'Permission Needed'
      );
      return;
    }

    setPushOn(true);
    localStorage.setItem('stocks_desktop_notif', 'true');

    if ('serviceWorker' in navigator) {
      try {
        const reg = await navigator.serviceWorker.ready;
        const keyRes = await fetch('/vapid-public-key');
        if (!keyRes.ok) {
          throw new Error(`Failed to fetch VAPID key (HTTP ${keyRes.status})`);
        }
        const { publicKey } = await keyRes.json();
        if (!publicKey) {
          showToast(
            'Desktop tab alerts are ON, but server Web Push is not configured (missing VAPID key).',
            'warn',
            'Desktop Alerts ON'
          );
          return;
        }

        let sub = await reg.pushManager.getSubscription();
        if (sub && !applicationServerKeyMatches(sub, publicKey)) {
          await sub.unsubscribe().catch(() => {});
          sub = null;
        }
        if (!sub) {
          sub = await reg.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: urlBase64ToUint8Array(publicKey),
          });
        }

        const subRes = await fetch('/subscribe', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ subscription: sub }),
        });
        if (!subRes.ok) {
          const errBody = await subRes.json().catch(() => ({}));
          throw new Error(errBody.error || `Server rejected subscription (HTTP ${subRes.status})`);
        }

        showToast('Desktop & Background Web Push alerts enabled!', 'new', 'Alerts Active');
        return;
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unknown push error';
        console.warn('[push] enable failed:', err);
        if (msg.toLowerCase().includes('push service')) {
          showToast(
            'Desktop tab alerts are ON. For background push in Brave, enable "Use Google services for push messaging" in brave://settings/privacy.',
            'info',
            'Desktop Alerts ON'
          );
          return;
        }
        showToast(
          `Desktop tab alerts are ON, but background Web Push failed: ${msg}`,
          'warn',
          'Web Push Warning'
        );
        return;
      }
    }
    showToast('Desktop notifications enabled!', 'new', 'Alerts Active');
  };

  const handleTestDesktopNotification = async () => {
    if (!('Notification' in window)) {
      showToast('Desktop notifications are not supported in this browser.', 'warn', 'Not Supported');
      return;
    }

    if (Notification.permission === 'denied') {
      showToast(
        'Blocked by browser. Click the Lock/Tune icon → Site Settings → set Notifications to Allow.',
        'warn',
        'Notifications Blocked'
      );
      return;
    }

    let perm: NotificationPermission = Notification.permission;
    if (perm === 'default') {
      perm = await Notification.requestPermission();
    }
    if (perm !== 'granted') {
      showToast('Notification permission was not granted.', 'warn', 'Permission Needed');
      return;
    }

    const sample = liveData[0] || {
      stock: 'RELIANCE',
      trigger_price: 1285.5,
      count: 1,
      scan_name: 'Test Notification',
    };
    const shown = await showDesktopNotification(
      `🔔 Test: ${sample.stock} @ ₹${Number(sample.trigger_price || 0).toFixed(1)}`,
      {
        body: 'Desktop notifications are working! (Check OS Do Not Disturb if you do not see a popup.)',
        icon: '/res/icon.svg',
        badge: '/res/icon.svg',
        tag: `test-desktop-${Date.now()}`,
        renotify: true,
        data: { url: getChartinkUrl(sample.stock), stock: sample.stock, price: sample.trigger_price },
      },
      getChartinkUrl(sample.stock)
    );

    if (!shown) {
      showToast('Could not display desktop notification. Check browser console for details.', 'error', 'Desktop Test');
      return;
    }

    // Also test server-side Web Push if subscribed
    if ('serviceWorker' in navigator) {
      try {
        const reg = await navigator.serviceWorker.getRegistration();
        const sub = reg?.pushManager ? await reg.pushManager.getSubscription() : null;
        if (sub) {
          const res = await fetch('/api/test-push', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ endpoint: sub.endpoint }),
          });
          const json = await res.json().catch(() => ({}));
          if (res.ok && json.ok) {
            showToast('Desktop & Web Push test notifications sent!', 'new', 'Desktop Test');
            return;
          }
          showToast(
            `Desktop popup sent, but Web Push failed: ${json.error || `HTTP ${res.status}`}`,
            'warn',
            'Web Push Warning'
          );
          return;
        }
      } catch (err) {
        console.warn('[push] test-push failed:', err);
      }
    }

    showToast('Desktop notification triggered! (Enable bell icon for background Web Push.)', 'new', 'Desktop Test');
  };

  const toggleStretch = () => {
    const next = !stretchMode;
    setStretchMode(next);
    localStorage.setItem('stocks_stretch', String(next));
  };

  const cycleRelVolMode = () => {
    const next: RelVolMode =
      relVolMode === 'ratio' ? 'pct100' : relVolMode === 'pct100' ? 'raw' : 'ratio';
    setRelVolMode(next);
    localStorage.setItem('stocks_relvol_mode', next);
  };

  const handleOpenSizer = useCallback((stock: string, price: number, scanName = '') => {
    setSizerTarget({ open: true, stock, price, scanName });
  }, []);

  const handleOpenBroker = useCallback(
    (stock: string, price: number, scanName: string, broker: 'fyers' | 'dhan') => {
      if (disciplineEval.blocked) {
        showToast(disciplineEval.reason, 'warn', 'Execution Locked');
        setDisciplineOpen(true);
        return;
      }
      if (disciplineEval.rules.signalOnlyMode && !liveData.some((d) => d.stock === stock)) {
        showToast(
          'Signal-Only Mode: Only trade stocks present in Live Scanner signals.',
          'warn',
          'Signal Required'
        );
        return;
      }
      handleOpenSizer(stock, price, scanName);
      showToast(
        `Complete 3-step Plan Gate & SL check before opening ${broker.toUpperCase()}`,
        'info',
        'Pre-Trade Gate'
      );
    },
    [disciplineEval, liveData, handleOpenSizer, showToast]
  );

  const handleCopyBasket = useCallback(
    (row: StockRow) => {
      const entry = Number(row.trigger_price) || 100;
      const sl = entry * 0.99;
      const rps = Math.abs(entry - sl);
      const qty = rps > 0 ? Math.floor(disciplineEval.effectiveRisk / rps) : 1;
      const basket = generateFyersBasket(row.stock, entry, sl, qty, 'BUY');
      navigator.clipboard?.writeText(JSON.stringify(basket, null, 2)).then(() => {
        showToast(
          `Fyers Basket JSON for ${row.stock} copied (${qty} qty @ ₹${entry.toFixed(2)})`,
          'new',
          'Fyers Basket'
        );
      });
    },
    [disciplineEval.effectiveRisk, showToast]
  );

  const kpiStats = useMemo(() => {
    let highVol = 0;
    let confluence = 0;
    const sectorStats: Record<string, { count: number; pctSum: number; pctN: number }> = {};

    liveData.forEach((r) => {
      if (getNormalizedRelVol(r.rel_vol, relVolMode) >= 1.5) highVol++;
      if ((Array.isArray(r.scans) ? r.scans.length : 1) >= 2) confluence++;
      const sec = resolveSector(r.stock, r.sector);
      if (!sectorStats[sec]) sectorStats[sec] = { count: 0, pctSum: 0, pctN: 0 };
      sectorStats[sec].count++;
      if (r.pct_change != null && Number.isFinite(Number(r.pct_change))) {
        sectorStats[sec].pctSum += Number(r.pct_change);
        sectorStats[sec].pctN++;
      }
    });

    const sectorsSorted = Object.entries(sectorStats).sort((a, b) => b[1].count - a[1].count);
    const topSector = sectorsSorted[0] || null;
    return { highVol, confluence, sectorsSorted, topSector };
  }, [liveData, relVolMode]);

  const topMovers = useMemo(() => {
    return [...liveData]
      .sort((a, b) => (b.count || 1) - (a.count || 1) || (b.ts_ist ?? 0) - (a.ts_ist ?? 0))
      .slice(0, 3);
  }, [liveData]);

  const availableScans = useMemo(() => {
    const set = new Set<string>();
    liveData.forEach((r) => {
      const s = r.scan_name || r.alert_name;
      if (s && s.trim()) set.add(s.trim());
    });
    return Array.from(set);
  }, [liveData]);

  const fiveDayAnalytics = useMemo(() => {
    const scanCounts: Record<string, number> = {};
    const sectorCounts: Record<string, number> = {};
    const stockDays: Record<string, Set<string>> = {};

    historyData.forEach((r) => {
      const scan = (r.scan_name || r.alert_name || 'Scanner').trim();
      scanCounts[scan] = (scanCounts[scan] || 0) + 1;

      const sec = resolveSector(r.stock, r.sector);
      sectorCounts[sec] = (sectorCounts[sec] || 0) + 1;

      if (!stockDays[r.stock]) stockDays[r.stock] = new Set();
      if (r.date_ist) stockDays[r.stock].add(r.date_ist);
    });

    return {
      topScans: Object.entries(scanCounts).sort((a, b) => b[1] - a[1]).slice(0, 5),
      topSectors: Object.entries(sectorCounts).sort((a, b) => b[1] - a[1]).slice(0, 5),
      repeatRunners: Object.entries(stockDays)
        .map(([stock, days]) => ({ stock, days: days.size }))
        .sort((a, b) => b.days - a.days)
        .slice(0, 6),
    };
  }, [historyData]);

  const filterRows = useCallback(
    (rows: StockRow[], search: string, isLive: boolean) => {
      const q = search.trim().toLowerCase();
      return rows.filter((r) => {
        const sec = resolveSector(r.stock, r.sector);
        if (isLive && sectorFilter && sec !== sectorFilter) return false;
        if (isLive && scanFilter && String(r.scan_name || r.alert_name || '') !== scanFilter)
          return false;
        if (isLive && quickFilter !== 'all') {
          const rv = getNormalizedRelVol(r.rel_vol, relVolMode);
          const pct = Number(r.pct_change ?? 0);
          const scansN = Array.isArray(r.scans) ? r.scans.length : 1;
          if (quickFilter === 'aplus' && (rv < 2.0 || scansN < 2)) return false;
          if (quickFilter === 'rv2' && rv < 2.0) return false;
          if (quickFilter === 'rv1.5' && rv < 1.5) return false;
          if (quickFilter === 'gainers' && pct < 2) return false;
          if (quickFilter === 'confluence' && scansN < 2) return false;
          if (quickFilter === 'starred' && !starredStocks.has(r.stock)) return false;
          if (quickFilter === 'open' && !String(r.time_ist || '').includes('09:')) return false;
          if (quickFilter === 'power' && !String(r.time_ist || '').match(/02:|03:/)) return false;
        }
        if (!q) return true;
        return (
          r.stock.toLowerCase().includes(q) ||
          sec.toLowerCase().includes(q) ||
          String(r.scan_name || '').toLowerCase().includes(q)
        );
      });
    },
    [sectorFilter, scanFilter, quickFilter, relVolMode, starredStocks]
  );

  const filteredLive = useMemo(
    () => filterRows(liveData, liveSearch, true),
    [filterRows, liveData, liveSearch]
  );
  const filteredHist = useMemo(
    () => filterRows(historyData, histSearch, false),
    [filterRows, historyData, histSearch]
  );

  const hasLiveFilters = Boolean(liveSearch.trim() || sectorFilter || scanFilter || quickFilter !== 'all');
  const resetLiveFilters = useCallback(() => {
    setLiveSearch('');
    setSectorFilter(null);
    setScanFilter(null);
    setQuickFilter('all');
  }, []);

  const activeRow = useMemo(() => {
    const list = activeTab === 'live' ? filteredLive : filteredHist;
    if (!list.length) return null;
    if (selectedStock) {
      return list.find((r) => r.stock === selectedStock) || list[0];
    }
    return list[0];
  }, [activeTab, filteredLive, filteredHist, selectedStock]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCmdOpen((o) => !o);
        return;
      }

      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') {
        if (e.key === 'Escape') {
          setLiveSearch('');
          (e.target as HTMLElement).blur();
        }
        return;
      }

      const activeList = activeTab === 'live' ? filteredLive : filteredHist;
      const currentIdx = selectedStock
        ? activeList.findIndex((r) => r.stock === selectedStock)
        : -1;
      const targetRow = currentIdx >= 0 ? activeList[currentIdx] : activeList[0];

      if (e.key === '/') {
        e.preventDefault();
        liveSearchRef.current?.focus();
      } else if (e.key === 'ArrowDown' || e.key.toLowerCase() === 'j') {
        if (activeList.length > 0) {
          e.preventDefault();
          const nextIdx = Math.min(activeList.length - 1, currentIdx + 1);
          setSelectedStock(activeList[nextIdx].stock);
        }
      } else if (e.key === 'ArrowUp' || e.key.toLowerCase() === 'k') {
        if (activeList.length > 0) {
          e.preventDefault();
          const prevIdx = Math.max(0, currentIdx <= 0 ? 0 : currentIdx - 1);
          setSelectedStock(activeList[prevIdx].stock);
        }
      } else if (e.key === 'Enter' && targetRow) {
        e.preventDefault();
        openChartink(targetRow);
      } else if (e.key === ' ' && targetRow) {
        e.preventDefault();
        toggleStar(targetRow.stock);
      } else if (e.key.toLowerCase() === 's' && targetRow) {
        handleOpenSizer(
          targetRow.stock,
          Number(targetRow.trigger_price || 0),
          targetRow.scan_name || ''
        );
      } else if (e.key.toLowerCase() === 'w') {
        toggleStretch();
      } else if (e.key.toLowerCase() === 'z') {
        setZenMode((z) => !z);
      } else if (e.key.toLowerCase() === 'f' && targetRow) {
        handleOpenBroker(
          targetRow.stock,
          Number(targetRow.trigger_price || 0),
          targetRow.scan_name || '',
          'fyers'
        );
      } else if (e.key.toLowerCase() === 'd' && targetRow) {
        handleOpenBroker(
          targetRow.stock,
          Number(targetRow.trigger_price || 0),
          targetRow.scan_name || '',
          'dhan'
        );
      } else if (e.key.toLowerCase() === 'b' && targetRow) {
        handleCopyBasket(targetRow);
      } else if (e.key.toLowerCase() === 't' && targetRow) {
        openChartink(targetRow);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    activeTab,
    filteredLive,
    filteredHist,
    selectedStock,
    handleOpenBroker,
    handleOpenSizer,
    handleCopyBasket,
    toggleStar,
  ]);

  const copyWatchlist = (format: 'tv' | 'fyers') => {
    const syms = filteredLive.map((r) =>
      format === 'fyers' ? `NSE:${r.stock}-EQ` : `NSE:${r.stock}`
    );
    if (!syms.length) {
      showToast('No stocks to copy', 'warn');
      return;
    }
    navigator.clipboard?.writeText(syms.join(',')).then(() => {
      showToast(
        `Copied ${syms.length} symbols for ${format === 'fyers' ? 'Fyers' : 'TradingView'}`,
        'new'
      );
    });
  };

  return (
    <div className="min-h-screen bg-background text-foreground">
      <audio ref={audioRef} src="/res/new-notification-09-352705.mp3" preload="auto" />

      {/* TOP-NAV BENTO HEADER (NO LEFT SIDEBAR) */}
      <header className="sticky top-0 z-30 border-b border-border bg-background/95 backdrop-blur">
        <div
          className={`mx-auto flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 ${
            stretchMode ? 'max-w-full' : 'max-w-[1440px]'
          }`}
        >
          {/* Left: Brand + Tabs + Status */}
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2">
              <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary text-primary-foreground">
                <Activity className="h-4 w-4" />
              </div>
              <span className="text-sm font-bold tracking-tight">Bento Terminal</span>
            </div>

            <div className="inline-flex items-center rounded-lg border border-border bg-muted/50 p-0.5">
              {(
                [
                  ['bento', 'Bento', LayoutGrid],
                  ['saas', 'SaaS', LayoutList],
                  ['terminal', 'Terminal', PanelRight],
                ] as [LayoutMode, string, React.ComponentType<{ className?: string }>][]
              ).map(([mode, label, Icon]) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setLayoutMode(mode)}
                  className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                    layoutMode === mode
                      ? 'bg-background text-foreground shadow-sm'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                  title={`Switch to ${label} layout`}
                >
                  <Icon className="h-3 w-3" />
                  <span className="hidden sm:inline">{label}</span>
                </button>
              ))}
            </div>

            {layoutMode !== 'saas' && (
              <div className="inline-flex items-center rounded-lg border border-border bg-muted/50 p-0.5">
                <button
                  type="button"
                  onClick={() => setActiveTab('live')}
                  className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                    activeTab === 'live'
                      ? 'bg-background text-foreground shadow-sm'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  Live ({liveData.length})
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('history')}
                  className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                    activeTab === 'history'
                      ? 'bg-background text-foreground shadow-sm'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  History ({historyData.length})
                </button>
              </div>
            )}

            <div className="hidden sm:flex items-center gap-2 text-[11px] text-muted-foreground">
              <span className="inline-flex items-center gap-1">
                <span
                  className={`h-2 w-2 rounded-full ${
                    wsStatus === 'connected'
                      ? 'bg-emerald-500'
                      : wsStatus === 'connecting'
                      ? 'bg-amber-400 animate-pulse'
                      : 'bg-rose-500'
                  }`}
                />
                {wsStatus === 'connected' ? 'WS Live' : wsStatus}
              </span>
              <span>·</span>
              <span>{marketSession.label}</span>
              <span>·</span>
              <span className="font-mono font-semibold text-foreground">{istTime} IST</span>
            </div>
          </div>

          {/* Right: Theme Dots + Controls */}
          <div className="flex flex-wrap items-center gap-1.5">
            {/* Inline shadcn Accent Dots */}
            <div className="hidden xl:inline-flex items-center gap-1 rounded-md border border-border bg-muted/40 px-2 py-1">
              {SHADCN_ACCENTS.map((a) => (
                <button
                  key={a.id}
                  type="button"
                  onClick={() => setAccent(a.id)}
                  title={`Theme: ${a.label}`}
                  className={`h-3.5 w-3.5 rounded-full transition-transform cursor-pointer ${a.dot} ${
                    accent === a.id ? 'scale-125 ring-2 ring-foreground/60' : 'opacity-70 hover:opacity-100'
                  }`}
                />
              ))}
            </div>

            <Button size="xs" variant="outline" onClick={() => setCmdOpen(true)} title="Command Palette (Ctrl+K)">
              <Search className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">⌘K</span>
            </Button>

            <Button
              size="xs"
              variant="outline"
              onClick={() => setColorMode((m) => (m === 'dark' ? 'light' : 'dark'))}
              title="Toggle Light / Dark Mode"
            >
              {colorMode === 'dark' ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
            </Button>

            <Button
              size="xs"
              variant={accent === 'cb-safe' ? 'default' : 'outline'}
              onClick={() => setAccent(accent === 'cb-safe' ? 'emerald' : 'cb-safe')}
              title="Colorblind-Safe Palette"
            >
              <Eye className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">CB</span>
            </Button>

            <Button
              size="xs"
              variant={zenMode ? 'default' : 'outline'}
              className="hidden md:inline-flex"
              onClick={() => setZenMode((z) => !z)}
              title="Focus Mode (Z)"
            >
              <span>{zenMode ? 'Exit Focus' : 'Focus'}</span>
            </Button>

            <Button
              size="xs"
              variant="outline"
              onClick={() => setFontScale((s) => (s === 'sm' ? 'md' : s === 'md' ? 'lg' : 'sm'))}
              title="Font Scale (S/M/L)"
            >
              <span className="font-mono text-[10.5px] font-bold">{fontScale.toUpperCase()}</span>
            </Button>

            <div className="inline-flex items-center gap-0.5 rounded-md border border-border bg-muted/40 p-0.5">
              <Button size="xs" variant={soundOn ? 'dhan' : 'ghost'} onClick={toggleSound} title="Sound">
                {soundOn ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
              </Button>
              <Button size="xs" variant={pushOn ? 'dhan' : 'ghost'} onClick={togglePush} title="Push">
                {pushOn ? <Bell className="h-3.5 w-3.5" /> : <BellOff className="h-3.5 w-3.5" />}
              </Button>
              <Button size="xs" variant={voiceOn ? 'dhan' : 'ghost'} onClick={toggleVoice} title="Voice">
                {voiceOn ? <Mic className="h-3.5 w-3.5" /> : <MicOff className="h-3.5 w-3.5" />}
              </Button>
              <Button size="xs" variant="ghost" onClick={() => setAlertLogOpen(true)} title="Alert History Log">
                <ClipboardList className="h-3.5 w-3.5" />
                {alertLog.length > 0 && (
                  <span className="ml-0.5 font-mono text-[10px] font-bold text-primary">
                    {alertLog.length}
                  </span>
                )}
              </Button>
              <Button size="xs" variant="ghost" onClick={() => setRulesOpen(true)} title="Alert Rules">
                <SlidersHorizontal className="h-3.5 w-3.5" />
                {alertRules.gateByBreadth && breadth.status === 'NO_GO' && (
                  <span className="ml-0.5 h-1.5 w-1.5 rounded-full bg-warning" title="Alerts gated by 4.5R < 400" />
                )}
              </Button>
              <Button size="xs" variant="ghost" onClick={() => setHotkeysOpen(true)} title="Hotkeys">
                <Keyboard className="h-3.5 w-3.5" />
              </Button>
              <Button size="xs" variant={stretchMode ? 'dhan' : 'ghost'} onClick={toggleStretch} title="Stretch (W)">
                {stretchMode ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
              </Button>
            </div>
          </div>
        </div>
      </header>

      {/* BENTO WORKSPACE */}
      <main
        className={`mx-auto p-3 pb-20 sm:p-4 md:pb-6 space-y-4 ${
          stretchMode ? 'max-w-full' : 'max-w-[1440px]'
        }`}
      >
        {wsStatus === 'disconnected' && (
          <div className="flex items-center justify-between rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
            <span className="flex items-center gap-2 font-medium">
              <Radio className="h-3.5 w-3.5 animate-pulse" />
              WebSocket disconnected — attempting automatic reconnect…
            </span>
          </div>
        )}

        {layoutMode === 'saas' ? (
          /* OPTION 1: SHADCN DASHBOARD-01 SAAS (FOCUSED TABS) */
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-2.5">
              <div className="inline-flex items-center rounded-lg border border-border bg-muted/50 p-0.5">
                {(
                  [
                    ['overview', 'Overview'],
                    ['scanner', `Live Scanner (${liveData.length})`],
                    ['journal', `Trade Journal (${disciplineEval.tradesCount}/${disciplineEval.maxTrades})`],
                    ['history', `5-Day History (${historyData.length})`],
                  ] as [SaasTab, string][]
                ).map(([tab, label]) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setSaasTab(tab)}
                    className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                      saasTab === tab
                        ? 'bg-background text-foreground shadow-sm'
                        : 'text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <Button size="xs" variant="outline" onClick={() => setBreadthOpen(true)}>
                <Gauge className="h-3.5 w-3.5" /> 4.5R: {breadth.ratio?.toFixed(1) ?? '—'} ({breadth.status})
              </Button>
            </div>

            {saasTab === 'overview' && (
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                  <Card className="p-4 space-y-1">
                    <div className="text-xs text-muted-foreground">Active Signals</div>
                    <div className="font-mono text-2xl font-bold">{liveData.length}</div>
                    <div className="text-[11px] text-muted-foreground">Today&apos;s Chartink triggers</div>
                  </Card>
                  <Card className="p-4 space-y-1">
                    <div className="text-xs text-muted-foreground">High Rel Vol (≥1.5x)</div>
                    <div className="font-mono text-2xl font-bold">{kpiStats.highVol}</div>
                    <div className="text-[11px] text-muted-foreground">Institutional participation</div>
                  </Card>
                  <Card className="p-4 space-y-1">
                    <div className="text-xs text-muted-foreground">Multi-Scan Confluence</div>
                    <div className="font-mono text-2xl font-bold">{kpiStats.confluence}</div>
                    <div className="text-[11px] text-muted-foreground">2+ scanners aligned</div>
                  </Card>
                  <Card className="p-4 space-y-1">
                    <div className="text-xs text-muted-foreground">Day P&amp;L</div>
                    <div className={`font-mono text-2xl font-bold ${disciplineEval.realizedPnl >= 0 ? 'text-gain' : 'text-loss'}`}>
                      {disciplineEval.realizedPnl >= 0 ? '+' : '-'}₹{Math.abs(Math.round(disciplineEval.realizedPnl)).toLocaleString('en-IN')}
                    </div>
                    <div className="text-[11px] text-muted-foreground">{disciplineEval.pill}</div>
                  </Card>
                </div>

                {/* 4.5R INTRADAY BREADTH GRAPH */}
                <Card
                  onClick={() => setBreadthOpen(true)}
                  className="p-4 space-y-2 cursor-pointer hover:border-primary/50"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Gauge className="h-4 w-4 text-primary" />
                      <span className="text-sm font-bold text-foreground">
                        4.5R Intraday Breadth Graph
                      </span>
                      <Badge
                        variant={breadth.status === 'GO' ? 'success-light' : 'destructive-light'}
                        size="xs"
                      >
                        {breadth.ratio?.toFixed(1) ?? '—'} ({breadth.status === 'GO' ? '✓ GO' : '✕ NO-GO'})
                      </Badge>
                    </div>
                    <span className="text-[11px] text-muted-foreground">
                      Dashed line at 400 · Highlighted above 400
                    </span>
                  </div>
                  <div onClick={(e) => e.stopPropagation()}>
                    <BreadthChart history={breadthHistory} height={150} />
                  </div>
                </Card>

                <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                  <Card className="p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-bold">Top Movers</span>
                      <Button size="xs" variant="ghost" onClick={() => setSaasTab('scanner')}>
                        View all →
                      </Button>
                    </div>
                    <div className="space-y-2">
                      {topMovers.map((m, idx) => (
                        <div
                          key={m.stock}
                          onClick={() => openChartink(m)}
                          className="flex items-center justify-between rounded-lg border border-border px-3 py-2 text-xs hover:border-primary/50 cursor-pointer"
                        >
                          <span className="font-bold">#{idx + 1} {m.stock}</span>
                          <span className="font-mono text-muted-foreground">₹{Number(m.trigger_price || 0).toFixed(2)} · {m.count}x</span>
                        </div>
                      ))}
                      {topMovers.length === 0 && (
                        <div className="py-6 text-center text-xs text-muted-foreground">No live signals yet.</div>
                      )}
                    </div>
                  </Card>

                  <Card className="p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-bold">Sector Momentum</span>
                      <span className="text-xs text-muted-foreground">{kpiStats.sectorsSorted.length} sectors</span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {kpiStats.sectorsSorted.map(([sec, st]) => (
                        <Button
                          key={sec}
                          size="xs"
                          variant="secondary"
                          onClick={() => {
                            setSectorFilter(sec);
                            setSaasTab('scanner');
                          }}
                        >
                          {sec} ({st.count})
                        </Button>
                      ))}
                      {kpiStats.sectorsSorted.length === 0 && (
                        <div className="py-6 w-full text-center text-xs text-muted-foreground">Waiting for sector data.</div>
                      )}
                    </div>
                  </Card>
                </div>

                {/* 5-DAY MULTI-DAY ANALYTICS */}
                <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
                  <Card className="p-4 space-y-2.5">
                    <div className="text-xs font-bold text-foreground">5-Day Top Scanners</div>
                    {fiveDayAnalytics.topScans.length === 0 ? (
                      <div className="text-xs text-muted-foreground">No 5-day history yet.</div>
                    ) : (
                      <div className="space-y-1.5">
                        {fiveDayAnalytics.topScans.map(([scan, count]) => (
                          <div key={scan} className="flex items-center justify-between text-xs">
                            <span className="truncate text-muted-foreground">{scan}</span>
                            <Badge variant="secondary" size="xs" className="font-mono">{count}</Badge>
                          </div>
                        ))}
                      </div>
                    )}
                  </Card>

                  <Card className="p-4 space-y-2.5">
                    <div className="text-xs font-bold text-foreground">5-Day Leading Sectors</div>
                    {fiveDayAnalytics.topSectors.length === 0 ? (
                      <div className="text-xs text-muted-foreground">No 5-day history yet.</div>
                    ) : (
                      <div className="space-y-1.5">
                        {fiveDayAnalytics.topSectors.map(([sec, count]) => (
                          <div key={sec} className="flex items-center justify-between text-xs">
                            <span className="text-muted-foreground">{sec}</span>
                            <Badge variant="info-light" size="xs" className="font-mono">{count}</Badge>
                          </div>
                        ))}
                      </div>
                    )}
                  </Card>

                  <Card className="p-4 space-y-2.5">
                    <div className="text-xs font-bold text-foreground">5-Day Repeat Runners</div>
                    {fiveDayAnalytics.repeatRunners.length === 0 ? (
                      <div className="text-xs text-muted-foreground">No repeat runners yet.</div>
                    ) : (
                      <div className="flex flex-wrap gap-1.5">
                        {fiveDayAnalytics.repeatRunners.map((r) => (
                          <Badge key={r.stock} variant="focus-light" size="sm">
                            {r.stock} · {r.days}d
                          </Badge>
                        ))}
                      </div>
                    )}
                  </Card>
                </div>
              </div>
            )}

            {saasTab === 'scanner' && (
              <Card className="overflow-hidden">
                <ReuiDataGrid
                  data={filteredLive}
                  relVolMode={relVolMode}
                  starredStocks={starredStocks}
                  onToggleStar={toggleStar}
                  flashedStocks={flashedStocks}
                  selectedStock={selectedStock}
                  onSelectStock={setSelectedStock}
                  dense={denseRows}
                  execBlocked={disciplineEval.blocked}
                  hasActiveFilters={hasLiveFilters}
                  onResetFilters={resetLiveFilters}
                  onOpenTV={openChartink}
                  onOpenSizer={handleOpenSizer}
                  onOpenBroker={handleOpenBroker}
                  onCopyBasket={handleCopyBasket}
                  onFilterScan={(s) => setScanFilter((prev) => (prev === s ? null : s))}
                />
              </Card>
            )}

            {saasTab === 'journal' && (
              <div className="max-w-xl mx-auto">
                <DockedTradePanel
                  selectedRow={activeRow}
                  breadth={breadth}
                  discipline={discipline}
                  disciplineEval={disciplineEval}
                  onDisciplineUpdate={setDiscipline}
                  onOpenDisciplineModal={() => setDisciplineOpen(true)}
                  onToast={showToast}
                />
              </div>
            )}

            {saasTab === 'history' && (
              <Card className="overflow-hidden">
                <ReuiDataGrid
                  data={filteredHist}
                  isHistory
                  relVolMode={relVolMode}
                  starredStocks={starredStocks}
                  onToggleStar={toggleStar}
                  selectedStock={selectedStock}
                  onSelectStock={setSelectedStock}
                  dense={denseRows}
                  execBlocked={disciplineEval.blocked}
                  onOpenTV={openChartink}
                  onOpenSizer={handleOpenSizer}
                  onOpenBroker={handleOpenBroker}
                  onCopyBasket={handleCopyBasket}
                />
              </Card>
            )}
          </div>
        ) : layoutMode === 'terminal' ? (
          /* OPTION 2: TRADINGVIEW-STYLE SPLIT TERMINAL */
          <div className="space-y-3">
            {/* Top Ticker Strip */}
            <div className="flex items-center gap-2 overflow-x-auto rounded-lg border border-border bg-card px-3 py-2 text-xs">
              <Badge
                variant={breadth.status === 'GO' ? 'success-light' : 'destructive-light'}
                size="sm"
                className="cursor-pointer shrink-0"
                onClick={() => setBreadthOpen(true)}
              >
                4.5R: {breadth.ratio?.toFixed(1) ?? '—'} ({breadth.status})
              </Badge>
              <Badge
                variant={disciplineEval.severity === 'locked' ? 'destructive-light' : 'secondary'}
                size="sm"
                className="cursor-pointer shrink-0"
                onClick={() => setDisciplineOpen(true)}
              >
                {disciplineEval.pill}
              </Badge>
              <span className="text-border">|</span>
              {liveData.slice(0, 8).map((s) => (
                <button
                  key={s.stock}
                  type="button"
                  onClick={() => setSelectedStock(s.stock)}
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-md px-2 py-1 font-mono text-[11px] transition-colors cursor-pointer ${
                    activeRow?.stock === s.stock ? 'bg-primary text-primary-foreground' : 'bg-muted/50 hover:bg-accent'
                  }`}
                >
                  <span className="font-bold">{s.stock}</span>
                  <span>₹{Number(s.trigger_price || 0).toFixed(1)}</span>
                </button>
              ))}
            </div>

            {/* 4.5R INTRADAY BREADTH GRAPH IN TERMINAL */}
            <Card className="p-3">
              <div className="mb-1.5 flex items-center justify-between">
                <span className="text-xs font-bold text-foreground">
                  4.5R Intraday Graph (400 Threshold Highlighted)
                </span>
                <Button size="xs" variant="ghost" onClick={() => setBreadthOpen(true)}>
                  Meter &amp; Override
                </Button>
              </div>
              <BreadthChart history={breadthHistory} height={115} />
            </Card>

            <div className="grid grid-cols-1 gap-3 lg:grid-cols-12 items-start">
              {/* Compact Left Scanner */}
              <Card className="lg:col-span-5 overflow-hidden">
                <div className="flex items-center gap-2 border-b border-border px-3 py-2">
                  <Search className="h-3.5 w-3.5 text-muted-foreground" />
                  <Input
                    ref={liveSearchRef}
                    value={activeTab === 'live' ? liveSearch : histSearch}
                    onChange={(e) =>
                      activeTab === 'live' ? setLiveSearch(e.target.value) : setHistSearch(e.target.value)
                    }
                    placeholder="Filter symbols… (/)"
                    className="h-7"
                  />
                </div>
                <ReuiDataGrid
                  data={activeTab === 'live' ? filteredLive : filteredHist}
                  isHistory={activeTab === 'history'}
                  relVolMode={relVolMode}
                  starredStocks={starredStocks}
                  onToggleStar={toggleStar}
                  flashedStocks={flashedStocks}
                  selectedStock={selectedStock}
                  onSelectStock={setSelectedStock}
                  dense
                  execBlocked={disciplineEval.blocked}
                  onOpenTV={openChartink}
                  onOpenSizer={handleOpenSizer}
                  onOpenBroker={handleOpenBroker}
                  onCopyBasket={handleCopyBasket}
                />
              </Card>

              {/* Right Docked Chartink Inspector & Launcher */}
              <Card className="lg:col-span-7 flex flex-col justify-between p-6 lg:sticky lg:top-16 space-y-5">
                {activeRow ? (
                  <>
                    <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border pb-4">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-xl font-extrabold text-foreground">{activeRow.stock}</span>
                          <Badge variant="secondary" size="sm">
                            {resolveSector(activeRow.stock, activeRow.sector)}
                          </Badge>
                        </div>
                        <div className="mt-1 font-mono text-sm text-muted-foreground">
                          Price: <strong className="text-foreground">₹{Number(activeRow.trigger_price || 0).toFixed(2)}</strong>
                          {activeRow.rel_vol != null && (
                            <span className="ml-3">Rel Vol: <strong className="text-foreground">{Number(activeRow.rel_vol).toFixed(2)}x</strong></span>
                          )}
                          <span className="ml-3">Hits: <strong className="text-foreground">{activeRow.count || 1}x</strong></span>
                        </div>
                        <div className="mt-1 text-xs text-muted-foreground">
                          Scanner: {activeRow.scan_name || activeRow.alert_name || 'Scanner'} · {activeRow.time_ist || ''}
                        </div>
                      </div>
                      <a
                        href={getChartinkUrl(activeRow.stock)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex h-9 items-center gap-2 rounded-lg bg-primary px-4 text-xs font-bold text-primary-foreground hover:opacity-90"
                      >
                        <ExternalLink className="h-4 w-4" /> Open Chartink Chart
                      </a>
                    </div>

                    <div className="rounded-xl border border-dashed border-border bg-muted/20 p-6 text-center space-y-3">
                      <LineChart className="mx-auto h-8 w-8 text-primary" />
                      <div className="text-sm font-semibold text-foreground">
                        Chartink blocks iframe embedding (X-Frame-Options)
                      </div>
                      <p className="text-xs text-muted-foreground max-w-md mx-auto">
                        Click <strong>Open Chartink Chart</strong> (or press <kbd className="rounded border border-border px-1 font-mono">Enter</kbd> / <kbd className="rounded border border-border px-1 font-mono">T</kbd>) to view <strong>{activeRow.stock}</strong> directly on Chartink.
                      </p>
                      <div className="flex flex-wrap justify-center gap-2 pt-2">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            handleOpenSizer(
                              activeRow.stock,
                              Number(activeRow.trigger_price || 0),
                              activeRow.scan_name || ''
                            )
                          }
                        >
                          <Crosshair className="h-3.5 w-3.5" /> Position Sizer
                        </Button>
                        <Button
                          size="sm"
                          variant="fyers"
                          onClick={() =>
                            handleOpenBroker(
                              activeRow.stock,
                              Number(activeRow.trigger_price || 0),
                              activeRow.scan_name || '',
                              'fyers'
                            )
                          }
                        >
                          Fyers
                        </Button>
                        <Button
                          size="sm"
                          variant="dhan"
                          onClick={() =>
                            handleOpenBroker(
                              activeRow.stock,
                              Number(activeRow.trigger_price || 0),
                              activeRow.scan_name || '',
                              'dhan'
                            )
                          }
                        >
                          Dhan
                        </Button>
                      </div>
                    </div>
                  </>
                ) : (
                  <div className="py-12 text-center text-xs text-muted-foreground">
                    Select a stock on the left to inspect and open its Chartink chart.
                  </div>
                )}
              </Card>
            </div>
          </div>
        ) : activeTab === 'live' ? (
          <>
            {/* TOP ASYMMETRIC BENTO GRID (4 + 5 + 3) */}
            {!zenMode && (
              <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
                {/* BENTO A: 4.5R MARKET BREADTH (4 cols) */}
                <Card
                  onClick={() => setBreadthOpen(true)}
                  className="lg:col-span-4 p-4 flex flex-col justify-between gap-3 cursor-pointer hover:border-primary/50"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      {breadth.status === 'GO' ? (
                        <ShieldCheck className="h-4 w-4 text-gain" />
                      ) : breadth.status === 'NO_GO' ? (
                        <ShieldAlert className="h-4 w-4 text-loss" />
                      ) : (
                        <Shield className="h-4 w-4 text-muted-foreground" />
                      )}
                      <div>
                        <div className="text-xs font-semibold text-foreground">4.5R Market Breadth</div>
                        <div className="text-[11px] text-muted-foreground">Gatekeeper &gt; 400</div>
                      </div>
                    </div>
                    <Badge
                      variant={
                        breadth.status === 'GO'
                          ? 'success-light'
                          : breadth.status === 'NO_GO'
                          ? 'destructive-light'
                          : 'secondary'
                      }
                      size="sm"
                    >
                      {breadth.status === 'GO' ? '✓ GO' : breadth.status === 'NO_GO' ? '✕ NO-GO' : 'CHECKING'}
                    </Badge>
                  </div>

                  <div className="flex items-center justify-between gap-3">
                    <div className="font-mono text-2xl font-extrabold tabular-nums text-foreground shrink-0">
                      {breadth.ratio != null ? breadth.ratio.toFixed(1) : '—'}
                    </div>
                    {breadthHistory.length > 0 && (
                      <div className="font-mono text-[10.5px] text-muted-foreground">
                        H: {Math.max(...breadthHistory.map((h) => Number(h.ratio) || 0)).toFixed(0)} · L:{' '}
                        {Math.min(...breadthHistory.map((h) => Number(h.ratio) || 0)).toFixed(0)}
                      </div>
                    )}
                  </div>
                  <div onClick={(e) => e.stopPropagation()}>
                    <BreadthChart history={breadthHistory} height={125} compact />
                  </div>
                </Card>

                {/* BENTO B: 2x2 MICRO-KPI BENTO (5 cols) */}
                <div className="lg:col-span-5 grid grid-cols-2 gap-3">
                  <Card onClick={resetLiveFilters} className="cursor-pointer p-3.5 hover:border-primary/50 flex flex-col justify-between">
                    <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                      <span>Active Signals</span>
                      <Activity className="h-3.5 w-3.5" />
                    </div>
                    <div className="font-mono text-2xl font-bold tabular-nums text-foreground">
                      {liveData.length}
                    </div>
                  </Card>

                  <Card
                    onClick={() => setQuickFilter((q) => (q === 'rv1.5' ? 'all' : 'rv1.5'))}
                    className={`cursor-pointer p-3.5 hover:border-primary/50 flex flex-col justify-between ${
                      quickFilter === 'rv1.5' ? 'ring-1 ring-primary' : ''
                    }`}
                  >
                    <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                      <span>Rel Vol ≥ 1.5x</span>
                      <Flame className="h-3.5 w-3.5" />
                    </div>
                    <div className="font-mono text-2xl font-bold tabular-nums text-foreground">
                      {kpiStats.highVol}
                    </div>
                  </Card>

                  <Card
                    onClick={() => setQuickFilter((q) => (q === 'confluence' ? 'all' : 'confluence'))}
                    className={`cursor-pointer p-3.5 hover:border-primary/50 flex flex-col justify-between ${
                      quickFilter === 'confluence' ? 'ring-1 ring-primary' : ''
                    }`}
                  >
                    <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                      <span>Multi-Scan</span>
                      <Zap className="h-3.5 w-3.5" />
                    </div>
                    <div className="font-mono text-2xl font-bold tabular-nums text-foreground">
                      {kpiStats.confluence}
                    </div>
                  </Card>

                  <Card
                    onClick={() => {
                      if (kpiStats.topSector) {
                        const sec = kpiStats.topSector[0];
                        setSectorFilter((prev) => (prev === sec ? null : sec));
                      }
                    }}
                    className={`cursor-pointer p-3.5 hover:border-primary/50 flex flex-col justify-between ${
                      sectorFilter ? 'ring-1 ring-primary' : ''
                    }`}
                  >
                    <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                      <span>Top Sector</span>
                      <Building2 className="h-3.5 w-3.5" />
                    </div>
                    <div className="truncate font-mono text-base font-bold text-foreground">
                      {kpiStats.topSector ? `${kpiStats.topSector[0]} (${kpiStats.topSector[1].count})` : '—'}
                    </div>
                  </Card>
                </div>

                {/* BENTO C: TOP MOVERS RANKING (3 cols) */}
                <Card className="lg:col-span-3 p-3.5 flex flex-col justify-between gap-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-foreground">Top Movers</span>
                    <span className="text-[10.5px] text-muted-foreground">By hits</span>
                  </div>
                  {topMovers.length === 0 ? (
                    <div className="py-4 text-center text-[11px] text-muted-foreground">
                      Waiting for signals…
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      {topMovers.map((m, idx) => (
                        <button
                          key={m.stock}
                          type="button"
                          onClick={() => {
                            setSelectedStock(m.stock);
                            openChartink(m);
                          }}
                          className="flex w-full items-center justify-between rounded-md border border-border/70 bg-muted/30 px-2.5 py-1.5 text-xs hover:border-primary/50 transition-colors cursor-pointer"
                        >
                          <span className="flex items-center gap-1.5 font-semibold text-foreground">
                            <span className="font-mono text-[10px] text-muted-foreground">#{idx + 1}</span>
                            {m.stock}
                          </span>
                          <span className="flex items-center gap-2 font-mono text-[11px] tabular-nums">
                            <span className="text-muted-foreground">₹{Number(m.trigger_price || 0).toFixed(0)}</span>
                            {m.pct_change != null && (
                              <span className={Number(m.pct_change) >= 0 ? 'text-gain font-semibold' : 'text-loss font-semibold'}>
                                {Number(m.pct_change) >= 0 ? '▲' : '▼'}
                                {Math.abs(Number(m.pct_change)).toFixed(1)}%
                              </span>
                            )}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </Card>
              </div>
            )}

            {/* MAIN BENTO SPLIT: 8-COL DATAGRID + 4-COL DOCKED SIZER & JOURNAL */}
            <div className="grid grid-cols-1 gap-4 xl:grid-cols-12 items-start">
              <Card className={`overflow-hidden ${zenMode ? 'xl:col-span-12' : 'xl:col-span-8'}`}>
                <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-border px-4 py-2.5">
                  <div className="relative flex-1 min-w-[200px] max-w-md">
                    <Search className="pointer-events-none absolute left-2.5 top-2 h-4 w-4 text-muted-foreground" />
                    <Input
                      ref={liveSearchRef}
                      value={liveSearch}
                      onChange={(e) => setLiveSearch(e.target.value)}
                      placeholder="Search symbol, sector, scanner… (/)"
                      className="pl-8 pr-8"
                    />
                    {liveSearch && (
                      <button
                        type="button"
                        onClick={() => setLiveSearch('')}
                        className="absolute right-2.5 top-2 text-muted-foreground hover:text-foreground cursor-pointer"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <Button
                      size="xs"
                      variant="outline"
                      onClick={() => {
                        const aPlus = liveData.filter(
                          (r) =>
                            getNormalizedRelVol(r.rel_vol, relVolMode) >= 2.0 &&
                            (Array.isArray(r.scans) ? r.scans.length : 1) >= 2
                        );
                        if (!aPlus.length) {
                          showToast('No ★ A+ setups yet', 'warn');
                          return;
                        }
                        const syms = aPlus.map((r) => `NSE:${r.stock}`).join(',');
                        navigator.clipboard?.writeText(syms).then(() => {
                          showToast(`Copied ${aPlus.length} ★ A+ symbols for TradingView`, 'new');
                        });
                      }}
                      title="Copy all ★ A+ Setup symbols"
                    >
                      ★ Copy A+
                    </Button>
                    <Button size="xs" variant="outline" onClick={() => copyWatchlist('tv')}>
                      <Copy className="h-3.5 w-3.5" /> TV WL
                    </Button>
                    <Button size="xs" variant="outline" onClick={() => copyWatchlist('fyers')}>
                      Fyers WL
                    </Button>
                    <Button
                      size="xs"
                      variant="outline"
                      onClick={() => exportRowsToCsv(filteredLive, 'live-stocks.csv')}
                    >
                      <Download className="h-3.5 w-3.5" /> CSV
                    </Button>
                    <Button
                      size="xs"
                      variant="destructive"
                      onClick={() =>
                        setConfirmState({
                          open: true,
                          title: 'Clear Live Scanner?',
                          message: 'This clears today’s live scanner rows from the database.',
                          onConfirm: async () => {
                            await fetch('/clear-live', { method: 'POST' });
                            showToast('Live scanner cleared', 'info');
                          },
                        })
                      }
                    >
                      <Trash2 className="h-3.5 w-3.5" /> Clear
                    </Button>
                  </div>
                </div>

                {starredStocks.size > 0 && (
                  <div className="flex items-center gap-1.5 overflow-x-auto flex-nowrap border-b border-border bg-amber-500/[0.04] px-4 py-1.5 text-xs">
                    <span className="text-[10.5px] font-semibold uppercase tracking-wider text-muted-foreground shrink-0">
                      Watchlist:
                    </span>
                    {Array.from(starredStocks).map((sym) => {
                      const row = liveData.find((d) => d.stock === sym);
                      return (
                        <button
                          key={sym}
                          type="button"
                          onClick={() => {
                            setSelectedStock(sym);
                            if (row) openChartink(row);
                          }}
                          className={`inline-flex shrink-0 items-center gap-1 rounded-md border px-2 py-0.5 font-mono text-[11px] font-semibold transition-colors cursor-pointer ${
                            selectedStock === sym
                              ? 'border-primary bg-primary/15 text-primary'
                              : 'border-border bg-background/70 text-foreground hover:border-primary/50'
                          }`}
                          title={row ? `₹${Number(row.trigger_price || 0).toFixed(1)} · Click to open Chartink` : 'Click to select'}
                        >
                          <span>⭐ {sym}</span>
                          {row && (
                            <span className="text-muted-foreground">
                              ₹{Number(row.trigger_price || 0).toFixed(0)}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}

                <div className="flex items-center gap-1 overflow-x-auto flex-nowrap md:flex-wrap border-b border-border bg-muted/25 px-3 sm:px-4 py-1.5">
                  {(
                    [
                      ['all', 'All'],
                      ['aplus', '★ A+ Setups'],
                      ['rv2', 'RV ≥ 2x'],
                      ['rv1.5', 'RV ≥ 1.5x'],
                      ['gainers', '▲ ≥+2%'],
                      ['confluence', 'Multi-Scan'],
                      ['open', 'Open Drive'],
                      ['power', 'Power Hour'],
                      ['starred', `Watchlist (${starredStocks.size})`],
                    ] as [QuickFilter, string][]
                  ).map(([key, label]) => (
                    <Button
                      key={key}
                      size="xs"
                      variant={quickFilter === key ? 'default' : 'ghost'}
                      onClick={() => setQuickFilter(key)}
                    >
                      {label}
                    </Button>
                  ))}

                  <div className="ml-auto flex items-center gap-1">
                    <Button
                      size="xs"
                      variant="outline"
                      onClick={() => {
                        const next = !denseRows;
                        setDenseRows(next);
                        localStorage.setItem('stocks_dense', String(next));
                      }}
                    >
                      {denseRows ? 'Compact' : 'Comfy'}
                    </Button>
                    <Button size="xs" variant="fyers" onClick={cycleRelVolMode}>
                      RV: {relVolMode === 'ratio' ? 'x' : relVolMode === 'pct100' ? '÷100' : 'Raw'}
                    </Button>
                  </div>
                </div>

                {hasLiveFilters && (
                  <div className="flex flex-wrap items-center gap-1.5 border-b border-border bg-primary/[0.04] px-4 py-1.5 text-xs">
                    <span className="text-[10.5px] font-semibold uppercase tracking-wider text-muted-foreground">
                      Active:
                    </span>
                    {liveSearch.trim() && (
                      <Badge variant="info-light" size="sm" radius="full" className="gap-1">
                        {liveSearch.trim()}
                        <button type="button" onClick={() => setLiveSearch('')} className="cursor-pointer">
                          <X className="h-3 w-3" />
                        </button>
                      </Badge>
                    )}
                    {sectorFilter && (
                      <Badge variant="focus-light" size="sm" radius="full" className="gap-1">
                        {sectorFilter}
                        <button type="button" onClick={() => setSectorFilter(null)} className="cursor-pointer">
                          <X className="h-3 w-3" />
                        </button>
                      </Badge>
                    )}
                    {scanFilter && (
                      <Badge variant="warning-light" size="sm" radius="full" className="gap-1">
                        Scan: {scanFilter}
                        <button type="button" onClick={() => setScanFilter(null)} className="cursor-pointer">
                          <X className="h-3 w-3" />
                        </button>
                      </Badge>
                    )}
                    {quickFilter !== 'all' && (
                      <Badge variant="primary-light" size="sm" radius="full" className="gap-1">
                        {quickFilter}
                        <button type="button" onClick={() => setQuickFilter('all')} className="cursor-pointer">
                          <X className="h-3 w-3" />
                        </button>
                      </Badge>
                    )}
                    <Button size="xs" variant="ghost" className="ml-auto" onClick={resetLiveFilters}>
                      <FilterX className="h-3 w-3" /> Reset
                    </Button>
                  </div>
                )}

                {checkedStocks.size > 0 && (
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-primary/10 px-4 py-2 text-xs">
                    <span className="font-semibold text-foreground">{checkedStocks.size} selected</span>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Button
                        size="xs"
                        variant="default"
                        onClick={() => {
                          const selectedRows = filteredLive.filter((r) => checkedStocks.has(r.stock));
                          const basket = selectedRows.flatMap((r) => {
                            const entry = Number(r.trigger_price) || 100;
                            const sl = entry * 0.99;
                            const qty = Math.max(
                              1,
                              Math.floor(disciplineEval.effectiveRisk / Math.max(0.05, entry - sl))
                            );
                            return generateFyersBasket(r.stock, entry, sl, qty, 'BUY');
                          });
                          navigator.clipboard?.writeText(JSON.stringify(basket, null, 2)).then(() => {
                            showToast(`Copied Fyers Basket JSON for ${basket.length} stocks`, 'new', 'Bulk Basket');
                          });
                        }}
                      >
                        <ShoppingCart className="h-3 w-3" /> Bulk Fyers Basket
                      </Button>
                      <Button
                        size="xs"
                        variant="outline"
                        onClick={() => {
                          const syms = Array.from(checkedStocks).map((s) => `NSE:${s}`);
                          navigator.clipboard?.writeText(syms.join(',')).then(() => {
                            showToast(`Copied ${syms.length} TV symbols`, 'new');
                          });
                        }}
                      >
                        <Copy className="h-3 w-3" /> Copy TV
                      </Button>
                      <Button size="xs" variant="ghost" onClick={() => setCheckedStocks(new Set())}>
                        Clear
                      </Button>
                    </div>
                  </div>
                )}

                <ReuiDataGrid
                  data={filteredLive}
                  relVolMode={relVolMode}
                  starredStocks={starredStocks}
                  onToggleStar={toggleStar}
                  flashedStocks={flashedStocks}
                  selectedStock={selectedStock}
                  onSelectStock={setSelectedStock}
                  checkedStocks={checkedStocks}
                  onToggleCheck={(sym) =>
                    setCheckedStocks((prev) => {
                      const next = new Set(prev);
                      if (next.has(sym)) next.delete(sym);
                      else next.add(sym);
                      return next;
                    })
                  }
                  onToggleCheckAll={(syms) =>
                    setCheckedStocks((prev) => {
                      const allSelected = syms.length > 0 && syms.every((s) => prev.has(s));
                      return allSelected ? new Set() : new Set(syms);
                    })
                  }
                  dense={denseRows}
                  execBlocked={disciplineEval.blocked}
                  hasActiveFilters={hasLiveFilters}
                  onResetFilters={resetLiveFilters}
                  onOpenTV={openChartink}
                  onOpenSizer={handleOpenSizer}
                  onOpenBroker={handleOpenBroker}
                  onCopyBasket={handleCopyBasket}
                  onFilterScan={(s) => setScanFilter((prev) => (prev === s ? null : s))}
                />
              </Card>

              {/* DOCKED RIGHT-HAND TRADE SIZER & JOURNAL BENTO */}
              {!zenMode && (
                <div className="xl:col-span-4">
                  <DockedTradePanel
                    selectedRow={activeRow}
                    breadth={breadth}
                    discipline={discipline}
                    disciplineEval={disciplineEval}
                    onDisciplineUpdate={setDiscipline}
                    onOpenDisciplineModal={() => setDisciplineOpen(true)}
                    onToast={showToast}
                  />
                </div>
              )}
            </div>
          </>
        ) : (
          <Card className="overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-2.5">
              <div className="relative flex-1 min-w-[220px] max-w-md">
                <Search className="pointer-events-none absolute left-2.5 top-2 h-4 w-4 text-muted-foreground" />
                <Input
                  value={histSearch}
                  onChange={(e) => setHistSearch(e.target.value)}
                  placeholder="Search 5-day history…"
                  className="pl-8 pr-8"
                />
                {histSearch && (
                  <button
                    type="button"
                    onClick={() => setHistSearch('')}
                    className="absolute right-2.5 top-2 text-muted-foreground hover:text-foreground cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>
              <div className="flex items-center gap-1.5">
                <Button
                  size="xs"
                  variant="outline"
                  onClick={() => exportRowsToCsv(filteredHist, 'history-stocks.csv')}
                >
                  <Download className="h-3.5 w-3.5" /> CSV
                </Button>
                <Button
                  size="xs"
                  variant="destructive"
                  onClick={() =>
                    setConfirmState({
                      open: true,
                      title: 'Clear History?',
                      message: 'This deletes past days’ historical scanner records from PostgreSQL.',
                      onConfirm: async () => {
                        await fetch('/clear-history', { method: 'POST' });
                        showToast('History cleared', 'info');
                      },
                    })
                  }
                >
                  <Trash2 className="h-3.5 w-3.5" /> Clear
                </Button>
              </div>
            </div>

            <ReuiDataGrid
              data={filteredHist}
              isHistory
              relVolMode={relVolMode}
              starredStocks={starredStocks}
              onToggleStar={toggleStar}
              selectedStock={selectedStock}
              onSelectStock={setSelectedStock}
              dense={denseRows}
              execBlocked={disciplineEval.blocked}
              onOpenTV={openChartink}
              onOpenSizer={handleOpenSizer}
              onOpenBroker={handleOpenBroker}
              onCopyBasket={handleCopyBasket}
            />
          </Card>
        )}
      </main>

      {/* MODALS */}
      <BreadthModal
        open={breadthOpen}
        onOpenChange={setBreadthOpen}
        breadth={breadth}
        onBreadthUpdate={setBreadth}
        onToast={showToast}
      />

      <PositionSizerModal
        open={sizerTarget.open}
        onOpenChange={(open) => setSizerTarget((prev) => ({ ...prev, open }))}
        stock={sizerTarget.stock}
        initialPrice={sizerTarget.price}
        scanName={sizerTarget.scanName}
        breadth={breadth}
        disciplineEval={disciplineEval}
        onDisciplineUpdate={setDiscipline}
        onToast={showToast}
      />

      <DisciplineModal
        open={disciplineOpen}
        onOpenChange={setDisciplineOpen}
        discipline={discipline}
        onDisciplineUpdate={setDiscipline}
        onToast={showToast}
      />

      <AlertRulesModal
        open={rulesOpen}
        onOpenChange={setRulesOpen}
        alertRules={alertRules}
        availableScans={availableScans}
        onAlertRulesUpdate={setAlertRules}
        onTestSoundToast={() => {
          playAlertSound();
          const sample = liveData[0] || { stock: 'RELIANCE', trigger_price: 1285.5, count: 1, scan_name: 'Test Alert' };
          showToast(
            `${sample.stock} @ ₹${Number(sample.trigger_price || 0).toFixed(1)}`,
            'new',
            'Test Scanner Alert',
            sample
          );
        }}
        onTestDesktopNotification={handleTestDesktopNotification}
        onToast={showToast}
      />

      <HotkeysModal open={hotkeysOpen} onOpenChange={setHotkeysOpen} />

      <AlertLogModal
        open={alertLogOpen}
        onOpenChange={setAlertLogOpen}
        entries={alertLog}
        onClear={() => setAlertLog([])}
        onOpenChart={openChartink}
        onOpenSizer={handleOpenSizer}
      />

      <CommandPaletteModal
        open={cmdOpen}
        onOpenChange={setCmdOpen}
        stocks={liveData}
        onOpenChart={openChartink}
        onOpenSizer={handleOpenSizer}
        onOpenBreadth={() => setBreadthOpen(true)}
        onOpenDiscipline={() => setDisciplineOpen(true)}
        onOpenRules={() => setRulesOpen(true)}
        onToggleCB={() => setAccent(accent === 'cb-safe' ? 'emerald' : 'cb-safe')}
        onToggleSplitChart={() => {}}
      />

      <ConfirmModal
        open={confirmState.open}
        onOpenChange={(open) => setConfirmState((s) => ({ ...s, open }))}
        title={confirmState.title}
        message={confirmState.message}
        onConfirm={confirmState.onConfirm}
      />

      {/* ACTIONABLE TOAST STACK */}
      <ToastStack
        toasts={toasts}
        onDismiss={(id) => setToasts((prev) => prev.filter((x) => x.id !== id))}
        onClearAll={() => setToasts([])}
        onOpenSizer={handleOpenSizer}
        onOpenBroker={handleOpenBroker}
      />

      {/* MOBILE BOTTOM NAV */}
      <nav className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-border bg-card/95 backdrop-blur md:hidden pb-[env(safe-area-inset-bottom)]">
        <button
          type="button"
          onClick={() => setActiveTab('live')}
          className={`flex flex-col items-center justify-center gap-0.5 py-2 text-[10px] font-semibold cursor-pointer ${
            activeTab === 'live' ? 'text-primary' : 'text-muted-foreground'
          }`}
        >
          <Radio className="h-4 w-4" />
          <span>Live ({liveData.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('history')}
          className={`flex flex-col items-center justify-center gap-0.5 py-2 text-[10px] font-semibold cursor-pointer ${
            activeTab === 'history' ? 'text-primary' : 'text-muted-foreground'
          }`}
        >
          <History className="h-4 w-4" />
          <span>History</span>
        </button>
        <button
          type="button"
          onClick={() => setBreadthOpen(true)}
          className="flex flex-col items-center justify-center gap-0.5 py-2 text-[10px] font-semibold text-muted-foreground cursor-pointer"
        >
          <Gauge className="h-4 w-4" />
          <span>{breadth.ratio != null ? `4.5R ${breadth.ratio.toFixed(0)}` : '4.5R'}</span>
        </button>
        <button
          type="button"
          onClick={() => setDisciplineOpen(true)}
          className="flex flex-col items-center justify-center gap-0.5 py-2 text-[10px] font-semibold text-muted-foreground cursor-pointer"
        >
          <ClipboardList className="h-4 w-4" />
          <span>Plan ({disciplineEval.tradesCount}/{disciplineEval.maxTrades})</span>
        </button>
        <button
          type="button"
          onClick={() => setColorMode((m) => (m === 'dark' ? 'light' : 'dark'))}
          className="flex flex-col items-center justify-center gap-0.5 py-2 text-[10px] font-semibold text-muted-foreground cursor-pointer"
        >
          {colorMode === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          <span>{colorMode === 'dark' ? 'Light' : 'Dark'}</span>
        </button>
      </nav>
    </div>
  );
}
