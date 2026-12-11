// power-monitor host plugin.
//
// Samples total CPU utilization on Windows through a persistent PowerShell
// loop (Win32_PerfFormattedData_PerfOS_Processor, '_Total'), estimates CPU
// power draw with a linear idle→max model, reads measured GPU power draw and
// temperature via nvidia-smi when available, integrates total energy (kWh)
// over time, and exposes snapshot/settings/reset routes to the web GUI.
// The sampler pace adapts (Strata-style): fast while the GUI is watching,
// slow when nobody is. Energy integration survives sleep/stall gaps (capped)
// and transient GPU read failures (last reading held briefly).
// State persists under <DSH_HOME|~/.dsh>/power-monitor/state.json.

import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export const inject = ['webServer'];

// Adaptive sampling pace: fast while the GUI is watching (any snapshot poll),
// slow when nobody is. Sampling never stops — the energy counter must run
// continuously — it only moves between the two tiers.
const SAMPLE_FAST_MS = 3000;
const SAMPLE_SLOW_MS = 10000;
const WATCH_MS = 25000; // how long a snapshot poll keeps the fast pace alive
const MAX_HISTORY = 240;
const MAX_GAP_MS = 30000; // sleep/stall guard: integrate gaps up to this cap, never drop them
const GPU_HOLD_MS = 30000; // reuse the last GPU reading this long after a failed read
const SAVE_INTERVAL_MS = 30000;
const MAX_RESTARTS_PER_WINDOW = 5;
const RESTART_WINDOW_MS = 120000;

const DEFAULTS = { ratePerKwh: 0.617, idlePowerW: 15, maxPowerW: 200 };

// DeepSeek API list prices in CNY per million tokens, used to estimate what
// the same token volume would cost if served by the DeepSeek API instead of
// running locally. Prices are for the deepseek-flash model at the peak tier;
// the off-peak (idle) tier is half of peak. Cache-hit tokens are billed at
// the discounted rate; cache-write tokens are treated as uncached input.
// Source: https://api-docs.deepseek.com/zh-cn/quick_start/pricing
const API_PRICE = {
  model: 'deepseek-flash',
  tier: 'peak',
  missPerM: 2, // uncached input tokens
  hitPerM: 0.04, // cache-hit input tokens
  outputPerM: 8, // output tokens
};

function stateDir() {
  const home = process.env.DSH_HOME || path.join(os.homedir(), '.dsh');
  return path.join(home, 'power-monitor');
}

function stateFile() {
  return path.join(stateDir(), 'state.json');
}

function todayKey(now = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}`;
}

function numOr(value, fallback, min, max) {
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(Math.max(n, min), max);
}

function round(value, decimals) {
  const f = 10 ** decimals;
  return Math.round(value * f) / f;
}

// Resets the per-day buckets when the calendar day changes. Called from both
// the energy integrator and the token accounting path, so whichever arrives
// first after midnight performs the rollover.
function ensureToday(state) {
  const key = todayKey();
  if (state.todayDate !== key) {
    state.todayDate = key;
    state.todayKwh = 0;
    state.gpuTodayKwh = 0;
    state.tokInputToday = 0;
    state.tokOutputToday = 0;
    state.tokCacheReadToday = 0;
    state.tokCacheWriteToday = 0;
  }
}

function tokenCount(value) {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
}

// CNY cost of one token bucket set at DeepSeek API list prices.
function apiCostFor(input, output, cacheRead, cacheWrite) {
  return ((input + cacheWrite) * API_PRICE.missPerM
    + cacheRead * API_PRICE.hitPerM
    + output * API_PRICE.outputPerM) / 1e6;
}

function loadState() {
  let raw = {};
  try {
    raw = JSON.parse(fs.readFileSync(stateFile(), 'utf8')) ?? {};
  } catch {
    raw = {};
  }
  const settings = raw.settings && typeof raw.settings === 'object' ? raw.settings : {};
  const state = {
    ratePerKwh: numOr(settings.ratePerKwh, DEFAULTS.ratePerKwh, 0.01, 100),
    idlePowerW: numOr(settings.idlePowerW, DEFAULTS.idlePowerW, 0, 500),
    maxPowerW: numOr(settings.maxPowerW, DEFAULTS.maxPowerW, 1, 3000),
    totalKwh: numOr(raw.totalKwh, 0, 0, 1e9),
    todayKwh: numOr(raw.todayKwh, 0, 0, 1e9),
    gpuTotalKwh: numOr(raw.gpuTotalKwh, 0, 0, 1e9),
    gpuTodayKwh: numOr(raw.gpuTodayKwh, 0, 0, 1e9),
    tokInputTotal: numOr(raw.tokInputTotal, 0, 0, 1e12),
    tokOutputTotal: numOr(raw.tokOutputTotal, 0, 0, 1e12),
    tokCacheReadTotal: numOr(raw.tokCacheReadTotal, 0, 0, 1e12),
    tokCacheWriteTotal: numOr(raw.tokCacheWriteTotal, 0, 0, 1e12),
    tokInputToday: numOr(raw.tokInputToday, 0, 0, 1e12),
    tokOutputToday: numOr(raw.tokOutputToday, 0, 0, 1e12),
    tokCacheReadToday: numOr(raw.tokCacheReadToday, 0, 0, 1e12),
    tokCacheWriteToday: numOr(raw.tokCacheWriteToday, 0, 0, 1e12),
    todayDate: typeof raw.todayDate === 'string' ? raw.todayDate : '',
    startedAt: numOr(raw.startedAt, Date.now(), 0, Date.now()),
  };
  if (state.maxPowerW < state.idlePowerW) state.maxPowerW = state.idlePowerW + 1;
  ensureToday(state);
  return state;
}

function saveState(state) {
  try {
    fs.mkdirSync(stateDir(), { recursive: true });
    const file = stateFile();
    const tmp = `${file}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(state, null, 2));
    fs.renameSync(tmp, file);
  } catch (error) {
    console.error('[power-monitor] failed to save state:', error?.message ?? error);
  }
}

// PowerShell sampler: every `intervalMs` emits (in order)
//   "GPU <watts> [pct] [tempC]" — measured GPU power draw summed over all
//                          NVIDIA GPUs, plus utilization and temperature when
//                          readable ("GPU na" if the read failed, "GPU none"
//                          if nvidia-smi is unavailable)
//   "CPU <percent>"      — total CPU utilization (invariant culture)
//   "ERR <message>"      — if the CPU sample itself failed
// The GPU line precedes the CPU line so the CPU-triggered energy integration
// sees a same-cycle GPU reading.
function buildSamplerScript(intervalMs) {
  return [
  "$ErrorActionPreference = 'Stop'",
  '$smi = Get-Command nvidia-smi -ErrorAction SilentlyContinue',
  'while ($true) {',
  '  if ($smi) {',
  '    try {',
  '      $out = & $smi.Source --query-gpu=power.draw,utilization.gpu,temperature.gpu --format=csv,noheader,nounits',
  '      $wsum = 0.0; $wok = $false; $psum = 0.0; $un = 0; $tsum = 0.0; $tn = 0',
  '      foreach ($l in $out) {',
  '        $parts = "$l".Split(",")',
  '        $wt = $parts[0].Trim()',
  '        if ($wt -and $wt.IndexOf("[") -lt 0) {',
  '          $d = 0.0',
  '          if ([double]::TryParse($wt, [System.Globalization.NumberStyles]::Float, [System.Globalization.CultureInfo]::InvariantCulture, [ref]$d)) { $wsum += $d; $wok = $true }',
  '        }',
  '        if ($parts.Length -ge 2) {',
  '          $pt = "$($parts[1])".Trim()',
  '          if ($pt -and $pt.IndexOf("[") -lt 0) {',
  '            $d = 0.0',
  '            if ([double]::TryParse($pt, [System.Globalization.NumberStyles]::Float, [System.Globalization.CultureInfo]::InvariantCulture, [ref]$d)) { $psum += $d; $un += 1 }',
  '          }',
  '        }',
  '        if ($parts.Length -ge 3) {',
  '          $tt = "$($parts[2])".Trim()',
  '          if ($tt -and $tt.IndexOf("[") -lt 0) {',
  '            $d = 0.0',
  '            if ([double]::TryParse($tt, [System.Globalization.NumberStyles]::Float, [System.Globalization.CultureInfo]::InvariantCulture, [ref]$d)) { $tsum += $d; $tn += 1 }',
  '          }',
  '        }',
  '      }',
  '      if ($wok) {',
  "        $line = 'GPU ' + $wsum.ToString('0.0', [System.Globalization.CultureInfo]::InvariantCulture)",
  "        if ($un -gt 0) { $line += ' ' + ($psum / $un).ToString('0', [System.Globalization.CultureInfo]::InvariantCulture) }",
  "        if ($tn -gt 0) { $line += ' ' + ($tsum / $tn).ToString('0', [System.Globalization.CultureInfo]::InvariantCulture) }",
  '        [Console]::Out.WriteLine($line)',
  '      } else {',
  "        [Console]::Out.WriteLine('GPU na')",
  '      }',
  '    } catch {',
  "      [Console]::Out.WriteLine('GPU na')",
  '    }',
  '  } else {',
  "    [Console]::Out.WriteLine('GPU none')",
  '  }',
  '  try {',
  `    $c = Get-CimInstance -ClassName Win32_PerfFormattedData_PerfOS_Processor -Filter "Name='_Total'" -ErrorAction Stop`,
  '    $v = $c.PercentProcessorTime',
  '    if ($null -eq $v) { $v = 0 }',
  "    [Console]::Out.WriteLine('CPU ' + ([double]$v).ToString([System.Globalization.CultureInfo]::InvariantCulture))",
  '  } catch {',
  "    [Console]::Out.WriteLine('ERR ' + $_.Exception.Message)",
  '  }',
  `  Start-Sleep -Milliseconds ${intervalMs}`,
  '}',
  ].join('\n');
}

function parseSampleLine(line) {
  if (line.startsWith('GPU ')) {
    const rest = line.slice(4).trim();
    if (rest === 'none') return { kind: 'gpu', value: null, pct: null, tempC: null, supported: false };
    if (rest === 'na') return { kind: 'gpu', value: null, pct: null, tempC: null, supported: true };
    const parts = rest.split(/\s+/);
    const watts = Number(parts[0]);
    if (!Number.isFinite(watts) || watts < 0 || watts > 5000) return null;
    const pct = parts.length > 1 ? Number(parts[1]) : null;
    const tempC = parts.length > 2 ? Number(parts[2]) : null;
    return {
      kind: 'gpu',
      value: watts,
      pct: Number.isFinite(pct) && pct >= 0 && pct <= 100 ? pct : null,
      tempC: Number.isFinite(tempC) && tempC >= 0 && tempC <= 150 ? tempC : null,
      supported: true,
    };
  }
  if (line.startsWith('CPU ')) {
    const value = Number(line.slice(4).trim());
    return Number.isFinite(value) ? { kind: 'cpu', value } : null;
  }
  if (line.startsWith('ERR ')) return { kind: 'err', message: line.slice(4).trim() };
  return null;
}

export function apply(ctx) {
  const state = loadState();
  const history = []; // { t, cpu, gpu, w } newest last; w = estimated CPU W + measured GPU W
  let cpuPct = null;
  let gpuW = null; // measured GPU power draw in watts; null while unreadable
  let gpuPct = null; // measured GPU utilization in percent; null while unreadable
  let gpuTempC = null; // measured GPU temperature in °C; null while unreadable
  let lastGpuW = null; // last successful GPU reading; held briefly after a failed read
  let lastGpuAt = 0; // when lastGpuW was sampled
  let gpuSupported = true; // set to false once the sampler reports nvidia-smi absent
  let lastSampleAt = 0;
  let samplerStatus = process.platform === 'win32' ? 'starting' : 'unsupported';
  let samplerError = null;
  let child = null;
  let skipFirstCpuSample = false;
  let restartTimer = null;
  let restartCount = 0;
  let restartWindowStart = 0;
  let watchedUntil = 0; // the GUI counts as watching until this timestamp
  let childIntervalMs = 0; // pace the live sampler child was started with
  let killingForPace = false; // true while killing the child for a deliberate pace change
  let paceTimer = null;
  let dirty = false;
  let disposed = false;

  function powerWFor(cpu) {
    if (cpu == null) return null;
    const clamped = Math.min(Math.max(cpu, 0), 100);
    return state.idlePowerW + ((state.maxPowerW - state.idlePowerW) * clamped) / 100;
  }

  // GPU draw attributed to this sample: the live reading, or — while a read
  // is failing — the last good reading held for at most GPU_HOLD_MS (a
  // failed read must not silently count as 0 W). Beyond the hold window it
  // degrades to 0 rather than inventing a stale value forever.
  function gpuDrawFor(now) {
    if (gpuW != null) return gpuW;
    if (lastGpuW != null && now - lastGpuAt <= GPU_HOLD_MS) return lastGpuW;
    return null;
  }

  function integrate(now, cpu) {
    const gpuDraw = gpuDrawFor(now);
    if (lastSampleAt > 0) {
      const gap = now - lastSampleAt;
      // Long gaps (sleep, sampler stalls) are integrated up to MAX_GAP_MS
      // instead of being dropped: the machine still consumed energy during
      // the gap, and a bounded estimate beats silently losing the window.
      if (gap > 0) {
        const dt = Math.min(gap, MAX_GAP_MS);
        const cpuW = powerWFor(cpu) ?? state.idlePowerW;
        const kwh = ((cpuW + (gpuDraw ?? 0)) * dt) / 1000 / 3600000;
        state.totalKwh += kwh;
        ensureToday(state);
        state.todayKwh += kwh;
        if (gpuDraw != null) {
          const gpuKwh = (gpuDraw * dt) / 1000 / 3600000;
          state.gpuTotalKwh += gpuKwh;
          state.gpuTodayKwh += gpuKwh;
        }
        dirty = true;
      }
    }
    cpuPct = cpu;
    lastSampleAt = now;
    const cpuW = powerWFor(cpu);
    if (cpuW != null) {
      history.push({
        t: now,
        cpu: round(cpu, 1),
        gpu: gpuW == null ? null : round(gpuW, 1),
        w: round(cpuW + (gpuDraw ?? 0), 1),
      });
      if (history.length > MAX_HISTORY) history.splice(0, history.length - MAX_HISTORY);
    }
  }

  function handleLine(line) {
    const sample = parseSampleLine(line);
    if (!sample) return;
    if (sample.kind === 'gpu') {
      if (sample.supported === false) {
        gpuSupported = false;
        gpuW = null;
        gpuPct = null;
        gpuTempC = null;
        lastGpuW = null;
        lastGpuAt = 0;
        return;
      }
      gpuSupported = true;
      gpuW = sample.value;
      gpuPct = sample.pct;
      gpuTempC = sample.tempC;
      if (sample.value != null) {
        lastGpuW = sample.value;
        lastGpuAt = Date.now();
      }
      return;
    }
    if (sample.kind === 'cpu') {
      samplerStatus = 'running';
      samplerError = null;
      restartCount = 0;
      // The first sample from a freshly-started WMI formatted-counter class is
      // unreliable (often 0 or 100); discard it and use the next one.
      if (skipFirstCpuSample) {
        skipFirstCpuSample = false;
        return;
      }
      integrate(Date.now(), sample.value);
    } else {
      // The loop is still alive; WMI itself failed for this sample.
      samplerError = sample.message;
    }
  }

  function desiredPaceMs() {
    return Date.now() < watchedUntil ? SAMPLE_FAST_MS : SAMPLE_SLOW_MS;
  }

  // Restart the sampler only when its pace no longer matches the desired
  // one. This is a deliberate restart, not a crash: the exit handler
  // respawns immediately and the crash-restart budget is untouched.
  function ensureSamplerPace() {
    if (disposed || process.platform !== 'win32') return;
    if (!child || killingForPace) return;
    if (childIntervalMs === desiredPaceMs()) return;
    killingForPace = true;
    try {
      child.kill();
    } catch { /* the exit handler respawns at the new pace */ }
  }

  function spawnSampler() {
    if (disposed || process.platform !== 'win32') return;
    const intervalMs = desiredPaceMs();
    let proc;
    try {
      proc = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', buildSamplerScript(intervalMs)], {
        windowsHide: true,
        stdio: ['ignore', 'pipe', 'pipe'],
      });
    } catch (error) {
      samplerStatus = 'error';
      samplerError = error?.message ?? String(error);
      scheduleRestart();
      return;
    }
    child = proc;
    childIntervalMs = intervalMs;
    skipFirstCpuSample = true;
    let buffer = '';
    let stderrTail = '';
    proc.stderr.setEncoding('utf8');
    proc.stderr.on('data', (chunk) => {
      stderrTail = (stderrTail + chunk).slice(-400);
    });
    proc.stdout.setEncoding('utf8');
    proc.stdout.on('data', (chunk) => {
      buffer += chunk;
      let index;
      while ((index = buffer.indexOf('\n')) >= 0) {
        const line = buffer.slice(0, index).trim();
        buffer = buffer.slice(index + 1);
        if (line) handleLine(line);
      }
    });
    proc.on('error', (error) => {
      if (child === proc) child = null;
      samplerStatus = 'error';
      samplerError = error?.message ?? String(error);
      scheduleRestart();
    });
    proc.on('exit', () => {
      if (child === proc) child = null;
      if (disposed) return;
      if (killingForPace) {
        // Deliberate pace change: respawn at the new pace immediately,
        // without touching the crash-restart budget or the error status.
        killingForPace = false;
        spawnSampler();
        return;
      }
      samplerStatus = 'stopped';
      if (stderrTail.trim()) {
        samplerError = `sampler exited: ${stderrTail.trim().split(/\r?\n/).filter(Boolean).slice(-2).join(' | ')}`;
      }
      scheduleRestart();
    });
  }

  function scheduleRestart() {
    if (disposed || restartTimer) return;
    const now = Date.now();
    if (now - restartWindowStart > RESTART_WINDOW_MS) {
      restartWindowStart = now;
      restartCount = 0;
    }
    restartCount += 1;
    if (restartCount > MAX_RESTARTS_PER_WINDOW) {
      samplerStatus = 'error';
      if (!samplerError) samplerError = 'sampler exited repeatedly';
      return;
    }
    samplerStatus = 'starting';
    restartTimer = setTimeout(() => {
      restartTimer = null;
      spawnSampler();
    }, Math.min(30000, 2000 * restartCount));
  }

  function snapshot() {
    const cpuW = cpuPct == null ? null : powerWFor(cpuPct);
    const totalW = cpuW == null && gpuW == null ? null : (cpuW ?? 0) + (gpuW ?? 0);
    return {
      ok: true,
      platform: process.platform,
      sampler: samplerStatus,
      error: samplerError,
      cpuPct: cpuPct == null ? null : round(cpuPct, 1),
      cpuW: cpuW == null ? null : round(cpuW, 1),
      gpuSupported,
      gpuW: gpuSupported && gpuW != null ? round(gpuW, 1) : null,
      gpuPct: gpuSupported && gpuPct != null ? round(gpuPct, 0) : null,
      gpuTempC: gpuSupported && gpuTempC != null ? round(gpuTempC, 0) : null,
      powerW: totalW == null ? null : round(totalW, 1),
      settings: {
        ratePerKwh: state.ratePerKwh,
        idlePowerW: state.idlePowerW,
        maxPowerW: state.maxPowerW,
      },
      todayDate: state.todayDate,
      todayKwh: round(state.todayKwh, 6),
      totalKwh: round(state.totalKwh, 6),
      gpuTodayKwh: round(state.gpuTodayKwh, 6),
      gpuTotalKwh: round(state.gpuTotalKwh, 6),
      todayCost: round(state.todayKwh * state.ratePerKwh, 4),
      totalCost: round(state.totalKwh * state.ratePerKwh, 4),
      tokens: {
        today: {
          input: state.tokInputToday,
          output: state.tokOutputToday,
          cacheRead: state.tokCacheReadToday,
          cacheWrite: state.tokCacheWriteToday,
        },
        total: {
          input: state.tokInputTotal,
          output: state.tokOutputTotal,
          cacheRead: state.tokCacheReadTotal,
          cacheWrite: state.tokCacheWriteTotal,
        },
        apiCostToday: round(apiCostFor(state.tokInputToday, state.tokOutputToday, state.tokCacheReadToday, state.tokCacheWriteToday), 4),
        apiCostTotal: round(apiCostFor(state.tokInputTotal, state.tokOutputTotal, state.tokCacheReadTotal, state.tokCacheWriteTotal), 4),
        price: API_PRICE,
      },
      startedAt: state.startedAt,
      updatedAt: Date.now(),
      history,
    };
  }

  function sendJson(res, status, value) {
    const body = JSON.stringify(value);
    res.writeHead(status, {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'Content-Length': Buffer.byteLength(body),
    });
    res.end(body);
  }

  function readJsonBody(req, limit = 4096) {
    return new Promise((resolve, reject) => {
      let size = 0;
      const chunks = [];
      req.on('data', (chunk) => {
        size += chunk.length;
        if (size > limit) {
          reject(new Error('request body too large'));
          req.destroy();
          return;
        }
        chunks.push(chunk);
      });
      req.on('end', () => {
        if (chunks.length === 0) {
          resolve({});
          return;
        }
        try {
          resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
        } catch {
          reject(new Error('invalid JSON'));
        }
      });
      req.on('error', reject);
    });
  }

  ctx.effect(() => {
    const disposers = [];

    disposers.push(ctx.webServer.register({
      kind: 'exact',
      path: '/power-monitor/api/snapshot',
      handler: (req, res) => {
        if (req.method !== 'GET') {
          sendJson(res, 405, { ok: false, error: 'method not allowed' });
          return;
        }
        // A snapshot poll means the GUI is watching: keep the fast pace
        // alive for WATCH_MS after each poll (Strata-style watch signal).
        watchedUntil = Date.now() + WATCH_MS;
        ensureSamplerPace();
        sendJson(res, 200, snapshot());
      },
    }));

    disposers.push(ctx.webServer.register({
      kind: 'exact',
      path: '/power-monitor/api/settings',
      handler: (req, res) => {
        if (req.method !== 'POST') {
          sendJson(res, 405, { ok: false, error: 'method not allowed' });
          return;
        }
        readJsonBody(req)
          .then((body) => {
            if (!body || typeof body !== 'object') throw new Error('invalid body');
            let error = null;
            const next = {
              ratePerKwh: state.ratePerKwh,
              idlePowerW: state.idlePowerW,
              maxPowerW: state.maxPowerW,
            };
            if (body.ratePerKwh !== undefined) {
              const v = Number(body.ratePerKwh);
              if (!Number.isFinite(v) || v <= 0 || v > 100) error = 'ratePerKwh must be a number in (0, 100]';
              else next.ratePerKwh = v;
            }
            if (!error && body.idlePowerW !== undefined) {
              const v = Number(body.idlePowerW);
              if (!Number.isFinite(v) || v < 0 || v > 500) error = 'idlePowerW must be a number in [0, 500]';
              else next.idlePowerW = v;
            }
            if (!error && body.maxPowerW !== undefined) {
              const v = Number(body.maxPowerW);
              if (!Number.isFinite(v) || v < 1 || v > 3000) error = 'maxPowerW must be a number in [1, 3000]';
              else next.maxPowerW = v;
            }
            if (error) {
              sendJson(res, 400, { ok: false, error });
              return;
            }
            if (next.maxPowerW < next.idlePowerW) next.maxPowerW = next.idlePowerW + 1;
            state.ratePerKwh = next.ratePerKwh;
            state.idlePowerW = next.idlePowerW;
            state.maxPowerW = next.maxPowerW;
            dirty = true;
            saveState(state);
            sendJson(res, 200, snapshot());
          })
          .catch((err) => sendJson(res, 400, { ok: false, error: err?.message ?? 'invalid request' }));
      },
    }));

    disposers.push(ctx.webServer.register({
      kind: 'exact',
      path: '/power-monitor/api/reset',
      handler: (req, res) => {
        if (req.method !== 'POST') {
          sendJson(res, 405, { ok: false, error: 'method not allowed' });
          return;
        }
        state.todayKwh = 0;
        state.totalKwh = 0;
        state.gpuTodayKwh = 0;
        state.gpuTotalKwh = 0;
        state.todayDate = todayKey();
        saveState(state);
        sendJson(res, 200, snapshot());
      },
    }));

    // Token accounting: fold the usage reported by finalized assistant
    // messages into the token counters. Same subscription pattern as the
    // session persistence backend. Only live events are delivered here (no
    // log replay), so counters accumulate usage produced while this plugin
    // is loaded; totals persist across restarts via state.json.
    const offSessionEvent = ctx.on('session/event', (_session, event) => {
      if (disposed) return;
      try {
        if (!event || event.type !== 'assistant/message') return;
        const usage = event.data && typeof event.data === 'object' ? event.data.usage : null;
        if (!usage || typeof usage !== 'object') return;
        const input = tokenCount(usage.inputTokens);
        const output = tokenCount(usage.outputTokens);
        const cacheRead = tokenCount(usage.cacheReadTokens);
        const cacheWrite = tokenCount(usage.cacheWriteTokens);
        if (input + output + cacheRead + cacheWrite === 0) return;
        ensureToday(state);
        state.tokInputTotal += input;
        state.tokOutputTotal += output;
        state.tokCacheReadTotal += cacheRead;
        state.tokCacheWriteTotal += cacheWrite;
        state.tokInputToday += input;
        state.tokOutputToday += output;
        state.tokCacheReadToday += cacheRead;
        state.tokCacheWriteToday += cacheWrite;
        dirty = true;
      } catch { /* never break the session event pipeline */ }
    });
    disposers.push(offSessionEvent);

    spawnSampler();
    const saveTimer = setInterval(() => {
      if (dirty) {
        dirty = false;
        saveState(state);
      }
    }, SAVE_INTERVAL_MS);
    // Periodically reconcile the sampler pace with the watch signal, and
    // recover if a pace-change kill never produced an exit event.
    paceTimer = setInterval(() => {
      if (killingForPace && !child) killingForPace = false;
      ensureSamplerPace();
    }, 5000);

    return () => {
      disposed = true;
      clearInterval(saveTimer);
      if (paceTimer) {
        clearInterval(paceTimer);
        paceTimer = null;
      }
      if (restartTimer) {
        clearTimeout(restartTimer);
        restartTimer = null;
      }
      if (child) {
        try { child.kill(); } catch { /* already gone */ }
        child = null;
      }
      for (const dispose of disposers) {
        try { dispose(); } catch { /* already gone */ }
      }
      saveState(state);
    };
  }, 'power-monitor: sampler, state, routes, token usage');
}
