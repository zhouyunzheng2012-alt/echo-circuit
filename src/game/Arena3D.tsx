import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  buildArenaEnvironment,
  createArenaTextures,
  createEnemyModel,
  createHeroModel,
} from './proceduralAssets';
import { soundEngine } from './soundEngine';
import { HEROES } from '../shared/catalog';
import {
  stepPlayerKinematics,
  type ClientPredictor,
  type SnapshotInterpolator,
} from '../shared/netPrediction';
import type {
  HeroId,
  NetRoomSnapshot,
  PlayerInputPacket,
} from '../shared/types';

export interface Arena3DProps {
  mode: 'title' | 'playing';
  snapshotRef: React.MutableRefObject<NetRoomSnapshot | null>;
  localPlayerIdRef: React.MutableRefObject<string | null>;
  predictorRef: React.MutableRefObject<ClientPredictor>;
  interpolatorRef: React.MutableRefObject<SnapshotInterpolator>;
  getEstimatedServerTime: () => number;
  pausedRef: React.MutableRefObject<boolean>;
  shopOpenRef: React.MutableRefObject<boolean>;
  onSendInput: (input: PlayerInputPacket) => void;
}

interface FloatingNum {
  id: number;
  wx: number;
  wy: number;
  wz: number;
  text: string;
  color: string;
  crit: boolean;
  age: number;
}

interface ParticleSlot {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  scale: number;
  color: THREE.Color;
}

// Pre-allocated scratch helpers (zero GC in render loop)
const _vec3 = new THREE.Vector3();
const _proj = new THREE.Vector3();
const _mat4 = new THREE.Matrix4();
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3();
const _groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const _intersect = new THREE.Vector3();
const _colorScratch = new THREE.Color();

export const Arena3D: React.FC<Arena3DProps> = ({
  mode,
  snapshotRef,
  localPlayerIdRef,
  predictorRef,
  interpolatorRef,
  getEstimatedServerTime,
  pausedRef,
  shopOpenRef,
  onSendInput,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const hudCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const modeRef = useRef(mode);
  modeRef.current = mode;
  const sendInputRef = useRef(onSendInput);
  sendInputRef.current = onSendInput;
  const estTimeRef = useRef(getEstimatedServerTime);
  estTimeRef.current = getEstimatedServerTime;

  useEffect(() => {
    const container = mountRef.current;
    const hudCanvas = hudCanvasRef.current;
    if (!container || !hudCanvas) return;
    const hudCtx = hudCanvas.getContext('2d');

    // Detect Software WebGL (SwiftShader / llvmpipe) strictly from renderer string
    const isSoftwareGl = (() => {
      const probe = document.createElement('canvas').getContext('webgl2');
      if (!probe) return true;
      const ext = probe.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
      const gpu = String(probe.getParameter(param));
      probe.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
      stencil: false,
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.18;
    // Cap pixel ratio at 1.5x so Retina/4K integrated GPUs stay locked at 60-144 FPS
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFShadowMap;

    const initW = container.clientWidth || window.innerWidth;
    const initH = Math.max(1, container.clientHeight || window.innerHeight);
    renderer.setSize(initW, initH);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.appendChild(renderer.domElement);

    // Configure lightweight 2D HUD overlay canvas (zero DOM churn!)
    let viewW = initW;
    let viewH = initH;
    const resizeHudCanvas = (w: number, h: number) => {
      viewW = w;
      viewH = h;
      const dpr = isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 1.5);
      hudCanvas.width = Math.max(1, Math.round(w * dpr));
      hudCanvas.height = Math.max(1, Math.round(h * dpr));
      hudCanvas.style.width = `${w}px`;
      hudCanvas.style.height = `${h}px`;
      if (hudCtx) hudCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resizeHudCanvas(initW, initH);

    let contextLost = false;
    const onContextLost = (e: Event) => {
      e.preventDefault();
      contextLost = true;
    };
    const onContextRestored = () => {
      contextLost = false;
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    const scene = new THREE.Scene();

    // Studio environment IBL reflection
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(44, initW / initH, 0.5, 160);
    camera.position.set(0, 22, 24);
    camera.lookAt(0, 0, 0);

    const textures = createArenaTextures(Math.min(4, renderer.capabilities.getMaxAnisotropy()));
    const env = buildArenaEnvironment(scene, textures, 17.5);
    let currentActTheme = 1;

    // Crisp 3D Floor Aim Reticle for tactile ARPG aiming feedback
    const aimReticle = new THREE.Group();
    const retOuter = new THREE.Mesh(
      new THREE.RingGeometry(0.46, 0.58, 24),
      new THREE.MeshBasicMaterial({
        color: 0xf5c85c,
        transparent: true,
        opacity: 0.78,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    retOuter.rotation.x = -Math.PI / 2;
    const retCenter = new THREE.Mesh(
      new THREE.CircleGeometry(0.11, 12),
      new THREE.MeshBasicMaterial({
        color: 0x6ea8fe,
        transparent: true,
        opacity: 0.9,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    retCenter.rotation.x = -Math.PI / 2;
    aimReticle.add(retOuter, retCenter);
    aimReticle.position.y = 0.07;
    aimReticle.visible = false;
    scene.add(aimReticle);

    // Title showcase idling squad (shown only when no live room snapshot)
    const showcaseGroup = new THREE.Group();
    const showcaseHeroes: { id: HeroId; group: THREE.Group; baseAngle: number }[] = [];
    const heroOrder: HeroId[] = ['lyn', 'viola', 'crow', 'balk'];
    heroOrder.forEach((hId, idx) => {
      const m = createHeroModel(hId, textures.shadowDisc);
      const a = (idx / 4) * Math.PI * 2 + Math.PI / 4;
      m.position.set(Math.cos(a) * 4.2, 0, Math.sin(a) * 4.2);
      m.rotation.y = -a + Math.PI / 2;
      showcaseGroup.add(m);
      showcaseHeroes.push({ id: hId, group: m, baseAngle: a });
    });
    scene.add(showcaseGroup);

    // Live synced entity mesh pools
    const playerMeshes = new Map<
      string,
      { group: THREE.Group; heroId: HeroId; rx: number; rz: number; walkPhase: number }
    >();
    const enemyMeshes = new Map<
      string,
      { group: THREE.Group; archetype: string; rx: number; rz: number }
    >();
    const projMeshes = new Map<
      string,
      { mesh: THREE.Mesh; x: number; z: number; vx: number; vz: number; kind: string }
    >();
    const predictedProjs: {
      mesh: THREE.Mesh;
      x: number;
      z: number;
      vx: number;
      vz: number;
      kind: 'bolt' | 'orb' | 'blade';
      age: number;
      maxAge: number;
    }[] = [];
    const telMeshes = new Map<string, THREE.Mesh>();

    // Cached projectile geometries & material pool (zero shader/material churn!)
    const geoBolt = new THREE.ConeGeometry(0.24, 0.95, 6);
    geoBolt.rotateX(Math.PI / 2);
    const geoOrb = new THREE.IcosahedronGeometry(0.38, 1);
    const geoBlade = new THREE.TorusGeometry(0.55, 0.12, 6, 12);
    geoBlade.rotateX(Math.PI / 2);
    const geoBeam = new THREE.BoxGeometry(0.85, 0.35, 3.6);
    const geoGear = new THREE.TorusGeometry(0.65, 0.18, 6, 10);
    geoGear.rotateX(Math.PI / 2);

    function getProjGeo(kind: string): THREE.BufferGeometry {
      if (kind === 'beam') return geoBeam;
      if (kind === 'blade') return geoBlade;
      if (kind === 'gear') return geoGear;
      if (kind === 'orb') return geoOrb;
      return geoBolt;
    }

    function clearPredictedProjs() {
      for (const g of predictedProjs) {
        scene.remove(g.mesh);
      }
      predictedProjs.length = 0;
    }

    const projMatPool = new Map<string, THREE.MeshBasicMaterial>();
    function getProjMat(color: string): THREE.MeshBasicMaterial {
      let mat = projMatPool.get(color);
      if (!mat) {
        mat = new THREE.MeshBasicMaterial({ color });
        projMatPool.set(color, mat);
      }
      return mat;
    }

    // Zero-GC Pooled Particle Ring Buffer (InstancedMesh, 140 particles)
    const PARTICLE_CAP = 140;
    const partGeo = new THREE.OctahedronGeometry(0.18, 0);
    const partMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const partInst = new THREE.InstancedMesh(partGeo, partMat, PARTICLE_CAP);
    partInst.frustumCulled = false;
    scene.add(partInst);

    const particles: ParticleSlot[] = Array.from({ length: PARTICLE_CAP }, () => ({
      active: false,
      x: 0,
      y: -10,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      life: 0,
      maxLife: 0.5,
      scale: 1,
      color: new THREE.Color(0xfbbf24),
    }));
    let particleCursor = 0;

    function spawnParticles(
      x: number,
      y: number,
      z: number,
      colorHex: string,
      count: number,
      speed = 5,
    ) {
      for (let i = 0; i < count; i++) {
        const slot = particles[particleCursor];
        particleCursor = (particleCursor + 1) % PARTICLE_CAP;
        const a = Math.random() * Math.PI * 2;
        const spd = speed * (0.4 + Math.random() * 0.9);
        slot.active = true;
        slot.x = x;
        slot.y = y;
        slot.z = z;
        slot.vx = Math.cos(a) * spd;
        slot.vy = 2.2 + Math.random() * 4.5;
        slot.vz = Math.sin(a) * spd;
        slot.life = 0.28 + Math.random() * 0.3;
        slot.maxLife = slot.life;
        slot.scale = 0.72 + Math.random() * 0.85;
        slot.color.set(colorHex);
      }
    }

    // Floating damage numbers rendered on zero-DOM-churn 2D canvas
    const floatingNums: FloatingNum[] = [];
    const seenEventIds = new Set<number>();

    // Input & per-frame responsive prediction state
    const keys = new Set<string>();
    let mouseDown = false;
    let pointerClientX = window.innerWidth / 2;
    let pointerClientY = window.innerHeight / 2;
    let aimWorldX = 0;
    let aimWorldZ = -4;
    let inputSeq = 0;
    let inputSendTimer = 0;
    let pendingSkill: PlayerInputPacket['skill'] = undefined;
    let attackJustPressed = false;
    let localAttackCd = 0;
    let localAttackFlash = 0;
    let trauma = 0;
    let camTargetX = 0;
    let camTargetZ = 0;
    let lastSnapshotTick = -1;

    // Smooth per-frame local kinematic cursor (60-144Hz fluid feel between 30Hz network sends)
    let localVisX = 0;
    let localVisZ = 4.5;
    let localVisInit = false;

    const raycaster = new THREE.Raycaster();
    const ndc = new THREE.Vector2();

    function updateAimWorld() {
      const rect = renderer.domElement.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      ndc.x = ((pointerClientX - rect.left) / rect.width) * 2 - 1;
      ndc.y = -((pointerClientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(ndc, camera);
      if (raycaster.ray.intersectPlane(_groundPlane, _intersect)) {
        // Keep aim ray unclamped across the arena rim so cursor direction NEVER bends off-axis
        aimWorldX = Math.max(-80, Math.min(80, _intersect.x));
        aimWorldZ = Math.max(-80, Math.min(80, _intersect.z));
      }
    }

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      const code = e.code;
      keys.add(code);
      if (modeRef.current !== 'playing' || pausedRef.current || shopOpenRef.current) return;
      if (e.repeat) return;

      if (code === 'KeyQ') {
        pendingSkill = 'Q';
        soundEngine.playShot('blade');
      } else if (code === 'KeyE') {
        pendingSkill = 'W';
        soundEngine.playShot('orb');
      } else if (code === 'KeyF') {
        pendingSkill = 'E';
        soundEngine.playShot('orb');
      } else if (code === 'KeyR' || code === 'Digit4') {
        pendingSkill = 'R';
        soundEngine.playShot('beam');
      } else if (code === 'Digit1') {
        pendingSkill = 'ITEM_1';
        soundEngine.playShot('beam');
      } else if (code === 'Digit2') {
        pendingSkill = 'ITEM_2';
        soundEngine.playShot('beam');
      } else if (code === 'Digit3') {
        pendingSkill = 'ITEM_3';
        soundEngine.playShot('beam');
      } else if (code === 'Space') {
        e.preventDefault();
        pendingSkill = 'DASH';
        soundEngine.playDash();
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      keys.delete(e.code);
    };

    const onPointerMove = (e: PointerEvent) => {
      pointerClientX = e.clientX;
      pointerClientY = e.clientY;
    };

    const onPointerDown = (e: PointerEvent) => {
      if (e.target !== renderer.domElement) return;
      if (modeRef.current !== 'playing' || pausedRef.current || shopOpenRef.current) return;
      pointerClientX = e.clientX;
      pointerClientY = e.clientY;
      if (e.button === 0) {
        mouseDown = true;
        attackJustPressed = true;
      } else if (e.button === 2) {
        pendingSkill = 'Q';
        soundEngine.playShot('blade');
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      if (e.button === 0) mouseDown = false;
    };

    const onContextMenu = (e: MouseEvent) => {
      if (e.target === renderer.domElement) e.preventDefault();
    };

    const clearInputs = () => {
      keys.clear();
      mouseDown = false;
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('contextmenu', onContextMenu);
    window.addEventListener('blur', clearInputs);
    document.addEventListener('visibilitychange', clearInputs);

    const ro = new ResizeObserver(() => {
      const w = container.clientWidth || window.innerWidth;
      const h = Math.max(1, container.clientHeight || window.innerHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      resizeHudCanvas(w, h);
    });
    ro.observe(container);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    let frameId = 0;
    let disposed = false;
    let lastTime = performance.now();
    let elapsedTotal = 0;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const st = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (st === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 4);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 32);
        }
      };
      frameId = window.setTimeout(poll, 4);
    }

    function syncSceneFromSnapshot(snap: NetRoomSnapshot, dt: number, isNewTick: boolean) {
      if (snap.act !== currentActTheme) {
        currentActTheme = snap.act;
        env.updateActTheme(snap.act);
      }

      // Spotlight for Koriokch Act 3 Boss
      env.spotlightGroup.visible = snap.spotlightActive;
      if (snap.spotlightActive) {
        env.spotlightGroup.position.set(snap.spotlightX, 0, snap.spotlightZ);
        env.actLights.key.intensity = 0.65;
      } else {
        env.actLights.key.intensity = 1.95;
      }

      // 1. Sync Players (Local = 60-144Hz Per-Frame Smooth Prediction + Reconciliation; Remote = Interpolated)
      const nowPerf = performance.now();
      const activePlayerIds = new Set<string>();
      for (const p of snap.players) {
        activePlayerIds.add(p.id);
        let entry = playerMeshes.get(p.id);
        if (!entry || entry.heroId !== p.heroId) {
          if (entry) scene.remove(entry.group);
          const group = createHeroModel(p.heroId, textures.shadowDisc);
          group.position.set(p.x, 0, p.z);
          scene.add(group);
          entry = { group, heroId: p.heroId, rx: p.x, rz: p.z, walkPhase: 0 };
          playerMeshes.set(p.id, entry);
        }

        const prevX = entry.rx;
        const prevZ = entry.rz;
        const isLocal = p.id === localPlayerIdRef.current;
        let targetAim = p.aimAngle;

        if (isLocal && snap.phase === 'combat' && p.alive) {
          const authPred = predictorRef.current.getRenderPosition(dt);
          if (!localVisInit || Math.hypot(authPred.x - localVisX, authPred.z - localVisZ) > 3.5) {
            localVisX = authPred.x;
            localVisZ = authPred.z;
            localVisInit = true;
          } else {
            // Smoothly pull visual per-frame cursor toward reconciled predictor (zero jitter!)
            const pull = 1 - Math.exp(-16 * dt);
            localVisX += (authPred.x - localVisX) * pull;
            localVisZ += (authPred.z - localVisZ) * pull;
          }
          entry.rx = localVisX;
          entry.rz = localVisZ;
          targetAim = Math.atan2(aimWorldZ - entry.rz, aimWorldX - entry.rx);
        } else {
          if (isLocal) {
            localVisX = p.x;
            localVisZ = p.z;
            localVisInit = true;
          }
          const interp = interpolatorRef.current.samplePlayer(p.id, nowPerf);
          const tx = interp ? interp.x : p.x;
          const tz = interp ? interp.z : p.z;
          const damp = 1 - Math.exp(-20 * dt);
          entry.rx += (tx - entry.rx) * damp;
          entry.rz += (tz - entry.rz) * damp;
          if (interp) targetAim = interp.aimAngle;
        }

        entry.group.position.set(entry.rx, 0, entry.rz);
        entry.group.visible = p.alive;
        entry.group.rotation.y = Math.atan2(Math.cos(targetAim), Math.sin(targetAim)) - Math.PI / 2;

        // Distance-synced walk bob + attack squash/stretch juice
        const distMoved = Math.hypot(entry.rx - prevX, entry.rz - prevZ);
        entry.walkPhase += distMoved * 4.4;
        const body = entry.group.getObjectByName('body');
        if (body) {
          body.position.y = Math.abs(Math.sin(entry.walkPhase)) * 0.15;
          const flashActive = p.attackFlash > 0 || (isLocal && localAttackFlash > 0);
          const recoil = flashActive ? 1.1 : 1.0;
          body.scale.set(recoil, 1 / recoil, recoil);
        }
      }
      for (const [id, entry] of playerMeshes.entries()) {
        if (!activePlayerIds.has(id)) {
          scene.remove(entry.group);
          playerMeshes.delete(id);
        }
      }

      // 2. Sync Enemies (Snapshot Interpolated)
      const activeEnemyIds = new Set<string>();
      for (const e of snap.enemies) {
        activeEnemyIds.add(e.id);
        let entry = enemyMeshes.get(e.id);
        if (!entry || entry.archetype !== e.archetype) {
          if (entry) scene.remove(entry.group);
          const group = createEnemyModel(e.archetype, textures.shadowDisc);
          group.position.set(e.x, 0, e.z);
          scene.add(group);
          entry = { group, archetype: e.archetype, rx: e.x, rz: e.z };
          enemyMeshes.set(e.id, entry);
        }
        const interp = interpolatorRef.current.sampleEnemy(e.id, nowPerf);
        const tx = interp ? interp.x : e.x;
        const tz = interp ? interp.z : e.z;
        const damp = 1 - Math.exp(-18 * dt);
        entry.rx += (tx - entry.rx) * damp;
        entry.rz += (tz - entry.rz) * damp;
        entry.group.position.set(entry.rx, 0, entry.rz);
        const facing = interp ? interp.facing : e.facing;
        entry.group.rotation.y = Math.atan2(Math.cos(facing), Math.sin(facing)) - Math.PI / 2;

        const body = entry.group.getObjectByName('body');
        if (body) {
          if (e.state === 'dying') {
            const p = Math.max(0.05, e.stateTimer / 0.38);
            body.scale.set(1.25 - p * 0.25, p, 1.25 - p * 0.25);
            body.rotation.x = (1 - p) * 1.1;
          } else {
            const windupScale = e.state === 'windup' ? (e.isBoss ? 1.18 : 1.14) : 1.0;
            const flashScale = e.hitFlash > 0 ? 1.11 : 1.0;
            const enragePulse =
              e.isBoss && e.phase === 2 ? 1 + Math.sin(elapsedTotal * 10) * 0.045 : 1.0;
            body.scale.setScalar(windupScale * flashScale * enragePulse);
            body.rotation.x = 0;
          }
          const wheel = body.getObjectByName('bossWheel');
          if (wheel) wheel.rotation.z += dt * (e.phase === 2 ? 4.2 : 1.8);
          const orbitals = body.getObjectByName('bossOrbitals');
          if (orbitals) {
            orbitals.rotation.y += dt * (e.phase === 2 ? -3.4 : -1.6);
            orbitals.rotation.z -= dt * (e.phase === 2 ? 2.8 : 1.3);
          }
          const plates = body.getObjectByName('shellPlates');
          if (plates) plates.visible = !e.shellBroken;
        }
        const aura = entry.group.getObjectByName('bossAuraRing');
        if (aura) {
          aura.rotation.y += dt * (e.phase === 2 ? 2.4 : 1.1);
          const auraScale =
            (e.phase === 2 ? 1.14 : 1.0) +
            Math.sin(elapsedTotal * (e.phase === 2 ? 8 : 4.2)) * 0.06;
          aura.scale.setScalar(e.state === 'dying' ? 0.2 : auraScale);
        }
      }
      for (const [id, entry] of enemyMeshes.entries()) {
        if (!activeEnemyIds.has(id)) {
          scene.remove(entry.group);
          enemyMeshes.delete(id);
        }
      }

      // 3. Sync Projectiles with 60-144Hz Straight-Line Dead-Reckoning & Exact Ray Handoff
      const isCombatPhase = snap.phase === 'combat';
      const activeProjIds = new Set<string>();
      for (const pr of snap.projectiles) {
        activeProjIds.add(pr.id);
        let entry = projMeshes.get(pr.id);
        if (!entry) {
          let spawnX = pr.x;
          let spawnZ = pr.z;

          // Hand off strictly aligned client-predicted ghost (dot > 0.96) projected along true server ray
          if (!pr.fromEnemy && pr.ownerId === localPlayerIdRef.current && predictedProjs.length > 0) {
            const pSpeed = Math.hypot(pr.vx, pr.vz) || 1;
            const pnx = pr.vx / pSpeed;
            const pnz = pr.vz / pSpeed;
            let bestIdx = -1;
            let bestDist = 3.6;
            for (let gi = 0; gi < predictedProjs.length; gi++) {
              const g = predictedProjs[gi];
              if (g.kind !== pr.kind) continue;
              const gSpeed = Math.hypot(g.vx, g.vz) || 1;
              const dot = (g.vx / gSpeed) * pnx + (g.vz / gSpeed) * pnz;
              if (dot < 0.96) continue;
              const d = Math.hypot(g.x - pr.x, g.z - pr.z);
              if (d < bestDist) {
                bestDist = d;
                bestIdx = gi;
              }
            }
            if (bestIdx !== -1) {
              const matched = predictedProjs[bestIdx];
              // Project matched ghost progress strictly onto the authoritative straight line (zero sideways drift!)
              const along = (matched.x - pr.x) * pnx + (matched.z - pr.z) * pnz;
              if (along > -1.2 && along < 2.2) {
                spawnX = pr.x + pnx * along;
                spawnZ = pr.z + pnz * along;
              }
              scene.remove(matched.mesh);
              predictedProjs.splice(bestIdx, 1);
            }
          }

          const mesh = new THREE.Mesh(getProjGeo(pr.kind), getProjMat(pr.color));
          mesh.position.set(spawnX, 0.62, spawnZ);
          scene.add(mesh);
          entry = { mesh, x: spawnX, z: spawnZ, vx: pr.vx, vz: pr.vz, kind: pr.kind };
          projMeshes.set(pr.id, entry);
        } else if (isNewTick) {
          // Keep straight projectiles locked onto their true ray (no sideways drift when mouse moves)
          const oldSpd = Math.hypot(entry.vx, entry.vz) || 1;
          const newSpd = Math.hypot(pr.vx, pr.vz) || 1;
          const dirDot =
            (entry.vx / oldSpd) * (pr.vx / newSpd) +
            (entry.vz / oldSpd) * (pr.vz / newSpd);
          if (pr.orbiting || dirDot < 0.98) {
            // Orbiting, homing, ricochet, or boomerang changed direction -> follow server cleanly
            entry.x = pr.x;
            entry.z = pr.z;
          } else {
            // Straight-flying shot: correct gently along-track only
            const nx = pr.vx / newSpd;
            const nz = pr.vz / newSpd;
            const errX = pr.x - entry.x;
            const errZ = pr.z - entry.z;
            const alongErr = errX * nx + errZ * nz;
            entry.x += nx * alongErr * 0.45;
            entry.z += nz * alongErr * 0.45;
          }
          entry.vx = pr.vx;
          entry.vz = pr.vz;
        }
        // Only dead-reckon projectile motion during active combat (freeze/clear on victory/defeat)
        if (isCombatPhase) {
          entry.x += entry.vx * dt;
          entry.z += entry.vz * dt;
        }
        entry.mesh.position.set(entry.x, 0.62, entry.z);
        if (pr.kind === 'blade' || pr.kind === 'gear') {
          entry.mesh.rotation.y += isCombatPhase ? dt * 15 : 0;
        } else {
          entry.mesh.rotation.y = Math.atan2(entry.vx, entry.vz);
        }
      }
      for (const [id, entry] of projMeshes.entries()) {
        if (!activeProjIds.has(id)) {
          scene.remove(entry.mesh);
          projMeshes.delete(id);
        }
      }

      // 4. Sync Floor Telegraphs & Tactical Media
      const activeTelIds = new Set<string>();
      for (const t of snap.telegraphs) {
        activeTelIds.add(t.id);
        let mesh = telMeshes.get(t.id);
        if (!mesh) {
          let geo: THREE.BufferGeometry;
          if (t.kind === 'line' && t.tx !== undefined && t.tz !== undefined) {
            const len = Math.max(1, Math.hypot(t.tx - t.x, t.tz - t.z));
            geo = new THREE.PlaneGeometry(t.radius * 1.4, len);
          } else if (
            t.kind === 'ring' ||
            t.kind === 'star_halo' ||
            t.kind === 'shield_wall' ||
            t.kind === 'beacon'
          ) {
            geo = new THREE.RingGeometry(Math.max(0.2, t.radius * 0.72), t.radius, 28);
          } else {
            geo = new THREE.CircleGeometry(t.radius, 24);
          }
          const mat = new THREE.MeshBasicMaterial({
            color: t.color,
            transparent: true,
            opacity: t.friendly ? 0.36 : 0.44,
            side: THREE.DoubleSide,
            depthWrite: false,
          });
          mesh = new THREE.Mesh(geo, mat);
          mesh.rotation.x = -Math.PI / 2;
          scene.add(mesh);
          telMeshes.set(t.id, mesh);
        }
        if (t.kind === 'line' && t.tx !== undefined && t.tz !== undefined) {
          mesh.position.set((t.x + t.tx) / 2, 0.05, (t.z + t.tz) / 2);
          mesh.rotation.z = -Math.atan2(t.tx - t.x, t.tz - t.z);
        } else {
          mesh.position.set(t.x, 0.05, t.z);
          if (!t.friendly) {
            const pulse = 0.78 + t.progress * 0.25;
            mesh.scale.setScalar(pulse);
          }
        }
      }
      for (const [id, mesh] of telMeshes.entries()) {
        if (!activeTelIds.has(id)) {
          scene.remove(mesh);
          mesh.geometry.dispose();
          (mesh.material as THREE.Material).dispose();
          telMeshes.delete(id);
        }
      }

      // 5. Consume Damage/Crit/Shell-Break Events -> Particles + Sound + Floating Numbers
      for (const ev of snap.events) {
        if (seenEventIds.has(ev.id)) continue;
        seenEventIds.add(ev.id);
        if (seenEventIds.size > 300) {
          const first = seenEventIds.values().next().value;
          if (first !== undefined) seenEventIds.delete(first);
        }
        if (ev.label === 'SHELL BROKEN!') {
          trauma = Math.min(1, trauma + 0.85);
          soundEngine.playShellBreak();
          spawnParticles(ev.x, 1.4, ev.z, '#fde047', 22, 9);
        } else if (ev.crit) {
          trauma = Math.min(1, trauma + 0.22);
          soundEngine.playHit(true);
          spawnParticles(ev.x, 1.1, ev.z, ev.color, 9, 6);
        } else if (ev.amount > 0 && !ev.heal) {
          spawnParticles(ev.x, 0.9, ev.z, ev.color, 4, 4);
        }

        floatingNums.push({
          id: ev.id,
          wx: ev.x + (Math.random() - 0.5) * 0.6,
          wy: 1.8,
          wz: ev.z,
          text:
            ev.label === 'SHELL BROKEN!'
              ? '破甲!'
              : (ev.label ?? (ev.heal ? `+${ev.amount}` : `${ev.amount}`)),
          color: ev.color,
          crit: ev.crit,
          age: 0,
        });
      }
    }

    /** Zero-DOM-churn 2D Canvas overlay for enemy HP bars, hero tags, and damage pops */
    function renderHudCanvas(snap: NetRoomSnapshot | null, dt: number) {
      if (!hudCtx) return;
      hudCtx.clearRect(0, 0, viewW, viewH);
      if (modeRef.current !== 'playing' || !snap || snap.phase === 'lobby') return;

      // 1. Enemy HP Bars (using smoothly interpolated positions)
      for (const e of snap.enemies) {
        if (e.state === 'dying' || e.isBoss) continue;
        const meshEntry = enemyMeshes.get(e.id);
        const ex = meshEntry ? meshEntry.rx : e.x;
        const ez = meshEntry ? meshEntry.rz : e.z;
        _proj.set(ex, e.radius * 2.1 + 0.85, ez).project(camera);
        if (_proj.z < -1 || _proj.z > 1) continue;
        const sx = (_proj.x * 0.5 + 0.5) * viewW;
        const sy = (-_proj.y * 0.5 + 0.5) * viewH;
        const pct = Math.max(0, Math.min(1, e.hp / Math.max(1, e.maxHp)));

        const bw = 48;
        const bh = 6;
        const bx = Math.round(sx - bw / 2);
        const by = Math.round(sy - bh / 2);
        hudCtx.fillStyle = 'rgba(10, 11, 16, 0.88)';
        hudCtx.fillRect(bx - 1, by - 1, bw + 2, bh + 2);
        hudCtx.fillStyle = e.state === 'windup' ? '#facc15' : '#ef4444';
        hudCtx.fillRect(bx, by, Math.round(bw * pct), bh);
      }

      // 2. Hero Nameplates (using smooth predicted/interpolated coordinates)
      hudCtx.textAlign = 'center';
      hudCtx.textBaseline = 'bottom';
      hudCtx.font = '600 12px "Noto Sans SC", "Plus Jakarta Sans", sans-serif';
      for (const p of snap.players) {
        if (!p.alive) continue;
        const meshEntry = playerMeshes.get(p.id);
        const px = meshEntry ? meshEntry.rx : p.x;
        const pz = meshEntry ? meshEntry.rz : p.z;
        _proj.set(px, 2.45, pz).project(camera);
        if (_proj.z < -1 || _proj.z > 1) continue;
        const sx = (_proj.x * 0.5 + 0.5) * viewW;
        const sy = (-_proj.y * 0.5 + 0.5) * viewH;
        const isMe = p.id === localPlayerIdRef.current;

        hudCtx.lineWidth = 3;
        hudCtx.strokeStyle = 'rgba(0, 0, 0, 0.85)';
        hudCtx.strokeText(p.name, sx, sy);
        hudCtx.fillStyle = isMe ? '#fde68a' : '#e2e8f0';
        hudCtx.fillText(p.name, sx, sy);
      }

      // 3. Punchy Stylized Floating Damage / Crit Numbers
      hudCtx.textBaseline = 'middle';
      for (let i = floatingNums.length - 1; i >= 0; i--) {
        const fn = floatingNums[i];
        fn.age += dt;
        fn.wy += dt * (fn.crit ? 2.4 : 1.85);
        if (fn.age > 0.78) {
          floatingNums.splice(i, 1);
          continue;
        }
        _proj.set(fn.wx, fn.wy, fn.wz).project(camera);
        if (_proj.z < -1 || _proj.z > 1) continue;
        const sx = (_proj.x * 0.5 + 0.5) * viewW;
        const sy = (-_proj.y * 0.5 + 0.5) * viewH;
        const op = Math.max(0, 1 - Math.pow(fn.age / 0.78, 2));
        const popScale = fn.age < 0.12 ? 0.8 + (fn.age / 0.12) * 0.45 : 1.0;
        const pxSize = Math.round((fn.crit ? 19 : 13) * popScale);

        hudCtx.save();
        hudCtx.globalAlpha = op;
        hudCtx.font = `700 ${pxSize}px "JetBrains Mono", "Noto Sans SC", monospace`;
        hudCtx.lineWidth = fn.crit ? 4 : 3;
        hudCtx.strokeStyle = 'rgba(0, 0, 0, 0.9)';
        hudCtx.strokeText(fn.text, sx, sy);
        hudCtx.fillStyle = fn.color;
        hudCtx.fillText(fn.text, sx, sy);
        hudCtx.restore();
      }
    }

    function tick() {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      elapsedTotal += dt;

      if (!contextLost) {
        // Animate flickering braziers
        env.braziers.forEach((b, idx) => {
          b.rotation.y += dt * 2.2;
          const pulse = 0.88 + Math.sin(elapsedTotal * 6 + idx * 1.3) * 0.16;
          b.scale.set(pulse, pulse * 1.2, pulse);
        });

        const snap = snapshotRef.current;
        const inGameplay =
          modeRef.current === 'playing' && snap !== null && snap.phase !== 'lobby';
        showcaseGroup.visible = !inGameplay;
        aimReticle.visible =
          inGameplay && !pausedRef.current && !shopOpenRef.current && snap?.phase === 'combat';

        if (!inGameplay) {
          localVisInit = false;
          localAttackCd = 0;
          localAttackFlash = 0;
          clearPredictedProjs();
          const orbitAngle = elapsedTotal * 0.18;
          camera.position.set(
            Math.cos(orbitAngle) * 23,
            14.5 + Math.sin(elapsedTotal * 0.35) * 1.5,
            Math.sin(orbitAngle) * 23,
          );
          camera.lookAt(0, 1.4, -1.5);

          showcaseHeroes.forEach((sh, i) => {
            const b = sh.group.getObjectByName('body');
            if (b) b.position.y = Math.sin(elapsedTotal * 2.4 + i) * 0.08;
          });

          if (Math.random() < 0.25) {
            spawnParticles(
              (Math.random() - 0.5) * 26,
              0.6,
              (Math.random() - 0.5) * 26,
              '#f5b342',
              1,
              0.8,
            );
          }
        } else if (snap) {
          const isNewTick = snap.serverTick !== lastSnapshotTick;
          lastSnapshotTick = snap.serverTick;

          localAttackCd = Math.max(0, localAttackCd - dt);
          localAttackFlash = Math.max(0, localAttackFlash - dt);

          // Step local visual movement & instant client-predicted projectiles EVERY display frame
          if (!pausedRef.current && !shopOpenRef.current && snap.phase === 'combat') {
            updateAimWorld();
            aimReticle.position.set(aimWorldX, 0.07, aimWorldZ);
            aimReticle.rotation.y = elapsedTotal * 2.2;

            const moveX =
              (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) -
              (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
            const moveZ =
              (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0) -
              (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0);

            const meLocal = snap.players.find((p) => p.id === localPlayerIdRef.current);
            if (meLocal && meLocal.alive) {
              // Immediate per-frame local kinematic step -> zero 30Hz input judder!
              const predState = predictorRef.current.getPredictedState();
              const visStep = stepPlayerKinematics(
                {
                  x: localVisInit ? localVisX : meLocal.x,
                  z: localVisInit ? localVisZ : meLocal.z,
                  vx: predState.vx,
                  vz: predState.vz,
                  dashTimer: predState.dashTimer,
                  dashDirX: predState.dashDirX,
                  dashDirZ: predState.dashDirZ,
                },
                moveX,
                moveZ,
                meLocal.stats.moveSpeed,
                dt,
              );
              localVisX = visStep.x;
              localVisZ = visStep.z;
              localVisInit = true;

              // Instant client-predicted basic shot emission right from weapon muzzle (0ms visual delay!)
              if (mouseDown && localAttackCd <= 0) {
                const comboMult = 1 + (meLocal.comboAttackSpeedBonus ?? 0) / 100;
                const effAtkSpd = Math.max(0.4, meLocal.stats.attackSpeed * comboMult);
                localAttackCd = 1 / effAtkSpd;
                localAttackFlash = 0.12;
                // Flush aim packet immediately on this exact shot frame so server & client share the exact aim ray
                attackJustPressed = true;

                const aimAng = Math.atan2(aimWorldZ - localVisZ, aimWorldX - localVisX);
                const heroAccent = HEROES[meLocal.heroId].accentHex;
                const projKind: 'bolt' | 'orb' | 'blade' =
                  meLocal.heroId === 'crow'
                    ? 'blade'
                    : meLocal.heroId === 'viola'
                      ? 'orb'
                      : 'bolt';
                const projSpeed = meLocal.heroId === 'balk' ? 14 : 23;
                const totalShots = 1 + Math.min(8, meLocal.stats.extraProjectiles);
                const spreadStep = meLocal.stats.focusLaser ? 0.02 : 0.16;
                const muzzleX = localVisX + Math.cos(aimAng) * 0.65;
                const muzzleZ = localVisZ + Math.sin(aimAng) * 0.65;

                for (let si = 0; si < totalShots; si++) {
                  const offset = (si - (totalShots - 1) / 2) * spreadStep;
                  const ang = aimAng + offset;
                  const vx = Math.cos(ang) * projSpeed;
                  const vz = Math.sin(ang) * projSpeed;
                  const mesh = new THREE.Mesh(getProjGeo(projKind), getProjMat(heroAccent));
                  mesh.position.set(muzzleX, 0.62, muzzleZ);
                  mesh.rotation.y = Math.atan2(vx, vz);
                  scene.add(mesh);
                  predictedProjs.push({
                    mesh,
                    x: muzzleX,
                    z: muzzleZ,
                    vx,
                    vz,
                    kind: projKind,
                    age: 0,
                    maxAge: meLocal.heroId === 'balk' ? 0.18 : 0.16,
                  });
                }
                spawnParticles(muzzleX, 0.65, muzzleZ, heroAccent, 3, 4.2);
                soundEngine.playShot(projKind);
              }
            }

            // Advance active client-predicted projectiles until server hands off or TTL expires
            for (let gi = predictedProjs.length - 1; gi >= 0; gi--) {
              const g = predictedProjs[gi];
              g.age += dt;
              g.x += g.vx * dt;
              g.z += g.vz * dt;
              if (g.age >= g.maxAge || Math.hypot(g.x, g.z) > 19) {
                scene.remove(g.mesh);
                predictedProjs.splice(gi, 1);
                continue;
              }
              g.mesh.position.set(g.x, 0.62, g.z);
              if (g.kind === 'blade') {
                g.mesh.rotation.y += dt * 15;
              } else {
                g.mesh.rotation.y = Math.atan2(g.vx, g.vz);
              }
            }

            // Network input packet transmission at 30Hz (flushed immediately on fresh click or skill cast!)
            inputSendTimer += dt;
            if (inputSendTimer >= 1 / 30 || pendingSkill || attackJustPressed) {
              const stepDt = Math.min(0.05, Math.max(1 / 60, inputSendTimer));
              inputSendTimer = 0;
              attackJustPressed = false;
              const seq = ++inputSeq;
              if (meLocal && meLocal.alive) {
                const dashStarted =
                  pendingSkill === 'DASH' && (meLocal.cooldowns[4] ?? 0) <= 0;
                const mag = Math.hypot(moveX, moveZ);
                const dashDirX = mag > 0.05 ? moveX / mag : Math.cos(meLocal.aimAngle);
                const dashDirZ = mag > 0.05 ? moveZ / mag : Math.sin(meLocal.aimAngle);
                predictorRef.current.predictInput({
                  seq,
                  moveX,
                  moveZ,
                  moveSpeed: meLocal.stats.moveSpeed,
                  dt: stepDt,
                  dashStarted,
                  dashDirX,
                  dashDirZ,
                });
              }

              sendInputRef.current({
                seq,
                dt: Number(stepDt.toFixed(4)),
                clientTime: Date.now(),
                clientServerTime: Math.round(estTimeRef.current()),
                moveX,
                moveZ,
                aimX: Number(aimWorldX.toFixed(2)),
                aimZ: Number(aimWorldZ.toFixed(2)),
                attacking: mouseDown,
                skill: pendingSkill,
              });
              pendingSkill = undefined;
            }
          } else {
            if (snap.phase !== 'combat') {
              mouseDown = false;
              attackJustPressed = false;
            }
            if (predictedProjs.length > 0) {
              clearPredictedProjs();
            }
          }

          syncSceneFromSnapshot(snap, dt, isNewTick);

          // Camera smoothly tracks local 60-144Hz predicted position + trauma shake (or celebrates on victory)
          const me =
            snap.players.find((p) => p.id === localPlayerIdRef.current) ?? snap.players[0];
          if (me) {
            const fx =
              me.id === localPlayerIdRef.current && snap.phase === 'combat' && me.alive && localVisInit
                ? localVisX
                : me.x;
            const fz =
              me.id === localPlayerIdRef.current && snap.phase === 'combat' && me.alive && localVisInit
                ? localVisZ
                : me.z;
            const cDamp = 1 - Math.exp(-9.5 * dt);
            camTargetX += (fx - camTargetX) * cDamp;
            camTargetZ += (fz - camTargetZ) * cDamp;
          }
          trauma = Math.max(0, trauma - dt * 2.5);
          const shake = trauma * trauma * 0.65;
          const sx = (Math.random() - 0.5) * shake;
          const sz = (Math.random() - 0.5) * shake;

          if (snap.phase === 'victory') {
            const vAng = elapsedTotal * 0.32;
            camera.position.set(
              camTargetX + Math.cos(vAng) * 14,
              12.5,
              camTargetZ + Math.sin(vAng) * 14,
            );
            camera.lookAt(camTargetX, 1.1, camTargetZ);
          } else {
            camera.position.set(camTargetX + sx, 20.5, camTargetZ + 16.5 + sz);
            camera.lookAt(camTargetX, 0.5, camTargetZ - 1.2);
          }
        }

        // Update pooled particle InstancedMesh (zero GC)
        for (let i = 0; i < PARTICLE_CAP; i++) {
          const slot = particles[i];
          if (!slot.active) {
            _scale.set(0, 0, 0);
            _vec3.set(0, -20, 0);
            _mat4.compose(_vec3, _quat, _scale);
            partInst.setMatrixAt(i, _mat4);
            continue;
          }
          slot.life -= dt;
          if (slot.life <= 0) {
            slot.active = false;
            _scale.set(0, 0, 0);
            _mat4.compose(_vec3.set(0, -20, 0), _quat, _scale);
            partInst.setMatrixAt(i, _mat4);
            continue;
          }
          slot.x += slot.vx * dt;
          slot.y += slot.vy * dt;
          slot.z += slot.vz * dt;
          slot.vy -= 11 * dt;
          if (slot.y < 0.08) {
            slot.y = 0.08;
            slot.vy *= -0.35;
          }
          const s = slot.scale * (slot.life / slot.maxLife);
          _vec3.set(slot.x, slot.y, slot.z);
          _scale.set(s, s, s);
          _mat4.compose(_vec3, _quat, _scale);
          partInst.setMatrixAt(i, _mat4);
          _colorScratch.copy(slot.color);
          partInst.setColorAt(i, _colorScratch);
        }
        partInst.instanceMatrix.needsUpdate = true;
        if (partInst.instanceColor) partInst.instanceColor.needsUpdate = true;

        renderer.render(scene, camera);
        renderHudCanvas(snap, dt);
      }

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    }

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      ro.disconnect();
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('contextmenu', onContextMenu);
      window.removeEventListener('blur', clearInputs);
      document.removeEventListener('visibilitychange', clearInputs);
      clearPredictedProjs();
      for (const m of projMatPool.values()) m.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <div className="fixed inset-0 z-0 overflow-hidden" data-testid="arena-3d-viewport">
      <div ref={mountRef} className="w-full h-full" />
      <canvas
        ref={hudCanvasRef}
        className="fixed inset-0 pointer-events-none z-[5]"
        aria-hidden="true"
      />
    </div>
  );
};
