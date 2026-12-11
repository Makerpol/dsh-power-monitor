// power-monitor client module: sidebar entry + main panel.
window.__ModuleLoader__.load({
  id: 'dsh-power-monitor',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useEffect, useRef, useState, useCallback, useSyncExternalStore } = React;

    const PANEL_ID = 'power-monitor';
    const NS = 'dsh-power-monitor';
    const POLL_MS = 5000;

    const DICT = {
      zh: {
        panel: '能耗监控',
        title: '本机功耗、电费与 Token 成本',
        subtitle: '根据 CPU 占用率估算整机功耗，并积分计算用电量与电费；同时统计会话 Token 用量，并按 DeepSeek API 刊例价估算等价成本。功率模型为经验估算，可在下方按实际电源规格调整。',
        powerNow: '当前功率',
        cpuUsage: 'CPU 占用',
        todayEnergy: '今日用电',
        totalEnergy: '累计用电',
        todayCost: '今日电费',
        totalCost: '累计电费',
        sinceStarted: '自 {date} 起累计',
        chartTitle: '功率趋势',
        settingsTitle: '参数设置',
        rateLabel: '电价（元/kWh）',
        idleLabel: '空闲功率（W）',
        maxLabel: '满载功率（W）',
        save: '保存',
        saved: '已保存',
        saveFailed: '保存失败：{msg}',
        reset: '重置用电记录',
        resetConfirm: '确定要清零今日与累计用电记录吗？此操作不可撤销。',
        statusRunning: '采样运行中',
        statusStarting: '采样启动中…',
        statusStopped: '采样已停止，正在重试…',
        statusError: '采样异常',
        statusUnsupported: '当前系统不支持（仅 Windows）',
        offline: '无法连接监控服务，正在重试…',
        loading: '正在读取监控数据…',
        updatedAt: '更新于 {time}',
        noData: '暂无数据',
        gpuPower: 'GPU 功率',
        gpuUsage: 'GPU 占用',
        gpuTemp: 'GPU 温度',
        gpuEnergy: 'GPU 用电',
        totalLine: '汇总',
        todayShort: '今日',
        usageShort: '占用',
        tempShort: '温度',
        costLocal: '本地累计电费',
        costApi: 'API 等价成本',
        savingLine: '比 API 省约 {ratio}× · 共节省 ¥{amount}',
        cacheHitPct: '缓存命中率',
        tokenSum: '合计',
        cumulative: '累计',
        statusErrorDetail: '错误详情：{msg}',
        invalidInput: '请输入有效数值',
        tokenTitle: 'Token 用量',
        tokenToday: '今日',
        tokenInput: '输入',
        tokenCacheWrite: '缓存写入',
        tokenCacheHit: '缓存命中',
        tokenOutput: '输出',
        tokenApiCost: 'API 等价成本',
        tokenCompare: '本地累计电费 ¥{local}；同等 token 若调用 DeepSeek API 约需 ¥{api}',
        tokenRatio: '（约为本地的 {ratio} 倍）',
        tierPeak: '高峰',
        tierIdle: '空闲',
        tokenNote: '按 {model}（{tier}时段价）估算：输入 ¥{miss}/百万 tokens、缓存命中 ¥{hit}/百万、输出 ¥{out}/百万；空闲时段价格减半，缓存写入按未命中输入计价。仅统计插件加载后产生的对话。',
        hardwareTitle: '硬件功耗',
        kpiSaved: '本地节省',
        savingSub: '较 API 约省 {ratio}×',
        savingNone: '成本相近或本地更高',
        gpuMissing: '未检测到 GPU',
        powerModelNote: '功率模型：空闲 {idle} W → 满载 {max} W · 电价 ¥{rate}/kWh',
        settingsHint: '决定耗电与成本估算的精度',
        chartNow: '当前 {v} W',
        chartPeak: '峰值 {v} W',
        chartAvg: '均值 {v} W',
        chartSpanMin: '近 {n} 分钟',
        chartSpanHour: '近 {n} 小时',
        chartSpanSec: '近 {n} 秒',
        subTodayEnergy: '今日用电 {v} kWh',
        subTotalEnergy: '累计用电 {v} kWh',
        subSince: '自 {date} 起',
        subApiToday: '今日 ¥{v} · {model}',
        rowTodayEnergy: '今日 {v} kWh',
      },
      en: {
        panel: 'Power Monitor',
        title: 'Power, Electricity & Token Cost',
        subtitle: 'Estimates the machine\'s power draw from CPU utilization and integrates energy use and cost; also tracks session token usage and estimates the equivalent DeepSeek API cost. The power model is an approximation — adjust it below to match your hardware.',
        powerNow: 'Current power',
        cpuUsage: 'CPU usage',
        todayEnergy: 'Energy today',
        totalEnergy: 'Total energy',
        todayCost: 'Cost today',
        totalCost: 'Total cost',
        sinceStarted: 'accumulated since {date}',
        chartTitle: 'Power trend',
        settingsTitle: 'Settings',
        rateLabel: 'Electricity rate (CNY/kWh)',
        idleLabel: 'Idle power (W)',
        maxLabel: 'Max power (W)',
        save: 'Save',
        saved: 'Saved',
        saveFailed: 'Save failed: {msg}',
        reset: 'Reset records',
        resetConfirm: 'Clear today\'s and total energy records? This cannot be undone.',
        statusRunning: 'sampling',
        statusStarting: 'starting sampler…',
        statusStopped: 'sampler stopped, retrying…',
        statusError: 'sampler error',
        statusUnsupported: 'Not supported on this system (Windows only)',
        offline: 'Cannot reach the monitor service, retrying…',
        loading: 'Loading monitor data…',
        updatedAt: 'updated {time}',
        noData: 'No data yet',
        gpuPower: 'GPU power',
        gpuUsage: 'GPU usage',
        gpuTemp: 'GPU temp',
        gpuEnergy: 'GPU energy',
        totalLine: 'Total power',
        todayShort: 'Today',
        usageShort: 'usage',
        tempShort: 'temp',
        costLocal: 'Local power cost',
        costApi: 'API-equivalent cost',
        savingLine: 'about {ratio}× cheaper than the API · ¥{amount} saved',
        cacheHitPct: 'cache hit rate',
        tokenSum: 'total',
        cumulative: 'total',
        statusErrorDetail: 'Error detail: {msg}',
        invalidInput: 'Enter valid numbers',
        tokenTitle: 'Token usage',
        tokenToday: 'Today',
        tokenInput: 'Input',
        tokenCacheWrite: 'Cache write',
        tokenCacheHit: 'Cache hit',
        tokenOutput: 'Output',
        tokenApiCost: 'API-equivalent cost',
        tokenCompare: 'Local power cost ¥{local}; the same tokens via the DeepSeek API would cost ¥{api}',
        tokenRatio: ' (about {ratio}× local)',
        tierPeak: 'peak',
        tierIdle: 'off-peak',
        tokenNote: 'Estimated at {model} {tier} list prices: input ¥{miss}/M tokens, cache hit ¥{hit}/M, output ¥{out}/M; off-peak is half price and cache writes are priced as uncached input. Counts conversations produced after the plugin loaded.',
        hardwareTitle: 'Hardware power',
        kpiSaved: 'Saved vs API',
        savingSub: 'about {ratio}× cheaper than API',
        savingNone: 'similar or higher than API',
        gpuMissing: 'No GPU detected',
        powerModelNote: 'Power model: {idle} W idle → {max} W max · ¥{rate}/kWh',
        settingsHint: 'Controls how accurate the estimates are',
        chartNow: 'now {v} W',
        chartPeak: 'peak {v} W',
        chartAvg: 'avg {v} W',
        chartSpanMin: 'last {n} min',
        chartSpanHour: 'last {n} h',
        chartSpanSec: 'last {n} s',
        subTodayEnergy: '{v} kWh today',
        subTotalEnergy: '{v} kWh total',
        subSince: 'since {date}',
        subApiToday: 'today ¥{v} · {model}',
        rowTodayEnergy: '{v} kWh today',
      },
    };

    // ---- layout constants (theme-adaptive: rgba neutrals + verified state tokens only) ----
    const PAGE = {
      padding: '24px 28px 48px',
      width: '100%',
      maxWidth: 1240,
      margin: '0 auto',
      display: 'flex',
      flexDirection: 'column',
      gap: 16,
      boxSizing: 'border-box',
    };
    const CARD = {
      background: 'rgba(127,127,127,0.06)',
      border: '1px solid rgba(127,127,127,0.15)',
      borderRadius: 14,
      padding: '16px 18px',
      boxSizing: 'border-box',
    };
    const KPI_GRID = {
      display: 'grid',
      gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
      gap: 12,
    };
    const DETAIL_GRID = {
      display: 'grid',
      gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))',
      gap: 16,
      alignItems: 'start',
    };
    const KPI_CARD = {
      background: 'rgba(127,127,127,0.07)',
      border: '1px solid rgba(127,127,127,0.16)',
      borderRadius: 14,
      padding: '14px 16px',
      display: 'flex',
      flexDirection: 'column',
      justifyContent: 'space-between',
      boxSizing: 'border-box',
    };
    const LABEL = { fontSize: 12, opacity: 0.72, marginBottom: 6 };
    const FIELD = { display: 'flex', flexDirection: 'column' };
    const FIELD_LABEL = { fontSize: 12, opacity: 0.65, marginBottom: 5 };
    const INPUT = {
      width: 110,
      padding: '6px 10px',
      borderRadius: 8,
      border: '1px solid rgba(127,127,127,0.30)',
      background: 'rgba(127,127,127,0.08)',
      color: 'inherit',
      fontSize: 13,
      fontVariantNumeric: 'tabular-nums',
      boxSizing: 'border-box',
    };
    const BUTTON = {
      padding: '7px 16px',
      borderRadius: 8,
      border: '1px solid rgba(127,127,127,0.30)',
      background: 'rgba(127,127,127,0.14)',
      color: 'inherit',
      cursor: 'pointer',
      fontSize: 13,
    };
    const DANGER_BUTTON = Object.assign({}, BUTTON, {
      color: 'var(--dsw-alias-state-error-primary)',
      borderColor: 'var(--dsw-alias-state-error-primary)',
      background: 'transparent',
    });
    const CHART_EMPTY = {
      height: 220,
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      opacity: 0.5,
      fontSize: 12,
    };
    const WARN = 'var(--dsw-alias-state-warn-primary)';
    const SUCCESS = 'var(--dsw-alias-state-success-primary)';
    const ERROR = 'var(--dsw-alias-state-error-primary)';
    const IDLE = 'var(--dsw-alias-state-idle-primary)';
    const DIVIDER = '1px solid rgba(127,127,127,0.10)';

    // ---- formatting helpers ----
    function fmt(value, decimals) {
      const n = Number(value);
      if (!Number.isFinite(n)) return '—';
      return n.toFixed(decimals == null ? 1 : decimals);
    }
    function pad2(n) {
      return String(n).padStart(2, '0');
    }
    function fmtTokens(n) {
      const v = Number(n) || 0;
      if (v >= 1e9) return `${(v / 1e9).toFixed(2)}B`;
      if (v >= 1e6) return `${(v / 1e6).toFixed(2)}M`;
      if (v >= 1e3) return `${(v / 1e3).toFixed(1)}K`;
      return String(Math.round(v));
    }
    function fmtRatio(r) {
      if (r == null || !Number.isFinite(r)) return '—';
      return r >= 10 ? r.toFixed(0) : r.toFixed(1);
    }
    function hitPctOf(b) {
      const denom = (Number(b.input) || 0) + (Number(b.cacheRead) || 0) + (Number(b.cacheWrite) || 0);
      return denom > 0 ? (((Number(b.cacheRead) || 0) / denom) * 100) : null;
    }

    // ---- presentational components ----

    // Sidebar slot icon: lightning bolt.
    function BoltIcon() {
      return h('svg', { viewBox: '0 0 36 36', width: 18, height: 18, fill: 'currentColor', 'aria-hidden': 'true' },
        h('path', { d: 'M19.3 6.3 L19.3 15.4 L27.1 15.4 L16.7 29.7 L16.7 20.5 L8.9 20.5 Z' }),
      );
    }

    // Card with optional section header (accent bar + title, right slot).
    function SectionCard({ title, right, children }) {
      return h('div', { style: CARD },
        title != null
          ? h('div', {
            style: {
              display: 'flex', alignItems: 'baseline', justifyContent: 'space-between',
              gap: 12, marginBottom: 12, flexWrap: 'wrap',
            },
          },
            h('div', { style: { display: 'flex', alignItems: 'center', gap: 8 } },
              h('span', {
                style: {
                  width: 3, height: 13, borderRadius: 2,
                  background: 'rgba(127,127,127,0.45)', flexShrink: 0,
                },
              }),
              h('span', { style: { fontSize: 13.5, fontWeight: 650, letterSpacing: 0.2 } }, title),
            ),
            right != null ? h('div', { style: { fontSize: 12, opacity: 0.68 } }, right) : null,
          )
          : null,
        children,
      );
    }

    // One KPI tile: small label, big value + unit, small sub line.
    function KpiTile({ label, value, unit, sub, accent }) {
      return h('div', { style: KPI_CARD },
        h('div', { style: { fontSize: 12, opacity: 0.62, marginBottom: 9, letterSpacing: 0.2 } }, label),
        h('div', { style: { display: 'flex', alignItems: 'baseline', gap: 4, minHeight: 30 } },
          h('span', {
            style: {
              fontSize: 26, fontWeight: 700, lineHeight: 1.1, letterSpacing: -0.5,
              fontVariantNumeric: 'tabular-nums', color: accent || 'inherit',
            },
          }, value),
          unit ? h('span', { style: { fontSize: 13, fontWeight: 500, opacity: 0.55 } }, unit) : null,
        ),
        h('div', { style: { fontSize: 11.5, opacity: 0.55, marginTop: 9, lineHeight: 1.45, minHeight: 17 } }, sub || ''),
      );
    }

    // Wide power trend chart: area + line, horizontal gridlines, last-point marker.
    function TrendChart({ points }) {
      if (!points || points.length < 2) return null;
      const W = 1000;
      const H = 220;
      const padT = 10;
      const padB = 6;
      const ws = points.map((p) => Number(p.w) || 0);
      const maxW = Math.max(...ws, 1);
      const x = (i) => (i / (points.length - 1)) * W;
      const y = (w) => padT + (1 - w / maxW) * (H - padT - padB);
      let line = '';
      for (let i = 0; i < points.length; i++) {
        line += `${i === 0 ? 'M' : 'L'}${x(i).toFixed(1)} ${y(ws[i]).toFixed(1)} `;
      }
      const area = `${line}L${W} ${H} L0 ${H} Z`;
      const gridFracs = [0.25, 0.5, 0.75, 1];
      const lastX = x(points.length - 1);
      const lastY = y(ws[ws.length - 1]);
      return h('svg', {
        width: '100%', height: H, viewBox: `0 0 ${W} ${H}`,
        preserveAspectRatio: 'none', style: { display: 'block' }, role: 'img',
      },
        gridFracs.map((f, i) => h('line', {
          key: `g${i}`,
          x1: 0, x2: W,
          y1: (padT + (1 - f) * (H - padT - padB)).toFixed(1),
          y2: (padT + (1 - f) * (H - padT - padB)).toFixed(1),
          stroke: 'rgba(127,127,127,0.12)', strokeWidth: 1,
          vectorEffect: 'non-scaling-stroke',
        })),
        h('path', { d: area, fill: WARN, fillOpacity: 0.13 }),
        h('path', {
          d: line.trim(), fill: 'none', stroke: WARN, strokeWidth: 2,
          strokeLinejoin: 'round', strokeLinecap: 'round',
          vectorEffect: 'non-scaling-stroke',
        }),
        h('circle', { cx: lastX.toFixed(1), cy: lastY.toFixed(1), r: 3.5, fill: WARN }),
      );
    }

    // Hardware metric row: name | value + unit | sub details (right-aligned).
    function MetricRow({ name, value, unit, sub, accent, last }) {
      return h('div', {
        style: {
          display: 'flex', alignItems: 'baseline', gap: 12,
          padding: '11px 2px', borderBottom: last ? 'none' : DIVIDER,
        },
      },
        h('div', { style: { width: 46, flexShrink: 0, fontSize: 12.5, fontWeight: 600, opacity: 0.75 } }, name),
        h('div', { style: { display: 'flex', alignItems: 'baseline', gap: 4, minWidth: 74 } },
          h('span', {
            style: {
              fontSize: 20, fontWeight: 700, lineHeight: 1.1, letterSpacing: -0.3,
              fontVariantNumeric: 'tabular-nums', color: accent || 'inherit',
            },
          }, value),
          unit ? h('span', { style: { fontSize: 11.5, opacity: 0.55 } }, unit) : null,
        ),
        h('div', {
          style: {
            flex: 1, minWidth: 0, fontSize: 12, opacity: 0.6,
            lineHeight: 1.5, textAlign: 'right', wordBreak: 'break-word',
          },
        }, sub || ''),
      );
    }

    // One token period block: period label + big sum | bucket chips.
    function TokenBlock({ label, b, t }) {
      const sum = (Number(b.input) || 0) + (Number(b.cacheWrite) || 0)
        + (Number(b.cacheRead) || 0) + (Number(b.output) || 0);
      const chip = (key, lab, v) => h('span', { key, style: { fontSize: 12, whiteSpace: 'nowrap' } },
        h('span', { style: { opacity: 0.55, marginRight: 5 } }, lab),
        h('span', { style: { fontVariantNumeric: 'tabular-nums', fontWeight: 600 } }, fmtTokens(v)),
      );
      return h('div', {
        style: {
          display: 'flex', gap: 16, alignItems: 'baseline', flexWrap: 'wrap',
          padding: '10px 0', borderTop: DIVIDER,
        },
      },
        h('div', { style: { width: 128, flexShrink: 0, display: 'flex', alignItems: 'baseline', gap: 6, flexWrap: 'wrap' } },
          h('span', { style: { fontSize: 12, opacity: 0.6 } }, label),
          h('span', { style: { fontSize: 19, fontWeight: 700, fontVariantNumeric: 'tabular-nums', letterSpacing: -0.3 } }, fmtTokens(sum)),
          h('span', { style: { fontSize: 11, opacity: 0.5 } }, 'tokens'),
        ),
        h('div', { style: { flex: 1, minWidth: 200, display: 'flex', flexWrap: 'wrap', gap: '4px 16px' } },
          chip('in', t('tokenInput'), b.input),
          chip('hit', t('tokenCacheHit'), b.cacheRead),
          chip('write', t('tokenCacheWrite'), b.cacheWrite),
          chip('out', t('tokenOutput'), b.output),
        ),
      );
    }

    // Token usage card: today/total blocks, cache hit rate, pricing footnote.
    function TokenLedgerCard({ snap, t }) {
      const tokens = snap && snap.tokens ? snap.tokens : null;
      const price = tokens && tokens.price ? tokens.price : null;
      const totalHit = tokens ? hitPctOf(tokens.total) : null;
      return h(SectionCard, {
        title: t('tokenTitle'),
        right: tokens
          ? h('span', null,
            `${t('cacheHitPct')} `,
            h('span', { style: { fontWeight: 650, opacity: 1, fontVariantNumeric: 'tabular-nums' } },
              totalHit != null ? `${totalHit.toFixed(1)}%` : '—'),
          )
          : null,
      },
        tokens
          ? h(React.Fragment, null,
            h(TokenBlock, { label: t('tokenToday'), b: tokens.today || {}, t }),
            h(TokenBlock, { label: t('cumulative'), b: tokens.total || {}, t }),
            h('div', { style: { fontSize: 11, opacity: 0.55, marginTop: 10, lineHeight: 1.55 } },
              t('tokenNote', {
                model: (price && price.model) || 'deepseek-flash',
                tier: price && price.tier === 'idle' ? t('tierIdle') : t('tierPeak'),
                miss: price ? price.missPerM : '—',
                hit: price ? price.hitPerM : '—',
                out: price ? price.outputPerM : '—',
              })),
          )
          : h('div', { style: { padding: '18px 0', textAlign: 'center', opacity: 0.5, fontSize: 12 } }, t('noData')),
      );
    }

    return {
      // Cordis service names this module needs (NOT package names — package
      // names belong only in package.json dsh.client.inject).
      inject: ['slots', 'locale'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, DICT), 'power-monitor: dictionaries');
        const t = ctx.locale.bind(NS);

        function PowerPanel() {
          const [snap, setSnap] = useState(null);
          const [fetchError, setFetchError] = useState(null);
          const [form, setForm] = useState(null);
          const [saveMsg, setSaveMsg] = useState(null);
          const [saveError, setSaveError] = useState(null);
          const formInitialized = useRef(false);
          const saveTimerRef = useRef(null);
          const msgTimerRef = useRef(null);

          // Re-render when the UI locale changes (the poll re-renders anyway).
          useSyncExternalStore(
            useCallback((cb) => ctx.locale.subscribe(cb), []),
            useCallback(() => {
              const s = ctx.locale.getSnapshot ? ctx.locale.getSnapshot() : null;
              return s ? s.revision : 0;
            }, []),
          );

          useEffect(() => {
            let cancelled = false;
            let timer = null;
            const poll = async () => {
              try {
                const res = await fetch('/power-monitor/api/snapshot', { cache: 'no-store' });
                if (!res.ok) throw new Error(`HTTP ${res.status}`);
                const data = await res.json();
                if (!cancelled) {
                  setSnap(data);
                  setFetchError(null);
                }
              } catch (error) {
                if (!cancelled) setFetchError(error?.message ?? String(error));
              } finally {
                if (!cancelled) timer = setTimeout(poll, POLL_MS);
              }
            };
            poll();
            return () => {
              cancelled = true;
              if (timer) clearTimeout(timer);
            };
          }, []);

          useEffect(() => {
            if (snap && snap.settings && !formInitialized.current) {
              formInitialized.current = true;
              setForm({
                rate: String(snap.settings.ratePerKwh),
                idle: String(snap.settings.idlePowerW),
                max: String(snap.settings.maxPowerW),
              });
            }
          }, [snap]);

          useEffect(() => () => {
            if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
            if (msgTimerRef.current) clearTimeout(msgTimerRef.current);
          }, []);

          const flashSaveMsg = (text) => {
            setSaveMsg(text);
            if (msgTimerRef.current) clearTimeout(msgTimerRef.current);
            msgTimerRef.current = setTimeout(() => setSaveMsg(null), 2500);
          };

          const save = async () => {
            if (!form) return;
            setSaveMsg(null);
            setSaveError(null);
            const rate = Number(form.rate);
            const idle = Number(form.idle);
            const max = Number(form.max);
            const invalid = !Number.isFinite(rate) || !Number.isFinite(idle) || !Number.isFinite(max)
              || rate < 0 || rate > 100
              || idle < 0 || idle > 500
              || max < 1 || max > 3000;
            if (invalid) {
              setSaveError(t('invalidInput'));
              if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
              saveTimerRef.current = setTimeout(() => setSaveError(null), 5000);
              return;
            }
            try {
              const res = await fetch('/power-monitor/api/settings', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  ratePerKwh: rate,
                  idlePowerW: idle,
                  maxPowerW: max,
                }),
              });
              const data = await res.json().catch(() => null);
              if (!res.ok || !data || data.ok === false) {
                throw new Error(data?.error ?? `HTTP ${res.status}`);
              }
              setSnap(data);
              flashSaveMsg(t('saved'));
            } catch (error) {
              setSaveError(t('saveFailed', { msg: error?.message ?? String(error) }));
              if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
              saveTimerRef.current = setTimeout(() => setSaveError(null), 5000);
            }
          };

          const reset = async () => {
            if (!window.confirm(t('resetConfirm'))) return;
            setSaveError(null);
            try {
              const res = await fetch('/power-monitor/api/reset', { method: 'POST' });
              const data = await res.json();
              if (res.ok && data && data.ok !== false) setSnap(data);
            } catch (error) {
              setSaveError(t('saveFailed', { msg: error?.message ?? String(error) }));
            }
          };

          let statusText = snap ? '' : fetchError ? t('offline') : t('loading');
          let statusColor = IDLE;
          if (snap) {
            if (snap.sampler === 'running') {
              statusText = t('statusRunning');
              statusColor = SUCCESS;
            } else if (snap.sampler === 'starting') {
              statusText = t('statusStarting');
              statusColor = 'var(--dsw-alias-state-warn-primary)';
            } else if (snap.sampler === 'stopped') {
              statusText = t('statusStopped');
              statusColor = 'var(--dsw-alias-state-warn-primary)';
            } else if (snap.sampler === 'unsupported') {
              statusText = t('statusUnsupported');
            } else {
              statusText = t('statusError');
              statusColor = ERROR;
            }
          }

          const updated = snap && snap.updatedAt ? new Date(snap.updatedAt) : null;
          const updatedText = updated
            ? `${pad2(updated.getHours())}:${pad2(updated.getMinutes())}:${pad2(updated.getSeconds())}`
            : '';
          const history = snap && Array.isArray(snap.history) ? snap.history : [];

          // Derived display values (all snapshot fields are optional).
          const tokens = snap && snap.tokens ? snap.tokens : null;
          const price = tokens && tokens.price ? tokens.price : null;
          const localToday = snap ? Number(snap.todayCost) || 0 : 0;
          const localTotal = snap ? Number(snap.totalCost) || 0 : 0;
          const apiToday = tokens ? Number(tokens.apiCostToday) || 0 : 0;
          const apiTotal = tokens ? Number(tokens.apiCostTotal) || 0 : 0;
          const savedAmount = apiTotal - localTotal;
          const ratio = localTotal > 0 ? apiTotal / localTotal : null;

          const powerSub = snap
            ? [
              snap.cpuPct != null ? `CPU ${Number(snap.cpuPct).toFixed(0)}%` : '',
              snap.gpuSupported !== false && snap.gpuW != null ? `GPU ${Number(snap.gpuW).toFixed(0)} W` : '',
            ].filter(Boolean).join(' · ') || t('noData')
            : '—';

          const sinceDate = snap && snap.startedAt ? new Date(snap.startedAt) : null;
          const sinceText = sinceDate && !Number.isNaN(sinceDate.getTime())
            ? `${sinceDate.getMonth() + 1}/${sinceDate.getDate()}`
            : '';

          // Chart header stats: span + now/peak/avg.
          let chartRight = null;
          if (history.length >= 2) {
            const ws = history.map((p) => Number(p.w) || 0);
            const nowV = ws[ws.length - 1];
            const peakV = Math.max(...ws);
            const avgV = ws.reduce((a, b) => a + b, 0) / ws.length;
            const spanMs = Math.max(0, history[history.length - 1].t - history[0].t);
            const spanMin = Math.round(spanMs / 60000);
            const spanText = spanMin >= 60
              ? t('chartSpanHour', { n: Math.max(1, Math.round(spanMin / 60)) })
              : spanMin >= 1
                ? t('chartSpanMin', { n: spanMin })
                : t('chartSpanSec', { n: Math.max(1, Math.round(spanMs / 1000)) });
            chartRight = h('div', {
              style: {
                display: 'flex', gap: 14, flexWrap: 'wrap',
                fontVariantNumeric: 'tabular-nums',
              },
            },
              h('span', { style: { opacity: 0.75 } }, spanText),
              h('span', { style: { color: WARN, fontWeight: 650 } }, t('chartNow', { v: nowV.toFixed(1) })),
              h('span', { style: { opacity: 0.85 } }, t('chartPeak', { v: peakV.toFixed(1) })),
              h('span', { style: { opacity: 0.85 } }, t('chartAvg', { v: avgV.toFixed(1) })),
            );
          }

          const settings = snap && snap.settings ? snap.settings : null;

          return h('div', { style: PAGE },
            // ---- header ----
            h('div', {
              style: {
                display: 'flex', alignItems: 'flex-start',
                gap: 14, flexWrap: 'wrap',
              },
            },
              h('div', { style: { flex: 1, minWidth: 280 } },
                h('div', { style: { display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' } },
                  h('div', { style: { fontSize: 22, fontWeight: 700, letterSpacing: -0.3 } }, t('title')),
                  h('span', {
                    style: {
                      display: 'inline-flex', alignItems: 'center', gap: 6,
                      padding: '3px 10px', borderRadius: 999,
                      background: 'rgba(127,127,127,0.10)',
                      fontSize: 12, lineHeight: 1.5, whiteSpace: 'nowrap',
                    },
                  },
                    h('span', {
                      style: {
                        width: 7, height: 7, borderRadius: 4,
                        background: statusColor, flexShrink: 0,
                      },
                    }),
                    statusText,
                  ),
                ),
                h('div', {
                  style: {
                    fontSize: 12.5, opacity: 0.6, marginTop: 7,
                    lineHeight: 1.65, maxWidth: 880,
                  },
                }, t('subtitle')),
              ),
              updatedText
                ? h('div', {
                  style: {
                    fontSize: 12, opacity: 0.55, paddingTop: 6,
                    fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap',
                  },
                }, t('updatedAt', { time: updatedText }))
                : null,
            ),
            snap && snap.error && snap.sampler === 'error'
              ? h('div', {
                style: {
                  fontSize: 12, color: ERROR,
                  wordBreak: 'break-all', marginTop: -6,
                },
              }, t('statusErrorDetail', { msg: snap.error }))
              : null,

            // ---- KPI tiles ----
            h('div', { style: KPI_GRID },
              h(KpiTile, {
                key: 'power',
                label: t('powerNow'),
                value: snap && snap.powerW != null ? Number(snap.powerW).toFixed(1) : '—',
                unit: 'W',
                sub: snap ? powerSub : '—',
                accent: WARN,
              }),
              h(KpiTile, {
                key: 'todayCost',
                label: t('todayCost'),
                value: snap ? `¥${localToday.toFixed(2)}` : '—',
                sub: snap ? t('subTodayEnergy', { v: (Number(snap.todayKwh) || 0).toFixed(3) }) : '—',
              }),
              h(KpiTile, {
                key: 'totalCost',
                label: t('costLocal'),
                value: snap ? `¥${localTotal.toFixed(2)}` : '—',
                sub: snap
                  ? [
                    t('subTotalEnergy', { v: (Number(snap.totalKwh) || 0).toFixed(3) }),
                    sinceText ? t('subSince', { date: sinceText }) : '',
                  ].filter(Boolean).join(' · ')
                  : '—',
              }),
              h(KpiTile, {
                key: 'apiCost',
                label: t('costApi'),
                value: tokens ? `¥${apiTotal.toFixed(2)}` : '—',
                sub: tokens
                  ? t('subApiToday', { v: apiToday.toFixed(2), model: (price && price.model) || 'DeepSeek' })
                  : '—',
                accent: WARN,
              }),
              h(KpiTile, {
                key: 'saved',
                label: t('kpiSaved'),
                value: tokens && savedAmount > 0 ? `¥${savedAmount.toFixed(2)}` : '—',
                sub: tokens
                  ? (ratio != null && ratio > 1
                    ? t('savingSub', { ratio: fmtRatio(ratio) })
                    : t('savingNone'))
                  : '—',
                accent: tokens && savedAmount > 0 ? SUCCESS : undefined,
              }),
            ),

            // ---- power trend chart ----
            h(SectionCard, { key: 'trend', title: t('chartTitle'), right: chartRight },
              history.length >= 2
                ? h(TrendChart, { points: history })
                : h('div', { style: CHART_EMPTY }, t('noData')),
            ),

            // ---- detail grid: hardware + tokens ----
            h('div', { style: DETAIL_GRID },
              h(SectionCard, { key: 'hardware', title: t('hardwareTitle') },
                h(MetricRow, {
                  name: 'CPU',
                  value: snap && snap.cpuW != null ? Number(snap.cpuW).toFixed(1) : '—',
                  unit: 'W',
                  sub: snap && snap.cpuPct != null
                    ? `${t('usageShort')} ${Number(snap.cpuPct).toFixed(0)}%`
                    : '—',
                }),
                h(MetricRow, {
                  name: 'GPU',
                  value: snap && snap.gpuSupported !== false && snap.gpuW != null
                    ? Number(snap.gpuW).toFixed(0) : '—',
                  unit: snap && snap.gpuSupported !== false && snap.gpuW != null ? 'W' : undefined,
                  sub: snap && snap.gpuSupported !== false
                    ? [
                      snap.gpuPct != null ? `${t('usageShort')} ${Number(snap.gpuPct).toFixed(0)}%` : '',
                      snap.gpuTempC != null ? `${t('tempShort')} ${Number(snap.gpuTempC).toFixed(0)}℃` : '',
                      snap.gpuTodayKwh != null ? t('rowTodayEnergy', { v: Number(snap.gpuTodayKwh).toFixed(3) }) : '',
                    ].filter(Boolean).join(' · ') || '—'
                    : t('gpuMissing'),
                }),
                h(MetricRow, {
                  name: t('totalLine'),
                  value: snap && snap.powerW != null ? Number(snap.powerW).toFixed(1) : '—',
                  unit: snap && snap.powerW != null ? 'W' : undefined,
                  sub: snap
                    ? [
                      t('todayShort'), ` ${(Number(snap.todayKwh) || 0).toFixed(3)} kWh · ¥${localToday.toFixed(2)}`,
                      Number(snap.totalKwh) > 0
                        ? ` · ${t('cumulative')} ${(Number(snap.totalKwh) || 0).toFixed(3)} kWh`
                        : '',
                    ].join('')
                    : '—',
                  accent: WARN,
                  last: true,
                }),
                settings
                  ? h('div', {
                    style: {
                      fontSize: 11, opacity: 0.55, marginTop: 12,
                      lineHeight: 1.55, borderTop: DIVIDER, paddingTop: 10,
                    },
                  }, t('powerModelNote', {
                    idle: settings.idlePowerW,
                    max: settings.maxPowerW,
                    rate: settings.ratePerKwh,
                  }))
                  : null,
              ),
              h(TokenLedgerCard, { key: 'tokens', snap, t }),
            ),

            // ---- settings ----
            h(SectionCard, {
              key: 'settings',
              title: t('settingsTitle'),
              right: t('settingsHint'),
            },
              h('div', {
                style: {
                  display: 'flex', flexWrap: 'wrap', gap: 16,
                  alignItems: 'flex-end',
                },
              },
                form ? h('div', { style: FIELD },
                  h('div', { style: FIELD_LABEL }, t('rateLabel')),
                  h('input', {
                    style: INPUT,
                    value: form.rate,
                    inputMode: 'decimal',
                    onChange: (e) => setForm(Object.assign({}, form, { rate: e.target.value })),
                  }),
                ) : null,
                form ? h('div', { style: FIELD },
                  h('div', { style: FIELD_LABEL }, t('idleLabel')),
                  h('input', {
                    style: INPUT,
                    value: form.idle,
                    inputMode: 'numeric',
                    onChange: (e) => setForm(Object.assign({}, form, { idle: e.target.value })),
                  }),
                ) : null,
                form ? h('div', { style: FIELD },
                  h('div', { style: FIELD_LABEL }, t('maxLabel')),
                  h('input', {
                    style: INPUT,
                    value: form.max,
                    inputMode: 'numeric',
                    onChange: (e) => setForm(Object.assign({}, form, { max: e.target.value })),
                  }),
                ) : null,
                h('button', { style: BUTTON, onClick: save, disabled: !form }, t('save')),
              ),
              h('div', {
                style: {
                  display: 'flex', gap: 14, alignItems: 'center',
                  flexWrap: 'wrap', marginTop: 14,
                },
              },
                h('button', { style: DANGER_BUTTON, onClick: reset }, t('reset')),
                saveMsg
                  ? h('span', { style: { fontSize: 12, color: SUCCESS } }, saveMsg)
                  : null,
                saveError
                  ? h('span', { style: { fontSize: 12, color: ERROR } }, saveError)
                  : null,
              ),
            ),
          );
        }

        ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
          name: 'sidebar.panellist',
          id: PANEL_ID,
          order: 10,
          label: () => t('panel'),
          locale: NS,
        }, BoltIcon));

        ctx.slots.inject('main', () => ctx.slots.register({
          name: 'main',
          key: PANEL_ID,
          locale: NS,
        }, PowerPanel));
      },
    };
  },
});