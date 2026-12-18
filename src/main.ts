import './style.css';
import * as THREE from 'three';
import { DebrisRenderer } from './render/DebrisRenderer';
import { DroneSwarmRenderer } from './render/DroneSwarmMesh';
import { EarthObject } from './render/EarthBuilder';
import { SceneManager } from './render/SceneManager';
import { OrbitalSimulation } from './sim/physics';
import { SCENARIO_PRESETS } from './sim/presets';
import type { CameraMode, DisposalMode, VisualConfig } from './sim/types';
import { ControlPanel } from './ui/ControlPanel';

const canvas = document.getElementById('sim-canvas') as HTMLCanvasElement;

// Boot with the Cloud Pinch or Sketch Single preset — start with Sketch Single (their drawing!)
const initialPreset = SCENARIO_PRESETS[0];
const sim = new OrbitalSimulation(initialPreset);

const visuals: VisualConfig = {
  showVelocityVectors: true,
  showOrbitLines: true,
  showMagneticField: true,
  showAtmosphereShell: true,
  showTrails: true,
  globeStyle: initialPreset.globeStyle ?? 'earth',
};

const sceneManager = new SceneManager(canvas);
const earth = new EarthObject();
const droneSwarm = new DroneSwarmRenderer();
const debrisRenderer = new DebrisRenderer();

sceneManager.scene.add(earth.group);
sceneManager.scene.add(droneSwarm.group);
sceneManager.scene.add(debrisRenderer.group);

let isPaused = false;
let timeScale = 1.0;

function getLeadDebrisPosition(): THREE.Vector3 | null {
  const activeId = sim.swarm.activeTrajectoryId;
  let sum = new THREE.Vector3();
  let count = 0;
  for (const p of sim.particles) {
    if (
      (p.state === 'orbiting' || p.state === 'burning' || p.state === 'escaped_solar') &&
      (!activeId || p.trajectoryId === activeId)
    ) {
      sum.add(p.position);
      count++;
    }
  }
  if (count > 0) return sum.divideScalar(count);
  const fallback = sim.particles.find((p) => p.state !== 'burned_up');
  return fallback ? fallback.position.clone() : null;
}

function syncVisualFlags(): void {
  earth.setStyle(visuals.globeStyle);
  earth.setAtmosphereShell(
    visuals.showAtmosphereShell,
    sim.swarmConfig.disposalMode === 'atmosphere'
  );
  sceneManager.setSolarGuideVisibility(sim.swarmConfig.disposalMode);
}

const ui = new ControlPanel(sim, visuals, {
  onSelectPreset: (presetId: string) => {
    const preset = SCENARIO_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    sim.loadPreset(preset);
    syncVisualFlags();
    ui.setCameraModeUI(preset.cameraMode);
    sceneManager.setCameraMode(
      preset.cameraMode,
      sim.swarm.position,
      sim.swarm.normal,
      getLeadDebrisPosition(),
      sim.swarm.allIntersections[0]?.position ?? null,
      sim.swarmConfig.disposalMode
    );
  },

  onSetDisposalMode: (mode: DisposalMode) => {
    sim.swarmConfig.disposalMode = mode;
    if (mode !== 'net') {
      sim.swarm.netState = 'stowed';
    }
    syncVisualFlags();
  },

  onTogglePlay: () => {
    isPaused = !isPaused;
    ui.setPausedUI(isPaused);
  },

  onReset: () => {
    sim.resetSimulation(true);
    ui.syncModeButtons();
  },

  onToggleSwarm: () => {
    sim.swarmConfig.enabled = !sim.swarmConfig.enabled;
    ui.syncModeButtons();
  },

  onManualPulse: () => {
    sim.triggerManualPulse();
  },

  onSetTimeScale: (scale: number) => {
    timeScale = scale;
  },

  onSetCameraMode: (mode: CameraMode) => {
    sceneManager.setCameraMode(
      mode,
      sim.swarm.position,
      sim.swarm.normal,
      getLeadDebrisPosition(),
      sim.swarm.allIntersections[0]?.position ?? null,
      sim.swarmConfig.disposalMode
    );
  },

  onTrajectoriesChanged: () => {
    sim.respawnAllParticles();
  },

  onVisualsChanged: () => {
    syncVisualFlags();
  },
});

syncVisualFlags();

let prevTime = performance.now();
let uiAccum = 0;

function animate(now: number): void {
  requestAnimationFrame(animate);
  const rawDt = Math.min(0.05, (now - prevTime) / 1000);
  prevTime = now;

  if (!isPaused) {
    sim.step(rawDt, timeScale);
    earth.update(rawDt * timeScale);
  }

  droneSwarm.update(
    isPaused ? 0 : rawDt,
    sim.swarm,
    sim.swarmConfig,
    visuals.showMagneticField
  );

  debrisRenderer.update(
    isPaused ? 0 : rawDt,
    sim.trajectories,
    sim.particles,
    sim.swarm.allIntersections,
    sim.swarm.activeTrajectoryId,
    visuals
  );

  sceneManager.updateCamera(
    rawDt,
    sim.swarm.position,
    getLeadDebrisPosition(),
    sim.swarm.allIntersections[0]?.position ?? null
  );

  sceneManager.render();

  // Throttle DOM telemetry updates to ~15Hz for crisp smooth framerate
  uiAccum += rawDt;
  if (uiAccum >= 0.065) {
    uiAccum = 0;
    ui.updateTelemetry(sim.getTelemetry());
  }
}

ui.updateTelemetry(sim.getTelemetry());
requestAnimationFrame(animate);
