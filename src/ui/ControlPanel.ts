import {
  NET_SAFE_REL_SPEED_MS,
  SAFE_BURNUP_DIAMETER_CM,
  TRAJECTORY_COLORS,
} from '../sim/constants';
import type { OrbitalSimulation } from '../sim/physics';
import { SCENARIO_PRESETS } from '../sim/presets';
import type {
  CameraMode,
  DisposalMode,
  SimTelemetry,
  TrajectoryConfig,
  VisualConfig,
} from '../sim/types';

export interface UIActions {
  onSelectPreset: (presetId: string) => void;
  onSetDisposalMode: (mode: DisposalMode) => void;
  onTogglePlay: () => void;
  onReset: () => void;
  onToggleSwarm: () => void;
  onManualPulse: () => void;
  onSetTimeScale: (scale: number) => void;
  onSetCameraMode: (mode: CameraMode) => void;
  onTrajectoriesChanged: () => void;
  onVisualsChanged: () => void;
}

export class ControlPanel {
  private sim: OrbitalSimulation;
  private visuals: VisualConfig;
  private actions: UIActions;
  private activePresetId = SCENARIO_PRESETS[0].id;
  private selectedTrajId = '';
  private isPaused = false;
  private timeScale = 1;
  private cameraMode: CameraMode = 'global';
  private drawerCollapsed = false;

  // Cached HUD DOM nodes for 20Hz live telemetry updates
  private elActive = document.getElementById('tel-active')!;
  private elSpeed = document.getElementById('tel-speed')!;
  private elSpread = document.getElementById('tel-spread')!;
  private elPasses = document.getElementById('tel-passes')!;
  private elSwarmDv = document.getElementById('tel-swarm-dv')!;
  private elSavings = document.getElementById('tel-savings')!;

  private elStatusBanner = document.getElementById('status-banner')!;
  private elStatusText = document.getElementById('status-text')!;
  private elStrategyMeter = document.getElementById('strategy-meter')!;

  private elTallyOrbit = document.getElementById('tally-orbit')!;
  private elTallyCaptured = document.getElementById('tally-captured')!;
  private elTallyBurned = document.getElementById('tally-burned')!;
  private elTallyImpact = document.getElementById('tally-impact')!;
  private elTallySolar = document.getElementById('tally-solar')!;

  private elPanelSwarm = document.getElementById('panel-swarm')!;
  private elPanelDebris = document.getElementById('panel-debris')!;
  private elPanelView = document.getElementById('panel-view')!;

  private elBtnPlay = document.getElementById('btn-play-pause')!;
  private elBtnSwarm = document.getElementById('btn-swarm-engage')!;

  private lastMeterMode: DisposalMode | null = null;

  constructor(sim: OrbitalSimulation, visuals: VisualConfig, actions: UIActions) {
    this.sim = sim;
    this.visuals = visuals;
    this.actions = actions;
    this.selectedTrajId = sim.trajectories[0]?.id ?? '';

    this.initStaticBindings();
    this.renderScenarioList();
    this.renderAllInspectorPanels();
    this.syncModeButtons();
  }

  private initStaticBindings(): void {
    // Disposal strategy buttons
    document.querySelectorAll<HTMLButtonElement>('#disposal-mode-grid .mode-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const mode = btn.dataset.mode as DisposalMode;
        this.actions.onSetDisposalMode(mode);
        this.syncModeButtons();
        this.renderSwarmTab();
      });
    });

    // Inspector tabs
    document.querySelectorAll<HTMLButtonElement>('.tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tab = btn.dataset.tab!;
        document.querySelectorAll('.tab-btn').forEach((b) => {
          const active = b === btn;
          b.classList.toggle('active', active);
          b.setAttribute('aria-selected', String(active));
        });
        document.querySelectorAll('.tab-panel').forEach((p) => {
          p.classList.toggle('active', p.id === `panel-${tab}`);
        });
      });
    });

    // Drawer collapse toggle
    const drawer = document.getElementById('hud-right')!;
    const chevron = document.getElementById('drawer-chevron')!;
    document.getElementById('btn-toggle-drawer')!.addEventListener('click', () => {
      this.drawerCollapsed = !this.drawerCollapsed;
      drawer.classList.toggle('collapsed', this.drawerCollapsed);
      chevron.textContent = this.drawerCollapsed ? '‹' : '›';
    });

    // Bottom playback dock
    this.elBtnPlay.addEventListener('click', () => this.actions.onTogglePlay());
    document.getElementById('btn-reset')!.addEventListener('click', () => this.actions.onReset());
    this.elBtnSwarm.addEventListener('click', () => this.actions.onToggleSwarm());
    document
      .getElementById('btn-manual-pulse')!
      .addEventListener('click', () => this.actions.onManualPulse());

    // Time scale segmented buttons
    document.querySelectorAll<HTMLButtonElement>('#speed-segmented .seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const speed = Number(btn.dataset.speed);
        this.setTimeScaleUI(speed);
        this.actions.onSetTimeScale(speed);
      });
    });

    // Camera segmented buttons
    document.querySelectorAll<HTMLButtonElement>('#camera-segmented .seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const cam = btn.dataset.cam as CameraMode;
        this.setCameraModeUI(cam);
        this.actions.onSetCameraMode(cam);
      });
    });
  }

  private renderScenarioList(): void {
    const container = document.getElementById('scenario-list')!;
    container.innerHTML = '';

    for (const preset of SCENARIO_PRESETS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `scenario-btn${preset.id === this.activePresetId ? ' active' : ''}`;
      btn.id = `preset-${preset.id}`;
      btn.innerHTML = `
        <span class="scenario-name">${preset.name}</span>
        <span class="scenario-desc">${preset.shortDesc}</span>
      `;
      btn.addEventListener('click', () => {
        this.activePresetId = preset.id;
        this.actions.onSelectPreset(preset.id);
        this.selectedTrajId = this.sim.trajectories[0]?.id ?? '';
        this.renderScenarioList();
        this.syncModeButtons();
        this.renderAllInspectorPanels();
      });
      container.appendChild(btn);
    }
  }

  public syncModeButtons(): void {
    const mode = this.sim.swarmConfig.disposalMode;
    document.querySelectorAll<HTMLButtonElement>('#disposal-mode-grid .mode-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.mode === mode);
    });
    this.elBtnSwarm.textContent = this.sim.swarmConfig.enabled ? 'Swarm: ON' : 'Swarm: OFF';
    this.elBtnSwarm.classList.toggle('off', !this.sim.swarmConfig.enabled);
  }

  public setPausedUI(paused: boolean): void {
    this.isPaused = paused;
    this.elBtnPlay.textContent = this.isPaused ? 'Play' : 'Pause';
  }

  public setTimeScaleUI(scale: number): void {
    this.timeScale = scale;
    document.querySelectorAll<HTMLButtonElement>('#speed-segmented .seg-btn').forEach((btn) => {
      btn.classList.toggle('active', Number(btn.dataset.speed) === this.timeScale);
    });
  }

  public setCameraModeUI(mode: CameraMode): void {
    this.cameraMode = mode;
    document.querySelectorAll<HTMLButtonElement>('#camera-segmented .seg-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.cam === this.cameraMode);
    });
  }

  public renderAllInspectorPanels(): void {
    this.renderSwarmTab();
    this.renderDebrisTab();
    this.renderViewTab();
  }

  private renderSwarmTab(): void {
    const cfg = this.sim.swarmConfig;
    const hasIntersections = this.sim.swarm.allIntersections.length > 0;
    const nodeSummary = hasIntersections
      ? `<strong>Shared Node Detected:</strong> ${this.sim.swarm.allIntersections[0].trajectoryIds.length} orbits intersect within ${(this.sim.swarm.allIntersections[0].radialGapSim * 184.6).toFixed(0)} km radial gap. Swarm pivots attitude in place instead of relocating.`
      : this.sim.trajectories.length < 2
        ? 'Add a second trajectory with matching altitude/radius to test Shared Intersection Node pivoting.'
        : 'Current trajectories do not intersect closely enough — adjust altitudes to match or use Progressive Transit.';

    this.elPanelSwarm.innerHTML = `
      <div class="control-section">
        <div class="section-label">Multi-Orbit Routing</div>
        <div class="pill-toggle-row">
          <button type="button" class="pill-opt ${cfg.routingMode === 'intersection' ? 'active' : ''}" id="route-intersection">Intersection Pivot</button>
          <button type="button" class="pill-opt ${cfg.routingMode === 'progressive' ? 'active' : ''}" id="route-progressive">Progressive Transit</button>
        </div>
        <div class="node-callout ${hasIntersections ? 'detected' : ''}" id="node-callout">${nodeSummary}</div>
      </div>

      <div class="divider"></div>

      <div class="control-section">
        <div class="section-label">MKV-L Ring Geometry</div>
        ${this.sliderHtml('sw-drones', 'Drones in Ring', cfg.droneCount, 4, 12, 1, `${cfg.droneCount} units`)}
        ${this.sliderHtml('sw-radius', 'Aperture Radius', cfg.ringRadius, 0.75, 2.3, 0.05, `${(cfg.ringRadius * 184.6).toFixed(0)} km`)}
        ${this.sliderHtml('sw-anomaly', 'Station Orbit Angle', cfg.stationAnomalyDeg, 0, 355, 5, `${cfg.stationAnomalyDeg}°`)}
      </div>

      <div class="divider"></div>

      <div class="control-section">
        <div class="section-label">Magnetic Repulsor Tuning</div>
        ${this.sliderHtml('sw-collim', 'Collimation Pinch Force', cfg.collimationForce, 0, 2.5, 0.05, `${cfg.collimationForce.toFixed(2)}×`)}
        ${this.sliderHtml('sw-axial', 'Axial Pulse Δv Strength', cfg.axialForce, 0.1, 1.8, 0.05, `${cfg.axialForce.toFixed(2)}×`)}
        <label class="check-row">
          <span>Auto-Deploy Capture Net at Safe v</span>
          <input type="checkbox" id="sw-autonet" ${cfg.autoDeployNet ? 'checked' : ''} />
        </label>
      </div>
    `;

    this.elPanelSwarm.querySelector('#route-intersection')!.addEventListener('click', () => {
      cfg.routingMode = 'intersection';
      this.renderSwarmTab();
    });
    this.elPanelSwarm.querySelector('#route-progressive')!.addEventListener('click', () => {
      cfg.routingMode = 'progressive';
      this.renderSwarmTab();
    });

    this.bindSlider(this.elPanelSwarm, 'sw-drones', (v) => {
      cfg.droneCount = Math.round(v);
      return `${cfg.droneCount} units`;
    });
    this.bindSlider(this.elPanelSwarm, 'sw-radius', (v) => {
      cfg.ringRadius = v;
      return `${(v * 184.6).toFixed(0)} km`;
    });
    this.bindSlider(this.elPanelSwarm, 'sw-anomaly', (v) => {
      cfg.stationAnomalyDeg = Math.round(v);
      return `${cfg.stationAnomalyDeg}°`;
    });
    this.bindSlider(this.elPanelSwarm, 'sw-collim', (v) => {
      cfg.collimationForce = v;
      return `${v.toFixed(2)}×`;
    });
    this.bindSlider(this.elPanelSwarm, 'sw-axial', (v) => {
      cfg.axialForce = v;
      return `${v.toFixed(2)}×`;
    });

    (this.elPanelSwarm.querySelector('#sw-autonet') as HTMLInputElement).addEventListener(
      'change',
      (e) => {
        cfg.autoDeployNet = (e.target as HTMLInputElement).checked;
      }
    );
  }

  private renderDebrisTab(): void {
    const trajectories = this.sim.trajectories;
    if (!trajectories.some((t) => t.id === this.selectedTrajId)) {
      this.selectedTrajId = trajectories[0]?.id ?? '';
    }
    const traj = trajectories.find((t) => t.id === this.selectedTrajId);
    if (!traj) return;

    const chipsHtml = trajectories
      .map(
        (t) => `
      <button type="button" class="traj-chip ${t.id === traj.id ? 'active' : ''}" data-tid="${t.id}">
        <span class="traj-swatch" style="background:${t.color}"></span>
        <span>${t.label}</span>
      </button>
    `
      )
      .join('');

    const burnTag =
      traj.debrisDiameterCm <= SAFE_BURNUP_DIAMETER_CM
        ? `${traj.debrisDiameterCm} cm (burns up)`
        : `${traj.debrisDiameterCm} cm (RISK)`;

    this.elPanelDebris.innerHTML = `
      <div class="control-section">
        <div class="section-label">Active Trajectories (${trajectories.length}/4)</div>
        <div class="traj-chip-list">${chipsHtml}</div>
        <div class="btn-row-2">
          <button type="button" class="action-btn primary" id="btn-add-intersect" ${trajectories.length >= 4 ? 'disabled' : ''}>+ Intersecting Orbit</button>
          <button type="button" class="action-btn" id="btn-add-orbit" ${trajectories.length >= 4 ? 'disabled' : ''}>+ Separate Orbit</button>
        </div>
      </div>

      <div class="divider"></div>

      <div class="control-section">
        <div class="section-label">Debris Field Configuration</div>
        <div class="pill-toggle-row">
          <button type="button" class="pill-opt ${traj.mode === 'single' ? 'active' : ''}" id="debris-single">Single Piece</button>
          <button type="button" class="pill-opt ${traj.mode === 'cloud' ? 'active' : ''}" id="debris-cloud">Debris Cloud</button>
        </div>
        ${
          traj.mode === 'cloud'
            ? `
          ${this.sliderHtml('tr-count', 'Cloud Pieces', traj.particleCount, 5, 120, 5, `${traj.particleCount} pcs`)}
          ${this.sliderHtml('tr-spread', 'Initial Field Spread', traj.cloudSpread, 0.15, 1.6, 0.05, `${(traj.cloudSpread * 184.6).toFixed(0)} km`)}
        `
            : ''
        }
        ${this.sliderHtml('tr-size', 'Fragment Size', traj.debrisDiameterCm, 4, 60, 2, burnTag)}
        ${this.sliderHtml('tr-mag', 'Ferrous / Magnetic %', traj.magneticPercent, 0, 100, 5, `${traj.magneticPercent}%`)}
      </div>

      <div class="divider"></div>

      <div class="control-section">
        <div class="section-label">Orbital Elements (${traj.label})</div>
        ${this.sliderHtml('tr-alt', 'Altitude (Semi-Major)', traj.altitudeKm, 280, 1180, 10, `${traj.altitudeKm} km`)}
        ${this.sliderHtml('tr-ecc', 'Eccentricity (e)', traj.eccentricity, 0, 0.36, 0.01, traj.eccentricity.toFixed(2))}
        ${this.sliderHtml('tr-inc', 'Inclination (i)', traj.inclinationDeg, 0, 86, 2, `${traj.inclinationDeg}°`)}
        ${this.sliderHtml('tr-raan', 'Ascending Node (Ω)', traj.raanDeg, 0, 355, 5, `${traj.raanDeg}°`)}
        ${
          trajectories.length > 1
            ? `<button type="button" class="action-btn danger-outline" id="btn-remove-orbit">Remove ${traj.label}</button>`
            : ''
        }
      </div>
    `;

    // Trajectory selection chips
    this.elPanelDebris.querySelectorAll<HTMLButtonElement>('.traj-chip').forEach((chip) => {
      chip.addEventListener('click', () => {
        this.selectedTrajId = chip.dataset.tid!;
        this.renderDebrisTab();
      });
    });

    // Add intersecting orbit (matched altitude/RAAN, distinct inclination -> guaranteed shared node!)
    this.elPanelDebris.querySelector('#btn-add-intersect')?.addEventListener('click', () => {
      if (this.sim.trajectories.length >= 4) return;
      const base = traj;
      const idx = this.sim.trajectories.length;
      const newInc = (base.inclinationDeg + 42) % 84;
      const newTraj: TrajectoryConfig = {
        id: `traj-${Date.now()}`,
        label: `Orbit ${String.fromCharCode(65 + idx)}`,
        color: TRAJECTORY_COLORS[idx % TRAJECTORY_COLORS.length],
        altitudeKm: base.altitudeKm,
        eccentricity: 0.02,
        inclinationDeg: Math.max(8, newInc),
        raanDeg: base.raanDeg,
        argPeriapsisDeg: 0,
        initialAnomalyDeg: (base.initialAnomalyDeg + 155) % 360,
        mode: base.mode,
        particleCount: base.mode === 'cloud' ? Math.min(40, base.particleCount) : 1,
        cloudSpread: base.cloudSpread,
        debrisDiameterCm: base.debrisDiameterCm,
        magneticPercent: base.magneticPercent,
      };
      this.sim.trajectories.push(newTraj);
      this.selectedTrajId = newTraj.id;
      this.actions.onTrajectoriesChanged();
      this.renderDebrisTab();
      this.renderSwarmTab();
    });

    // Add non-intersecting separate orbit
    this.elPanelDebris.querySelector('#btn-add-orbit')?.addEventListener('click', () => {
      if (this.sim.trajectories.length >= 4) return;
      const idx = this.sim.trajectories.length;
      const newTraj: TrajectoryConfig = {
        id: `traj-${Date.now()}`,
        label: `Orbit ${String.fromCharCode(65 + idx)}`,
        color: TRAJECTORY_COLORS[idx % TRAJECTORY_COLORS.length],
        altitudeKm: Math.min(1100, traj.altitudeKm + 210),
        eccentricity: 0.08,
        inclinationDeg: (traj.inclinationDeg + 28) % 80,
        raanDeg: (traj.raanDeg + 75) % 360,
        argPeriapsisDeg: 20,
        initialAnomalyDeg: 40,
        mode: 'cloud',
        particleCount: 28,
        cloudSpread: 0.65,
        debrisDiameterCm: 14,
        magneticPercent: 100,
      };
      this.sim.trajectories.push(newTraj);
      this.selectedTrajId = newTraj.id;
      this.actions.onTrajectoriesChanged();
      this.renderDebrisTab();
      this.renderSwarmTab();
    });

    // Remove trajectory
    this.elPanelDebris.querySelector('#btn-remove-orbit')?.addEventListener('click', () => {
      if (this.sim.trajectories.length <= 1) return;
      this.sim.trajectories = this.sim.trajectories.filter((t) => t.id !== traj.id);
      this.selectedTrajId = this.sim.trajectories[0].id;
      this.actions.onTrajectoriesChanged();
      this.renderDebrisTab();
      this.renderSwarmTab();
    });

    // Single <-> Cloud switch
    this.elPanelDebris.querySelector('#debris-single')!.addEventListener('click', () => {
      traj.mode = 'single';
      traj.particleCount = 1;
      this.actions.onTrajectoriesChanged();
      this.renderDebrisTab();
    });
    this.elPanelDebris.querySelector('#debris-cloud')!.addEventListener('click', () => {
      traj.mode = 'cloud';
      if (traj.particleCount < 10) traj.particleCount = 50;
      this.actions.onTrajectoriesChanged();
      this.renderDebrisTab();
    });

    if (traj.mode === 'cloud') {
      this.bindSlider(this.elPanelDebris, 'tr-count', (v) => {
        traj.particleCount = Math.round(v);
        this.actions.onTrajectoriesChanged();
        return `${traj.particleCount} pcs`;
      });
      this.bindSlider(this.elPanelDebris, 'tr-spread', (v) => {
        traj.cloudSpread = v;
        this.actions.onTrajectoriesChanged();
        return `${(v * 184.6).toFixed(0)} km`;
      });
    }

    this.bindSlider(this.elPanelDebris, 'tr-size', (v) => {
      traj.debrisDiameterCm = Math.round(v);
      this.actions.onTrajectoriesChanged();
      return traj.debrisDiameterCm <= SAFE_BURNUP_DIAMETER_CM
        ? `${traj.debrisDiameterCm} cm (burns up)`
        : `${traj.debrisDiameterCm} cm (RISK)`;
    });

    this.bindSlider(this.elPanelDebris, 'tr-mag', (v) => {
      traj.magneticPercent = Math.round(v);
      this.actions.onTrajectoriesChanged();
      return `${traj.magneticPercent}%`;
    });

    this.bindSlider(this.elPanelDebris, 'tr-alt', (v) => {
      traj.altitudeKm = Math.round(v);
      this.actions.onTrajectoriesChanged();
      this.renderSwarmTab();
      return `${traj.altitudeKm} km`;
    });
    this.bindSlider(this.elPanelDebris, 'tr-ecc', (v) => {
      traj.eccentricity = v;
      this.actions.onTrajectoriesChanged();
      this.renderSwarmTab();
      return v.toFixed(2);
    });
    this.bindSlider(this.elPanelDebris, 'tr-inc', (v) => {
      traj.inclinationDeg = Math.round(v);
      this.actions.onTrajectoriesChanged();
      this.renderSwarmTab();
      return `${traj.inclinationDeg}°`;
    });
    this.bindSlider(this.elPanelDebris, 'tr-raan', (v) => {
      traj.raanDeg = Math.round(v);
      this.actions.onTrajectoriesChanged();
      this.renderSwarmTab();
      return `${traj.raanDeg}°`;
    });
  }

  private renderViewTab(): void {
    const v = this.visuals;
    this.elPanelView.innerHTML = `
      <div class="control-section">
        <div class="section-label">Planet Rendering Style</div>
        <div class="pill-toggle-row">
          <button type="button" class="pill-opt ${v.globeStyle === 'earth' ? 'active' : ''}" id="style-earth">Orbital Earth</button>
          <button type="button" class="pill-opt ${v.globeStyle === 'blueprint' ? 'active' : ''}" id="style-blueprint">Sketch Globe</button>
        </div>
      </div>

      <div class="divider"></div>

      <div class="control-section">
        <div class="section-label">Overlays &amp; Telemetry Guides</div>
        <label class="check-row">
          <span>Red Velocity Vectors (v)</span>
          <input type="checkbox" id="vis-vel" ${v.showVelocityVectors ? 'checked' : ''} />
        </label>
        <label class="check-row">
          <span>Nominal &amp; Live Osculating Orbits</span>
          <input type="checkbox" id="vis-orbits" ${v.showOrbitLines ? 'checked' : ''} />
        </label>
        <label class="check-row">
          <span>Magnetic Repulsor Field Waves</span>
          <input type="checkbox" id="vis-mag" ${v.showMagneticField ? 'checked' : ''} />
        </label>
        <label class="check-row">
          <span>Atmosphere Burn-Up Shell (120 km)</span>
          <input type="checkbox" id="vis-atmo" ${v.showAtmosphereShell ? 'checked' : ''} />
        </label>
        <label class="check-row">
          <span>Orbital &amp; Re-Entry Trails</span>
          <input type="checkbox" id="vis-trails" ${v.showTrails ? 'checked' : ''} />
        </label>
      </div>

      <div class="divider"></div>

      <div class="node-callout">
        <strong>Camera Controls:</strong> Drag to orbit, scroll to zoom, right-drag to pan. Use <strong>Drone Ring</strong> or <strong>Node</strong> in the bottom dock to inspect MKV-L thruster firing &amp; magnetic collimation up close.
      </div>
    `;

    this.elPanelView.querySelector('#style-earth')!.addEventListener('click', () => {
      v.globeStyle = 'earth';
      this.actions.onVisualsChanged();
      this.renderViewTab();
    });
    this.elPanelView.querySelector('#style-blueprint')!.addEventListener('click', () => {
      v.globeStyle = 'blueprint';
      this.actions.onVisualsChanged();
      this.renderViewTab();
    });

    const bindCheck = (id: string, key: keyof VisualConfig) => {
      (this.elPanelView.querySelector(`#${id}`) as HTMLInputElement).addEventListener(
        'change',
        (e) => {
          (v[key] as boolean) = (e.target as HTMLInputElement).checked;
          this.actions.onVisualsChanged();
        }
      );
    };
    bindCheck('vis-vel', 'showVelocityVectors');
    bindCheck('vis-orbits', 'showOrbitLines');
    bindCheck('vis-mag', 'showMagneticField');
    bindCheck('vis-atmo', 'showAtmosphereShell');
    bindCheck('vis-trails', 'showTrails');
  }

  private sliderHtml(
    id: string,
    label: string,
    value: number,
    min: number,
    max: number,
    step: number,
    display: string
  ): string {
    return `
      <div class="control-row">
        <div class="control-top">
          <label class="control-name" for="${id}">${label}</label>
          <span class="control-val" id="${id}-val">${display}</span>
        </div>
        <input type="range" id="${id}" min="${min}" max="${max}" step="${step}" value="${value}" />
      </div>
    `;
  }

  private bindSlider(
    root: HTMLElement,
    id: string,
    onChange: (val: number) => string
  ): void {
    const input = root.querySelector(`#${id}`) as HTMLInputElement | null;
    const valSpan = root.querySelector(`#${id}-val`);
    if (!input || !valSpan) return;
    input.addEventListener('input', () => {
      const nextDisplay = onChange(Number(input.value));
      valSpan.textContent = nextDisplay;
    });
  }

  public updateTelemetry(tel: SimTelemetry): void {
    this.elActive.textContent = `${tel.orbitingCount} / ${tel.totalDebris}`;
    this.elSpeed.textContent =
      tel.orbitingCount > 0 ? `${tel.meanSpeedKmS.toFixed(2)} km/s` : '0.00 km/s';
    this.elSpread.textContent = `${tel.streamSpreadKm.toFixed(0)} km`;
    this.elPasses.textContent = String(tel.totalPasses);
    this.elSwarmDv.textContent = `${tel.swarmDeltaVMs.toFixed(0)} m/s`;
    this.elSavings.textContent =
      tel.nodeEnergySavedPct !== null ? `${Math.round(tel.nodeEnergySavedPct)}% saved` : '—';

    this.elStatusBanner.dataset.level = tel.statusLevel;
    this.elStatusText.textContent = tel.statusMessage;

    this.elTallyOrbit.textContent = String(tel.orbitingCount);
    this.elTallyCaptured.textContent = String(tel.capturedCount);
    this.elTallyBurned.textContent = String(tel.burnedUpCount);
    this.elTallyImpact.textContent = String(tel.groundImpactCount);
    this.elTallySolar.textContent = String(tel.escapedSolarCount);

    this.updateStrategyMeter(tel);
  }

  private updateStrategyMeter(tel: SimTelemetry): void {
    const mode = this.sim.swarmConfig.disposalMode;
    const netState = this.sim.swarm.netState;

    if (mode !== this.lastMeterMode) {
      this.lastMeterMode = mode;
      if (mode === 'net') {
        this.elStrategyMeter.innerHTML = `
          <div class="meter-row">
            <span class="meter-label">Stream Collimation</span>
            <span class="meter-val" id="m-collim">0%</span>
          </div>
          <div class="progress-track"><div class="progress-fill" id="m-collim-bar" style="width:0%"></div></div>
          <div class="meter-row">
            <span class="meter-label">Net Impact Speed</span>
            <span class="meter-val" id="m-relv">0 m/s</span>
          </div>
          <div class="progress-track"><div class="progress-fill" id="m-relv-bar" style="width:0%"></div></div>
          <button type="button" class="action-btn primary" id="btn-deploy-net">Deploy Capture Net</button>
        `;
        this.elStrategyMeter
          .querySelector('#btn-deploy-net')!
          .addEventListener('click', () => this.sim.deployCaptureNetManual());
      } else if (mode === 'atmosphere') {
        this.elStrategyMeter.innerHTML = `
          <div class="meter-row">
            <span class="meter-label">Avg Debris Size</span>
            <span class="meter-val" id="m-size">12 cm</span>
          </div>
          <div class="meter-row">
            <span class="meter-label">Safe Burn-Up Limit</span>
            <span class="meter-val">≤ ${SAFE_BURNUP_DIAMETER_CM} cm</span>
          </div>
          <div class="safety-note" id="m-atmo-note"></div>
        `;
      } else {
        this.elStrategyMeter.innerHTML = `
          <div class="meter-row">
            <span class="meter-label">Escape Energy</span>
            <span class="meter-val" id="m-esc">0%</span>
          </div>
          <div class="progress-track"><div class="progress-fill solar" id="m-esc-bar" style="width:0%"></div></div>
          <div class="safety-note">Prograde magnetic pulses accelerate debris past Earth escape velocity toward the Solar vector.</div>
        `;
      }
    }

    if (mode === 'net') {
      const elCollim = this.elStrategyMeter.querySelector('#m-collim')!;
      const elCollimBar = this.elStrategyMeter.querySelector('#m-collim-bar') as HTMLElement;
      const elRelV = this.elStrategyMeter.querySelector('#m-relv')!;
      const elRelVBar = this.elStrategyMeter.querySelector('#m-relv-bar') as HTMLElement;
      const btnNet = this.elStrategyMeter.querySelector('#btn-deploy-net') as HTMLButtonElement;

      elCollim.textContent = `${Math.round(tel.collimationPct)}%`;
      elCollimBar.style.width = `${Math.round(tel.collimationPct)}%`;
      elCollimBar.className = `progress-fill${tel.collimationPct >= 70 ? ' good' : ''}`;

      const relSpeed = Math.round(tel.netRelativeSpeedMs);
      const safe = tel.netSafeToCatch;
      elRelV.textContent =
        tel.magneticOrbitingCount > 0 ? `${relSpeed} m/s` : 'Cleared';
      elRelV.className = `meter-val ${
        tel.magneticOrbitingCount === 0
          ? 'good'
          : safe
            ? 'good'
            : relSpeed < 450
              ? 'warn'
              : 'danger'
      }`;

      const brakePct = Math.min(
        100,
        Math.max(5, (1 - Math.min(1, tel.netRelativeSpeedMs / 1500)) * 100)
      );
      elRelVBar.style.width = `${brakePct}%`;
      elRelVBar.className = `progress-fill ${safe ? 'good' : relSpeed < 450 ? 'warn' : 'danger'}`;

      if (netState === 'deployed' || netState === 'catching') {
        btnNet.textContent = 'Stow Capture Net';
      } else if (netState === 'breached') {
        btnNet.textContent = 'Net Breached — Re-Arming...';
      } else {
        btnNet.textContent = safe
          ? 'Deploy Capture Net (SAFE)'
          : `Deploy Early (Risk >${NET_SAFE_REL_SPEED_MS} m/s)`;
      }
    } else if (mode === 'atmosphere') {
      const elSize = this.elStrategyMeter.querySelector('#m-size')!;
      const elNote = this.elStrategyMeter.querySelector('#m-atmo-note')!;
      elSize.textContent = `${Math.round(tel.meanDiameterCm)} cm`;
      elSize.className = `meter-val ${tel.burnupCasualtyRisk ? 'danger' : 'good'}`;
      if (tel.burnupCasualtyRisk) {
        elNote.className = 'safety-note danger';
        elNote.textContent = `Ground casualty risk! Fragments >${SAFE_BURNUP_DIAMETER_CM} cm can survive re-entry. Switch to Net Capture or Solar Ejection.`;
      } else {
        elNote.className = 'safety-note safe';
        elNote.textContent = 'Safe thermal ablation envelope — fragments will burn up cleanly above surface.';
      }
    } else {
      const elEsc = this.elStrategyMeter.querySelector('#m-esc')!;
      const elEscBar = this.elStrategyMeter.querySelector('#m-esc-bar') as HTMLElement;
      const pct = Math.round(tel.solarEscapeProgressPct);
      elEsc.textContent = `${pct}%`;
      elEscBar.style.width = `${pct}%`;
    }
  }
}
