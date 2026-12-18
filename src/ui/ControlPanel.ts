import {
  MATERIAL_SPECS,
  NASA_CASUALTY_LIMIT,
  NET_SAFE_REL_SPEED_MS,
  NET_SAFE_SPIN_DEG_S,
  SPACECRAFT_BUSES,
  TRAJECTORY_COLORS,
} from '../sim/constants';
import type { OrbitalSimulation } from '../sim/physics';
import { SCENARIO_PRESETS } from '../sim/presets';
import type {
  ActuatorType,
  CameraMode,
  DebrisMaterialId,
  DisposalMode,
  J2Mode,
  SimTelemetry,
  SpacecraftBusId,
  SwarmFlightMode,
  TargetMode,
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
  onChartVisibilityChanged: (visible: boolean) => void;
}

export class ControlPanel {
  private sim: OrbitalSimulation;
  private visuals: VisualConfig;
  private actions: UIActions;
  private activePresetId = SCENARIO_PRESETS[0].id;
  private selectedTrajId = '';
  private isPaused = false;
  private timeScale = 1;
  private cameraMode: CameraMode = SCENARIO_PRESETS[0].cameraMode;
  private drawerCollapsed = false;
  private chartVisible = true;
  private chartMinimized = false;

  // Cached top telemetry DOM nodes
  private elActive = document.getElementById('tel-active')!;
  private elAlt = document.getElementById('tel-alt')!;
  private elSpin = document.getElementById('tel-spin')!;
  private elProp = document.getElementById('tel-prop')!;
  private elSwarmDv = document.getElementById('tel-swarm-dv')!;
  private elAlumina = document.getElementById('tel-alumina')!;

  private elStatusBanner = document.getElementById('status-banner')!;
  private elStatusText = document.getElementById('status-text')!;
  private elStrategyMeter = document.getElementById('strategy-meter')!;

  // Compliance badges & disposition tally
  private elCompFuel = document.getElementById('comp-fuel')!;
  private elCompSafety = document.getElementById('comp-safety')!;
  private elCompBreakup = document.getElementById('comp-breakup')!;

  private elTallyOrbit = document.getElementById('tally-orbit')!;
  private elTallyCaptured = document.getElementById('tally-captured')!;
  private elTallyBurned = document.getElementById('tally-burned')!;
  private elTallySpoua = document.getElementById('tally-spoua')!;
  private elTallyImpact = document.getElementById('tally-impact')!;
  private elTallySolar = document.getElementById('tally-solar')!;

  private elPanelSwarm = document.getElementById('panel-swarm')!;
  private elPanelDebris = document.getElementById('panel-debris')!;
  private elPanelView = document.getElementById('panel-view')!;

  private elBtnPlay = document.getElementById('btn-play-pause')!;
  private elBtnSwarm = document.getElementById('btn-swarm-engage')!;

  private elChartCard = document.getElementById('telemetry-chart-card')!;
  private elBtnToggleChart = document.getElementById('btn-toggle-chart')!;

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
    this.setCameraModeUI(this.cameraMode);
  }

  private initStaticBindings(): void {
    // Disposal strategy buttons
    document
      .querySelectorAll<HTMLButtonElement>('#disposal-mode-grid .mode-btn-compact')
      .forEach((btn) => {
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

    // Chart minimize toggle
    this.elBtnToggleChart.addEventListener('click', () => {
      this.chartMinimized = !this.chartMinimized;
      this.elChartCard.classList.toggle('minimized', this.chartMinimized);
      this.elBtnToggleChart.textContent = this.chartMinimized ? '+' : '−';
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
      btn.title = preset.shortDesc;
      btn.innerHTML = `
        <span class="scenario-name">${preset.name}</span>
        <span class="scenario-desc">${preset.shortDesc}</span>
      `;
      btn.addEventListener('click', () => {
        this.activePresetId = preset.id;
        this.actions.onSelectPreset(preset.id);
        this.selectedTrajId = this.sim.trajectories[0]?.id ?? '';
        this.lastMeterMode = null; // Force strategy meter refresh for checkboxes/buttons
        this.renderScenarioList();
        this.syncModeButtons();
        this.renderAllInspectorPanels();
      });
      container.appendChild(btn);
    }
  }

  public syncModeButtons(): void {
    const mode = this.sim.swarmConfig.disposalMode;
    document
      .querySelectorAll<HTMLButtonElement>('#disposal-mode-grid .mode-btn-compact')
      .forEach((btn) => {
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
    const bus = SPACECRAFT_BUSES[cfg.bus];

    let modeCallout = '';
    let calloutClass = '';
    if (cfg.flightMode === 'coorbital') {
      modeCallout = `<strong>Co-Orbital Formation:</strong> Swarm orbits alongside debris in free-fall (zero gravity loss), matching LVLH velocity for detumbling or continuous thrust.`;
      calloutClass = 'detected';
    } else if (cfg.flightMode === 'j2_drift') {
      const savings = this.sim.swarm.j2DriftSavingsPct;
      modeCallout = `<strong>J₂ Nodal Precession Drift:</strong> Drops −100 km to harvest differential Ω̇ (~108 m/s vs 2,615 m/s plane change${savings ? `, <strong>${savings.toFixed(1)}% saved</strong>` : ''}).`;
      calloutClass = 'detected';
    } else {
      modeCallout = bus.canHoverInLEO
        ? `<strong>Hover Paradox (Monograph 01):</strong> Holding stationary at 650 km requires continuous <strong>8.07 m/s²</strong> thrust — burns 484 m/s Δv every minute!`
        : `<strong>T/W Insufficient:</strong> ${bus.shortName} max thrust (${bus.maxThrustN} N) cannot counter 8.07 m/s² gravity. Switch bus to Biprop 320s or flight mode to Co-Orbital.`;
      calloutClass = 'warn';
    }

    const momentExp = Math.round(Math.log10(Math.max(1e4, cfg.coilMomentAm2)));

    this.elPanelSwarm.innerHTML = `
      <div class="control-section">
        <div class="section-label">Swarm Flight Regime</div>
        <div class="pill-toggle-row-3">
          <button type="button" class="pill-opt ${cfg.flightMode === 'coorbital' ? 'active' : ''}" data-fmode="coorbital">Co-Orbital</button>
          <button type="button" class="pill-opt ${cfg.flightMode === 'j2_drift' ? 'active' : ''}" data-fmode="j2_drift">J₂ Drift</button>
          <button type="button" class="pill-opt ${cfg.flightMode === 'hover_nonkeplerian' ? 'active' : ''}" data-fmode="hover_nonkeplerian">Hover</button>
        </div>
        <div class="node-callout ${calloutClass}" id="flight-callout">${modeCallout}</div>
      </div>

      <div class="divider"></div>

      <div class="control-section">
        <div class="section-label">Non-Contact Actuator (Mon. 03)</div>
        <div class="pill-toggle-row-3">
          <button type="button" class="pill-opt ${cfg.actuator === 'hts_eddy' ? 'active' : ''}" data-act="hts_eddy">HTS Eddy</button>
          <button type="button" class="pill-opt ${cfg.actuator === 'ion_shepherd' ? 'active' : ''}" data-act="ion_shepherd">Ion IBS</button>
          <button type="button" class="pill-opt ${cfg.actuator === 'uv_laser' ? 'active' : ''}" data-act="uv_laser">UV Laser</button>
        </div>

        <div class="section-label" style="margin-top:2px">Spacecraft Bus &amp; Propellant</div>
        <div class="pill-toggle-row">
          <button type="button" class="pill-opt ${cfg.bus === 'chemical_mkv' ? 'active' : ''}" data-bus="chemical_mkv">Biprop 320s</button>
          <button type="button" class="pill-opt ${cfg.bus === 'electric_espa' ? 'active' : ''}" data-bus="electric_espa">Hall EP 1800s</button>
        </div>

        <div class="section-label" style="margin-top:2px">Earth J₂ Oblateness</div>
        <div class="pill-toggle-row-3">
          <button type="button" class="pill-opt ${cfg.j2Mode === 'off' ? 'active' : ''}" data-j2="off">OFF</button>
          <button type="button" class="pill-opt ${cfg.j2Mode === 'real' ? 'active' : ''}" data-j2="real">1× Real</button>
          <button type="button" class="pill-opt ${cfg.j2Mode === 'accelerated' ? 'active' : ''}" data-j2="accelerated">32× Accel</button>
        </div>
      </div>

      <div class="divider"></div>

      <div class="control-section">
        <div class="section-label">Hardware &amp; Field Scaling</div>
        ${this.sliderHtml('sw-drones', 'Drones in Ring', cfg.droneCount, 3, 10, 1, `${cfg.droneCount} units`)}
        ${this.sliderHtml('sw-standoff', 'Physical Standoff (r)', cfg.standoffMeters, 1.5, 25.0, 0.5, `${cfg.standoffMeters.toFixed(1)} m`)}

        <div class="control-row">
          <div class="control-top">
            <span class="control-name">HTS Dipole Moment (m)</span>
            <span class="control-val">10<sup>${momentExp}</sup> A·m²</span>
          </div>
          <div class="pill-toggle-row-3">
            <button type="button" class="pill-opt ${momentExp === 4 ? 'active' : ''}" data-moment="10000">10⁴ A·m²</button>
            <button type="button" class="pill-opt ${momentExp === 5 ? 'active' : ''}" data-moment="100000">10⁵ A·m²</button>
            <button type="button" class="pill-opt ${momentExp === 6 ? 'active' : ''}" data-moment="1000000">10⁶ A·m²</button>
          </div>
        </div>

        ${this.sliderHtml('sw-power', 'Actuator Throttle', cfg.actuatorPower, 0.2, 2.0, 0.05, `${cfg.actuatorPower.toFixed(2)}×`)}

        <label class="check-row">
          <span>Antisymmetric Coils (Cancel Geo τ)</span>
          <input type="checkbox" id="sw-antisym" ${cfg.antisymmetricCoils ? 'checked' : ''} />
        </label>
        <label class="check-row">
          <span>Time-Compressed Interactive Physics</span>
          <input type="checkbox" id="sw-compress" ${cfg.timeCompressedPhysics ? 'checked' : ''} />
        </label>
        <label class="check-row">
          <span>Auto-Deploy Capture Net</span>
          <input type="checkbox" id="sw-autonet" ${cfg.autoDeployNet ? 'checked' : ''} />
        </label>
      </div>

      <div class="divider"></div>

      <div class="control-section">
        <div class="section-label">Live EM Coupling Readout</div>
        <div class="em-mini-grid">
          <div class="em-mini-cell">
            <span class="em-mini-label">GEO τ</span>
            <span class="em-mini-val" id="em-geo">0.0 N·m</span>
          </div>
          <div class="em-mini-cell">
            <span class="em-mini-label">EDDY τ</span>
            <span class="em-mini-val" id="em-tau">0.00 N·m</span>
          </div>
          <div class="em-mini-cell">
            <span class="em-mini-label">EDDY F</span>
            <span class="em-mini-val" id="em-force">0.000 N</span>
          </div>
        </div>
      </div>
    `;

    // Flight mode buttons
    this.elPanelSwarm.querySelectorAll<HTMLButtonElement>('[data-fmode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        cfg.flightMode = btn.dataset.fmode as SwarmFlightMode;
        if (cfg.flightMode === 'j2_drift' && cfg.j2Mode === 'off') {
          cfg.j2Mode = 'accelerated';
        }
        this.sim.resetSimulation(true);
        this.renderSwarmTab();
      });
    });

    // Actuator buttons
    this.elPanelSwarm.querySelectorAll<HTMLButtonElement>('[data-act]').forEach((btn) => {
      btn.addEventListener('click', () => {
        cfg.actuator = btn.dataset.act as ActuatorType;
        this.renderSwarmTab();
      });
    });

    // Spacecraft bus buttons
    this.elPanelSwarm.querySelectorAll<HTMLButtonElement>('[data-bus]').forEach((btn) => {
      btn.addEventListener('click', () => {
        cfg.bus = btn.dataset.bus as SpacecraftBusId;
        this.sim.applyBusSelection();
        this.renderSwarmTab();
      });
    });

    // J2 oblateness buttons
    this.elPanelSwarm.querySelectorAll<HTMLButtonElement>('[data-j2]').forEach((btn) => {
      btn.addEventListener('click', () => {
        cfg.j2Mode = btn.dataset.j2 as J2Mode;
        this.renderSwarmTab();
      });
    });

    // Dipole moment buttons
    this.elPanelSwarm.querySelectorAll<HTMLButtonElement>('[data-moment]').forEach((btn) => {
      btn.addEventListener('click', () => {
        cfg.coilMomentAm2 = Number(btn.dataset.moment);
        this.renderSwarmTab();
      });
    });

    this.bindSlider(this.elPanelSwarm, 'sw-drones', (v) => {
      cfg.droneCount = Math.round(v);
      return `${cfg.droneCount} units`;
    });
    this.bindSlider(this.elPanelSwarm, 'sw-standoff', (v) => {
      cfg.standoffMeters = v;
      return `${v.toFixed(1)} m`;
    });
    this.bindSlider(this.elPanelSwarm, 'sw-power', (v) => {
      cfg.actuatorPower = v;
      return `${v.toFixed(2)}×`;
    });

    (this.elPanelSwarm.querySelector('#sw-antisym') as HTMLInputElement).addEventListener(
      'change',
      (e) => {
        cfg.antisymmetricCoils = (e.target as HTMLInputElement).checked;
      }
    );
    (this.elPanelSwarm.querySelector('#sw-compress') as HTMLInputElement).addEventListener(
      'change',
      (e) => {
        cfg.timeCompressedPhysics = (e.target as HTMLInputElement).checked;
      }
    );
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

    const mat = MATERIAL_SPECS[traj.material];
    const matNote =
      traj.material === 'aluminum'
        ? `Al-6061: high σ (${(mat.conductivitySM / 1e6).toFixed(0)} MS/m), melts at 933 K, emits Al₂O₃`
        : traj.material === 'titanium'
          ? `Ti-6Al-4V: refractory (1,933 K melt) — survives re-entry!`
          : traj.material === 'steel'
            ? `Steel-304: ferromagnetic (μᵣ=120), refractory (1,700 K melt)`
            : `CFRP: dielectric (σ=0) — invisible to HTS magnets!`;

    this.elPanelDebris.innerHTML = `
      <div class="control-section">
        <div class="section-label">Active Orbits (${trajectories.length}/4)</div>
        <div class="traj-chip-list">${chipsHtml}</div>
        <div class="btn-row-2">
          <button type="button" class="action-btn primary" id="btn-add-intersect" ${trajectories.length >= 4 ? 'disabled' : ''}>+ Intersecting</button>
          <button type="button" class="action-btn" id="btn-add-orbit" ${trajectories.length >= 4 ? 'disabled' : ''}>+ Separate</button>
        </div>
      </div>

      <div class="divider"></div>

      <div class="control-section">
        <div class="section-label">Target Body &amp; Material</div>
        <div class="pill-toggle-row-3">
          <button type="button" class="pill-opt ${traj.mode === 'stage' ? 'active' : ''}" data-tmode="stage">Stage 6-DOF</button>
          <button type="button" class="pill-opt ${traj.mode === 'single' ? 'active' : ''}" data-tmode="single">Single</button>
          <button type="button" class="pill-opt ${traj.mode === 'cloud' ? 'active' : ''}" data-tmode="cloud">Cloud</button>
        </div>

        <div class="pill-toggle-row-4">
          <button type="button" class="pill-opt ${traj.material === 'aluminum' ? 'active' : ''}" data-mat="aluminum">Al-6061</button>
          <button type="button" class="pill-opt ${traj.material === 'titanium' ? 'active' : ''}" data-mat="titanium">Ti-6Al-4V</button>
          <button type="button" class="pill-opt ${traj.material === 'steel' ? 'active' : ''}" data-mat="steel">Steel-304</button>
          <button type="button" class="pill-opt ${traj.material === 'cfrp' ? 'active' : ''}" data-mat="cfrp">CFRP (σ=0)</button>
        </div>
        <div class="node-callout">${matNote}</div>

        ${this.sliderHtml('tr-spin', 'Initial Spin ω₀', traj.initialSpinDegS, 0, 25, 0.5, `${traj.initialSpinDegS.toFixed(1)} °/s`)}
        ${this.sliderHtml('tr-size', 'Characteristic Size', traj.debrisDiameterCm, 4, 180, 2, `${traj.debrisDiameterCm} cm`)}
        ${
          traj.mode === 'cloud'
            ? `
          ${this.sliderHtml('tr-count', 'Cloud Pieces', traj.particleCount, 5, 120, 5, `${traj.particleCount} pcs`)}
          ${this.sliderHtml('tr-spread', 'Field Spread', traj.cloudSpread, 0.15, 1.5, 0.05, `${(traj.cloudSpread * 184.6).toFixed(0)} km`)}
          ${this.sliderHtml('tr-diel', 'CFRP Dielectric Mix', traj.dielectricPercent, 0, 100, 5, `${traj.dielectricPercent}%`)}
        `
            : ''
        }
      </div>

      <div class="divider"></div>

      <div class="control-section">
        <div class="section-label">Orbital Elements (${traj.label})</div>
        ${this.sliderHtml('tr-alt', 'Altitude (Semi-Major)', traj.altitudeKm, 280, 1180, 10, `${traj.altitudeKm} km`)}
        ${this.sliderHtml('tr-ecc', 'Eccentricity (e)', traj.eccentricity, 0, 0.36, 0.01, traj.eccentricity.toFixed(2))}
        ${this.sliderHtml('tr-inc', 'Inclination (i)', traj.inclinationDeg, 0, 88, 2, `${traj.inclinationDeg}°`)}
        ${this.sliderHtml('tr-raan', 'Ascending Node (Ω)', traj.raanDeg, 0, 355, 5, `${traj.raanDeg}°`)}

        <button type="button" class="action-btn danger-outline" id="btn-debris-breakup">
          Simulate Catastrophic Breakup (&gt;40 J/g)
        </button>
        ${
          trajectories.length > 1
            ? `<button type="button" class="action-btn" id="btn-remove-orbit">Remove ${traj.label}</button>`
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

    // Add intersecting orbit
    this.elPanelDebris.querySelector('#btn-add-intersect')?.addEventListener('click', () => {
      if (this.sim.trajectories.length >= 4) return;
      const base = traj;
      const idx = this.sim.trajectories.length;
      const newInc = (base.inclinationDeg + 42) % 86;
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
        mode: base.mode === 'stage' ? 'cloud' : base.mode,
        particleCount: base.mode === 'single' ? 1 : 24,
        cloudSpread: base.cloudSpread,
        debrisDiameterCm: Math.min(24, base.debrisDiameterCm),
        material: base.material,
        dielectricPercent: base.dielectricPercent,
        initialSpinDegS: base.initialSpinDegS,
      };
      this.sim.trajectories.push(newTraj);
      this.selectedTrajId = newTraj.id;
      this.actions.onTrajectoriesChanged();
      this.renderDebrisTab();
      this.renderSwarmTab();
    });

    // Add separate orbit
    this.elPanelDebris.querySelector('#btn-add-orbit')?.addEventListener('click', () => {
      if (this.sim.trajectories.length >= 4) return;
      const idx = this.sim.trajectories.length;
      const newTraj: TrajectoryConfig = {
        id: `traj-${Date.now()}`,
        label: `Orbit ${String.fromCharCode(65 + idx)}`,
        color: TRAJECTORY_COLORS[idx % TRAJECTORY_COLORS.length],
        altitudeKm: Math.min(1100, traj.altitudeKm + 190),
        eccentricity: 0.06,
        inclinationDeg: (traj.inclinationDeg + 28) % 82,
        raanDeg: (traj.raanDeg + 75) % 360,
        argPeriapsisDeg: 15,
        initialAnomalyDeg: 40,
        mode: 'cloud',
        particleCount: 24,
        cloudSpread: 0.55,
        debrisDiameterCm: 14,
        material: 'aluminum',
        dielectricPercent: 20,
        initialSpinDegS: 8,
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

    // Catastrophic NASA SBM Breakup trigger
    this.elPanelDebris.querySelector('#btn-debris-breakup')?.addEventListener('click', () => {
      this.sim.triggerHypervelocityBreakup();
    });

    // Target mode buttons
    this.elPanelDebris.querySelectorAll<HTMLButtonElement>('[data-tmode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextMode = btn.dataset.tmode as TargetMode;
        traj.mode = nextMode;
        if (nextMode === 'stage') {
          traj.particleCount = 1;
          if (traj.debrisDiameterCm < 100) traj.debrisDiameterCm = 140;
        } else if (nextMode === 'single') {
          traj.particleCount = 1;
          if (traj.debrisDiameterCm > 60) traj.debrisDiameterCm = 16;
        } else {
          if (traj.particleCount < 10) traj.particleCount = 36;
          if (traj.debrisDiameterCm > 40) traj.debrisDiameterCm = 14;
        }
        this.actions.onTrajectoriesChanged();
        this.renderDebrisTab();
      });
    });

    // Material buttons
    this.elPanelDebris.querySelectorAll<HTMLButtonElement>('[data-mat]').forEach((btn) => {
      btn.addEventListener('click', () => {
        traj.material = btn.dataset.mat as DebrisMaterialId;
        this.actions.onTrajectoriesChanged();
        this.renderDebrisTab();
      });
    });

    this.bindSlider(this.elPanelDebris, 'tr-spin', (v) => {
      traj.initialSpinDegS = v;
      this.actions.onTrajectoriesChanged();
      return `${v.toFixed(1)} °/s`;
    });

    this.bindSlider(this.elPanelDebris, 'tr-size', (v) => {
      traj.debrisDiameterCm = Math.round(v);
      this.actions.onTrajectoriesChanged();
      return `${traj.debrisDiameterCm} cm`;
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
      this.bindSlider(this.elPanelDebris, 'tr-diel', (v) => {
        traj.dielectricPercent = Math.round(v);
        this.actions.onTrajectoriesChanged();
        return `${traj.dielectricPercent}%`;
      });
    }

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
          <span>Velocity Vectors (v)</span>
          <input type="checkbox" id="vis-vel" ${v.showVelocityVectors ? 'checked' : ''} />
        </label>
        <label class="check-row">
          <span>Nominal, Live &amp; Swarm Orbits</span>
          <input type="checkbox" id="vis-orbits" ${v.showOrbitLines ? 'checked' : ''} />
        </label>
        <label class="check-row">
          <span>EM Coils, Ion Plumes &amp; UV Laser</span>
          <input type="checkbox" id="vis-mag" ${v.showMagneticField ? 'checked' : ''} />
        </label>
        <label class="check-row">
          <span>Atmosphere Burn-Up Shell (120 km)</span>
          <input type="checkbox" id="vis-atmo" ${v.showAtmosphereShell ? 'checked' : ''} />
        </label>
        <label class="check-row">
          <span>Point Nemo (SPOUA) Corridor</span>
          <input type="checkbox" id="vis-spoua" ${v.showSpouaZone ? 'checked' : ''} />
        </label>
        <label class="check-row">
          <span>Orbital &amp; Re-Entry Trails</span>
          <input type="checkbox" id="vis-trails" ${v.showTrails ? 'checked' : ''} />
        </label>
        <label class="check-row">
          <span>Flight-Dynamics Strip Chart</span>
          <input type="checkbox" id="vis-chart" ${this.chartVisible ? 'checked' : ''} />
        </label>
      </div>

      <div class="divider"></div>

      <div class="node-callout">
        <strong>Camera Controls:</strong> Drag to orbit, scroll to zoom, right-drag to pan. Switch to <strong>Drone Ring</strong> to inspect 6-DOF stage detumbling, yellow ω vector, antisymmetric ReBCO coils, xenon IBS plumes, and pulsed 355 nm UV ablation.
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
    bindCheck('vis-spoua', 'showSpouaZone');
    bindCheck('vis-trails', 'showTrails');

    (this.elPanelView.querySelector('#vis-chart') as HTMLInputElement).addEventListener(
      'change',
      (e) => {
        this.chartVisible = (e.target as HTMLInputElement).checked;
        this.elChartCard.classList.toggle('hidden', !this.chartVisible);
        this.actions.onChartVisibilityChanged(this.chartVisible);
      }
    );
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

    const apoStr = tel.apogeeKm >= 9000 ? 'ESC' : `${Math.round(tel.apogeeKm)}`;
    this.elAlt.textContent = `${Math.round(tel.perigeeKm)} / ${apoStr} km`;

    this.elSpin.textContent = `${tel.leadSpinDegS.toFixed(1)} °/s`;
    this.elSpin.className = `telem-val${tel.leadSpinDegS <= NET_SAFE_SPIN_DEG_S ? ' good' : ''}`;

    this.elProp.textContent = tel.fuelExhausted ? 'EMPTY' : `${Math.round(tel.propRemainingPct)}%`;
    this.elProp.className = `telem-val ${
      tel.fuelExhausted || tel.propRemainingPct <= 15
        ? 'danger'
        : tel.propRemainingPct <= 38
          ? 'warn'
          : 'good'
    }`;

    this.elSwarmDv.textContent = `${Math.round(tel.swarmDeltaVMs)} m/s`;
    this.elAlumina.textContent = `${tel.aluminaEmittedKg.toFixed(1)} kg`;
    this.elAlumina.className = `telem-val${tel.aluminaEmittedKg >= 25 ? ' warn' : ''}`;

    // Status banner
    this.elStatusBanner.dataset.level = tel.statusLevel;
    this.elStatusText.textContent = tel.statusMessage;

    // Compliance scorecard badges
    this.elCompFuel.className = `comp-badge ${tel.complianceFuel ? 'pass' : 'fail'}`;
    this.elCompFuel.textContent = tel.complianceFuel ? 'FUEL OK' : 'FLAMEOUT';

    this.elCompSafety.className = `comp-badge ${tel.complianceGroundSafety ? 'pass' : 'fail'}`;
    this.elCompSafety.textContent = tel.complianceGroundSafety ? 'Ec < 1e-4' : 'Ec FAIL';

    this.elCompBreakup.className = `comp-badge ${tel.complianceNoBreakup ? 'pass' : 'fail'}`;
    this.elCompBreakup.textContent = tel.complianceNoBreakup ? 'INTACT' : 'KESSLER!';

    // Disposition tally
    this.elTallyOrbit.textContent = String(tel.orbitingCount);
    this.elTallyCaptured.textContent = String(tel.capturedCount);
    this.elTallyBurned.textContent = String(tel.burnedUpCount);
    this.elTallySpoua.textContent = String(tel.spouaSplashCount);
    this.elTallyImpact.textContent = String(tel.groundImpactCount);
    this.elTallySolar.textContent = String(tel.escapedSolarCount);

    // Live EM readout inside Swarm tab (if mounted)
    const elGeo = document.getElementById('em-geo');
    const elTau = document.getElementById('em-tau');
    const elForce = document.getElementById('em-force');
    if (elGeo) elGeo.textContent = `${tel.geomagneticTorqueNm.toFixed(1)} N·m`;
    if (elTau) elTau.textContent = `${tel.peakEddyTorqueNm.toFixed(2)} N·m`;
    if (elForce) elForce.textContent = `${tel.peakEddyForceN.toFixed(3)} N`;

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
            <span class="meter-label">Target Spin ω (≤${NET_SAFE_SPIN_DEG_S}°/s)</span>
            <span class="meter-val" id="m-spin">0.0 °/s</span>
          </div>
          <div class="progress-track"><div class="progress-fill" id="m-spin-bar" style="width:0%"></div></div>
          <div class="meter-row">
            <span class="meter-label">LVLH Rel v (≤${NET_SAFE_REL_SPEED_MS} m/s)</span>
            <span class="meter-val" id="m-relv">0 m/s</span>
          </div>
          <div class="progress-track"><div class="progress-fill" id="m-relv-bar" style="width:0%"></div></div>
          <button type="button" class="action-btn primary" id="btn-deploy-net">Deploy Capture Net</button>
          <button type="button" class="action-btn emerald" id="btn-tug-deorbit" style="display:none">
            Tug De-Orbit → SPOUA (170 m/s)
          </button>
        `;
        this.elStrategyMeter
          .querySelector('#btn-deploy-net')!
          .addEventListener('click', () => this.sim.deployCaptureNetManual());
        this.elStrategyMeter
          .querySelector('#btn-tug-deorbit')!
          .addEventListener('click', () => this.sim.triggerTugDeorbitBurn());
      } else if (mode === 'atmosphere') {
        this.elStrategyMeter.innerHTML = `
          <div class="meter-row">
            <span class="meter-label">NASA Ec Risk (&lt;1e-4)</span>
            <span class="meter-val" id="m-ec">0.0e+0</span>
          </div>
          <div class="meter-row">
            <span class="meter-label">Stratospheric Al₂O₃</span>
            <span class="meter-val" id="m-al2o3">0.0 kg</span>
          </div>
          <label class="check-row" style="padding:2px 0">
            <span>Target Point Nemo (SPOUA)</span>
            <input type="checkbox" id="m-spoua-check" ${this.sim.swarmConfig.targetSpoua ? 'checked' : ''} />
          </label>
          <div class="safety-note" id="m-atmo-note"></div>
        `;
        (this.elStrategyMeter.querySelector('#m-spoua-check') as HTMLInputElement).addEventListener(
          'change',
          (e) => {
            this.sim.swarmConfig.targetSpoua = (e.target as HTMLInputElement).checked;
            this.actions.onVisualsChanged();
          }
        );
      } else {
        this.elStrategyMeter.innerHTML = `
          <div class="meter-row">
            <span class="meter-label">Orbit C₃ Energy</span>
            <span class="meter-val" id="m-c3">-56.0 km²/s²</span>
          </div>
          <div class="meter-row">
            <span class="meter-label">Work / Recoil</span>
            <span class="meter-val" id="m-gj">0.00 GJ</span>
          </div>
          <div class="progress-track"><div class="progress-fill solar" id="m-esc-bar" style="width:0%"></div></div>
          <div class="safety-note" id="m-solar-tier">Bound LEO Orbit</div>
          <button type="button" class="action-btn danger-outline" id="btn-sbm-breakup">
            Simulate Breakup (&gt;40 J/g)
          </button>
        `;
        this.elStrategyMeter
          .querySelector('#btn-sbm-breakup')!
          .addEventListener('click', () => this.sim.triggerHypervelocityBreakup());
      }
    }

    if (mode === 'net') {
      const elSpin = this.elStrategyMeter.querySelector('#m-spin')!;
      const elSpinBar = this.elStrategyMeter.querySelector('#m-spin-bar') as HTMLElement;
      const elRelV = this.elStrategyMeter.querySelector('#m-relv')!;
      const elRelVBar = this.elStrategyMeter.querySelector('#m-relv-bar') as HTMLElement;
      const btnNet = this.elStrategyMeter.querySelector('#btn-deploy-net') as HTMLButtonElement;
      const btnTug = this.elStrategyMeter.querySelector('#btn-tug-deorbit') as HTMLButtonElement;

      const spinSafe = tel.leadSpinDegS <= NET_SAFE_SPIN_DEG_S;
      elSpin.textContent = `${tel.leadSpinDegS.toFixed(1)} °/s`;
      elSpin.className = `meter-val ${spinSafe ? 'good' : tel.leadSpinDegS < 6 ? 'warn' : 'danger'}`;
      const spinPct = Math.min(100, Math.max(4, (1 - Math.min(1, tel.leadSpinDegS / 16)) * 100));
      elSpinBar.style.width = `${spinPct}%`;
      elSpinBar.className = `progress-fill ${spinSafe ? 'good' : tel.leadSpinDegS < 6 ? 'warn' : 'danger'}`;

      const relSafe = tel.relativeSpeedMs <= NET_SAFE_REL_SPEED_MS;
      elRelV.textContent =
        tel.orbitingCount > 0 ? `${tel.relativeSpeedMs.toFixed(1)} m/s` : 'Captured';
      elRelV.className = `meter-val ${
        tel.orbitingCount === 0 || relSafe ? 'good' : tel.relativeSpeedMs < 35 ? 'warn' : 'danger'
      }`;
      const relPct = Math.min(100, Math.max(5, (1 - Math.min(1, tel.relativeSpeedMs / 60)) * 100));
      elRelVBar.style.width = `${relPct}%`;
      elRelVBar.className = `progress-fill ${relSafe ? 'good' : tel.relativeSpeedMs < 35 ? 'warn' : 'danger'}`;

      if (netState === 'towing') {
        btnNet.textContent = 'Towing Target → SPOUA';
      } else if (netState === 'deployed' || netState === 'catching') {
        btnNet.textContent = 'Stow Capture Net';
      } else if (netState === 'breached') {
        btnNet.textContent = 'Net Breached — Re-Arming...';
      } else {
        btnNet.textContent = tel.netSafeToCatch
          ? 'Deploy Capture Net (SAFE)'
          : `Deploy Early (Risk >${NET_SAFE_REL_SPEED_MS} m/s)`;
      }

      btnTug.style.display = tel.capturedCount > 0 && netState !== 'towing' ? 'block' : 'none';
    } else if (mode === 'atmosphere') {
      const elEc = this.elStrategyMeter.querySelector('#m-ec')!;
      const elAl = this.elStrategyMeter.querySelector('#m-al2o3')!;
      const elNote = this.elStrategyMeter.querySelector('#m-atmo-note')!;
      const chk = this.elStrategyMeter.querySelector('#m-spoua-check') as HTMLInputElement;
      if (chk && chk.checked !== this.sim.swarmConfig.targetSpoua) {
        chk.checked = this.sim.swarmConfig.targetSpoua;
      }

      const ecViolated = tel.expectedCasualtyRisk >= NASA_CASUALTY_LIMIT;
      elEc.textContent =
        tel.expectedCasualtyRisk <= 0 ? '0.0e+0' : tel.expectedCasualtyRisk.toExponential(1);
      elEc.className = `meter-val ${ecViolated ? 'danger' : 'good'}`;

      elAl.textContent = `${tel.aluminaEmittedKg.toFixed(1)} kg`;
      elAl.className = `meter-val ${tel.aluminaEmittedKg >= 25 ? 'warn' : ''}`;

      if (ecViolated) {
        elNote.className = 'safety-note danger';
        elNote.textContent = `NASA-STD-8719.14 violation (${tel.groundImpactCount} surviving impact${tel.groundImpactCount > 1 ? 's' : ''})! Enable Point Nemo (SPOUA) corridor.`;
      } else if (this.sim.swarmConfig.targetSpoua) {
        elNote.className = 'safety-note safe';
        elNote.textContent =
          'Controlled SPOUA ocean corridor active: refractory Ti/Steel fragments splash safely near Point Nemo.';
      } else {
        elNote.className = 'safety-note warn';
        elNote.textContent =
          'Uncontrolled demise: Al-6061 burns up (emitting Al₂O₃), but Ti-6Al-4V / Steel risks ground casualty.';
      }
    } else {
      const elC3 = this.elStrategyMeter.querySelector('#m-c3')!;
      const elGj = this.elStrategyMeter.querySelector('#m-gj')!;
      const elEscBar = this.elStrategyMeter.querySelector('#m-esc-bar') as HTMLElement;
      const elTier = this.elStrategyMeter.querySelector('#m-solar-tier')!;

      elC3.textContent = `${tel.c3Km2S2.toFixed(1)} km²/s²`;
      elC3.className = `meter-val ${tel.c3Km2S2 >= 0 ? 'good' : ''}`;
      elGj.textContent = `${tel.disposalEnergyGJ.toFixed(2)} GJ`;
      elEscBar.style.width = `${Math.round(tel.solarEscapeProgressPct)}%`;
      elTier.className = `safety-note ${tel.c3Km2S2 >= 0 ? 'safe' : ''}`;
      elTier.textContent = tel.solarTierLabel;
    }
  }
}
