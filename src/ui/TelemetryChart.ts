import { NET_SAFE_SPIN_DEG_S } from '../sim/constants';
import type { TelemetrySample } from '../sim/types';

/**
 * Lightweight, high-DPI HTML5 Canvas Flight-Dynamics Strip Chart.
 * Renders 3 synchronized time-series bands from the simulation's history buffer:
 *   1. Apogee & Perigee altitude (km) with 120 km thermal re-entry interface
 *   2. Target 6-DOF spin rate (deg/s) with 2 deg/s safe net-capture threshold
 *   3. Swarm Tsiolkovsky propellant remaining (%)
 */
export class TelemetryChart {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private width = 248;
  private height = 118;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Could not acquire 2D context for telemetry chart');
    this.ctx = ctx;
    this.resize();
  }

  public resize(): void {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = this.canvas.getBoundingClientRect();
    this.width = Math.max(220, Math.round(rect.width || 248));
    this.height = Math.max(108, Math.round(rect.height || 118));
    this.canvas.width = Math.round(this.width * dpr);
    this.canvas.height = Math.round(this.height * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  public render(samples: TelemetrySample[]): void {
    const ctx = this.ctx;
    const w = this.width;
    const h = this.height;

    ctx.clearRect(0, 0, w, h);

    // Subtle dark instrument backdrop
    ctx.fillStyle = 'rgba(6, 10, 18, 0.72)';
    ctx.fillRect(0, 0, w, h);

    const padX = 4;
    const plotW = w - padX * 2;

    // 3 stacked horizontal instrument bands
    const band1 = { top: 4, h: 42 }; // Apogee / Perigee km
    const band2 = { top: 50, h: 30 }; // Spin deg/s
    const band3 = { top: 84, h: 30 }; // Propellant %

    // Band separators
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, band2.top - 2);
    ctx.lineTo(w, band2.top - 2);
    ctx.moveTo(0, band3.top - 2);
    ctx.lineTo(w, band3.top - 2);
    ctx.stroke();

    if (samples.length === 0) return;

    const latest = samples[samples.length - 1];
    const count = samples.length;
    const xAt = (idx: number) =>
      count <= 1 ? padX + plotW : padX + (idx / Math.max(1, count - 1)) * plotW;

    // ── BAND 1: Apogee & Perigee Altitude (km) ──
    let maxAlt = 900;
    for (const s of samples) {
      if (s.apogeeKm > maxAlt) maxAlt = Math.min(1800, s.apogeeKm * 1.08);
    }
    const yAlt = (km: number) =>
      band1.top + band1.h - (Math.max(0, Math.min(maxAlt, km)) / maxAlt) * (band1.h - 10);

    // 120 km re-entry interface dashed line
    const y120 = yAlt(120);
    ctx.save();
    ctx.setLineDash([3, 3]);
    ctx.strokeStyle = 'rgba(249, 115, 22, 0.55)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(padX, y120);
    ctx.lineTo(padX + plotW, y120);
    ctx.stroke();
    ctx.restore();

    // Apogee trace (cyan)
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    for (let i = 0; i < count; i++) {
      const x = xAt(i);
      const y = yAlt(samples[i].apogeeKm);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();

    // Perigee trace (amber)
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    for (let i = 0; i < count; i++) {
      const x = xAt(i);
      const y = yAlt(samples[i].perigeeKm);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();

    // Band 1 labels
    ctx.font = '500 8.5px "JetBrains Mono", monospace';
    ctx.fillStyle = '#94a3b8';
    ctx.fillText('ALT (P/A)', padX + 2, band1.top + 8);
    ctx.fillStyle = '#e2e8f0';
    const apoTxt = latest.apogeeKm >= 1790 ? 'ESC' : `${Math.round(latest.apogeeKm)}`;
    const altLabel = `${Math.round(latest.perigeeKm)}/${apoTxt} km`;
    ctx.fillText(altLabel, w - padX - ctx.measureText(altLabel).width - 2, band1.top + 8);

    // ── BAND 2: Target Spin Rate ω (deg/s) ──
    let maxSpin = 18;
    for (const s of samples) {
      if (s.spinDegS > maxSpin) maxSpin = Math.min(40, s.spinDegS * 1.15);
    }
    const ySpin = (degS: number) =>
      band2.top + band2.h - (Math.max(0, Math.min(maxSpin, degS)) / maxSpin) * (band2.h - 9);

    // 2 deg/s safe net-capture line
    const ySafeSpin = ySpin(NET_SAFE_SPIN_DEG_S);
    ctx.save();
    ctx.setLineDash([2, 3]);
    ctx.strokeStyle = 'rgba(52, 211, 153, 0.55)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(padX, ySafeSpin);
    ctx.lineTo(padX + plotW, ySafeSpin);
    ctx.stroke();
    ctx.restore();

    // Spin trace (yellow)
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    for (let i = 0; i < count; i++) {
      const x = xAt(i);
      const y = ySpin(samples[i].spinDegS);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();

    ctx.fillStyle = '#94a3b8';
    ctx.fillText('SPIN ω', padX + 2, band2.top + 8);
    ctx.fillStyle = latest.spinDegS <= NET_SAFE_SPIN_DEG_S ? '#34d399' : '#facc15';
    const spinLabel = `${latest.spinDegS.toFixed(1)} °/s`;
    ctx.fillText(spinLabel, w - padX - ctx.measureText(spinLabel).width - 2, band2.top + 8);

    // ── BAND 3: Swarm Propellant Remaining (%) ──
    const yProp = (pct: number) =>
      band3.top + band3.h - (Math.max(0, Math.min(100, pct)) / 100) * (band3.h - 9);

    const propColor =
      latest.propPct <= 15 ? '#ef4444' : latest.propPct <= 38 ? '#f59e0b' : '#34d399';

    // Area fill under propellant curve
    ctx.fillStyle =
      latest.propPct <= 15
        ? 'rgba(239, 68, 68, 0.14)'
        : latest.propPct <= 38
          ? 'rgba(245, 158, 11, 0.12)'
          : 'rgba(52, 211, 153, 0.12)';
    ctx.beginPath();
    ctx.moveTo(xAt(0), band3.top + band3.h);
    for (let i = 0; i < count; i++) {
      ctx.lineTo(xAt(i), yProp(samples[i].propPct));
    }
    ctx.lineTo(xAt(count - 1), band3.top + band3.h);
    ctx.closePath();
    ctx.fill();

    // Propellant trace
    ctx.strokeStyle = propColor;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (let i = 0; i < count; i++) {
      const x = xAt(i);
      const y = yProp(samples[i].propPct);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();

    ctx.fillStyle = '#94a3b8';
    ctx.fillText('PROP TANK', padX + 2, band3.top + 8);
    ctx.fillStyle = propColor;
    const propLabel = latest.propPct <= 0.05 ? 'EMPTY' : `${Math.round(latest.propPct)}%`;
    ctx.fillText(propLabel, w - padX - ctx.measureText(propLabel).width - 2, band3.top + 8);
  }
}
