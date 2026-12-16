import * as THREE from 'three';
import type { EnemyArchetype, HeroId } from '../shared/types';

// Open-source CC0-inspired procedural PBR textures & composite 3-12 part 3D models.
// Zero external asset URLs — works 100% offline over Wi-Fi LAN with zero 404s.

export interface ArenaTextures {
  floorAlbedo: THREE.CanvasTexture;
  floorBump: THREE.CanvasTexture;
  runeDecal: THREE.CanvasTexture;
  shadowDisc: THREE.CanvasTexture;
}

export function createArenaTextures(maxAniso: number): ArenaTextures {
  // 1. Cobbled Obsidian & Brass Tile Floor (512x512 seamless)
  const floorCanvas = document.createElement('canvas');
  floorCanvas.width = 512;
  floorCanvas.height = 512;
  const fCtx = floorCanvas.getContext('2d')!;
  fCtx.fillStyle = '#1b1d24';
  fCtx.fillRect(0, 0, 512, 512);

  const tiles = 8;
  const cell = 512 / tiles;
  for (let y = 0; y < tiles; y++) {
    for (let x = 0; x < tiles; x++) {
      const shade = 26 + ((x * 7 + y * 13) % 14);
      const warm = (x + y) % 2 === 0 ? 3 : 0;
      fCtx.fillStyle = `rgb(${shade + warm}, ${shade + 1}, ${shade + 7})`;
      fCtx.fillRect(x * cell + 3, y * cell + 3, cell - 6, cell - 6);

      // Subtle bevel edge
      fCtx.strokeStyle = 'rgba(205, 175, 110, 0.14)';
      fCtx.lineWidth = 1.5;
      fCtx.strokeRect(x * cell + 4.5, y * cell + 4.5, cell - 9, cell - 9);

      // Fine stone speckle
      for (let k = 0; k < 16; k++) {
        const sx = x * cell + 6 + ((k * 37 + x * 19) % (cell - 12));
        const sy = y * cell + 6 + ((k * 23 + y * 31) % (cell - 12));
        fCtx.fillStyle = k % 2 === 0 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.08)';
        fCtx.fillRect(sx, sy, 3, 3);
      }
    }
  }
  // Subtle brass inlay cross lines
  fCtx.strokeStyle = 'rgba(196, 154, 78, 0.22)';
  fCtx.lineWidth = 2;
  fCtx.beginPath();
  fCtx.moveTo(0, 256);
  fCtx.lineTo(512, 256);
  fCtx.moveTo(256, 0);
  fCtx.lineTo(256, 512);
  fCtx.stroke();

  const floorAlbedo = new THREE.CanvasTexture(floorCanvas);
  floorAlbedo.colorSpace = THREE.SRGBColorSpace;
  floorAlbedo.wrapS = THREE.RepeatWrapping;
  floorAlbedo.wrapT = THREE.RepeatWrapping;
  floorAlbedo.repeat.set(6, 6);
  floorAlbedo.anisotropy = maxAniso;

  // 2. Grayscale Bump / Micro-Relief Map
  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = 512;
  bumpCanvas.height = 512;
  const bCtx = bumpCanvas.getContext('2d')!;
  bCtx.fillStyle = '#202020';
  bCtx.fillRect(0, 0, 512, 512);
  for (let y = 0; y < tiles; y++) {
    for (let x = 0; x < tiles; x++) {
      bCtx.fillStyle = '#c8c8c8';
      bCtx.fillRect(x * cell + 4, y * cell + 4, cell - 8, cell - 8);
      bCtx.strokeStyle = '#707070';
      bCtx.lineWidth = 2;
      bCtx.strokeRect(x * cell + 5, y * cell + 5, cell - 10, cell - 10);
    }
  }
  const floorBump = new THREE.CanvasTexture(bumpCanvas);
  floorBump.wrapS = THREE.RepeatWrapping;
  floorBump.wrapT = THREE.RepeatWrapping;
  floorBump.repeat.set(6, 6);
  floorBump.anisotropy = maxAniso;

  // 3. Center Clockwork Circuit Medallion Decal
  const runeCanvas = document.createElement('canvas');
  runeCanvas.width = 512;
  runeCanvas.height = 512;
  const rCtx = runeCanvas.getContext('2d')!;
  rCtx.clearRect(0, 0, 512, 512);
  rCtx.translate(256, 256);

  const drawRing = (r: number, lw: number, color: string) => {
    rCtx.strokeStyle = color;
    rCtx.lineWidth = lw;
    rCtx.beginPath();
    rCtx.arc(0, 0, r, 0, Math.PI * 2);
    rCtx.stroke();
  };
  drawRing(236, 6, 'rgba(218, 174, 88, 0.72)');
  drawRing(218, 2, 'rgba(218, 174, 88, 0.4)');
  drawRing(164, 4, 'rgba(130, 185, 255, 0.45)');
  drawRing(96, 3, 'rgba(218, 174, 88, 0.65)');

  // Clockwork gear teeth around ring
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    rCtx.save();
    rCtx.rotate(a);
    rCtx.fillStyle = i % 2 === 0 ? 'rgba(218, 174, 88, 0.6)' : 'rgba(140, 195, 255, 0.35)';
    rCtx.fillRect(198, -4, 18, 8);
    if (i % 3 === 0) {
      rCtx.strokeStyle = 'rgba(218, 174, 88, 0.35)';
      rCtx.lineWidth = 2;
      rCtx.beginPath();
      rCtx.moveTo(96, 0);
      rCtx.lineTo(164, 0);
      rCtx.stroke();
    }
    rCtx.restore();
  }

  // 4 Quadrant compass diamonds
  const qColors = ['#e8a848', '#6ea8fe', '#4fd1a5', '#e06c55'];
  for (let q = 0; q < 4; q++) {
    rCtx.save();
    rCtx.rotate((q * Math.PI) / 2);
    rCtx.fillStyle = qColors[q];
    rCtx.beginPath();
    rCtx.moveTo(164, -10);
    rCtx.lineTo(182, 0);
    rCtx.lineTo(164, 10);
    rCtx.lineTo(146, 0);
    rCtx.closePath();
    rCtx.fill();
    rCtx.restore();
  }

  const runeDecal = new THREE.CanvasTexture(runeCanvas);
  runeDecal.colorSpace = THREE.SRGBColorSpace;
  runeDecal.anisotropy = maxAniso;

  // 4. Soft Radial Contact Shadow Disc
  const shCanvas = document.createElement('canvas');
  shCanvas.width = 128;
  shCanvas.height = 128;
  const sCtx = shCanvas.getContext('2d')!;
  const grad = sCtx.createRadialGradient(64, 64, 6, 64, 64, 60);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.72)');
  grad.addColorStop(0.65, 'rgba(0, 0, 0, 0.28)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0.0)');
  sCtx.fillStyle = grad;
  sCtx.fillRect(0, 0, 128, 128);
  const shadowDisc = new THREE.CanvasTexture(shCanvas);

  return { floorAlbedo, floorBump, runeDecal, shadowDisc };
}

function addContactShadow(
  group: THREE.Group,
  shadowTex: THREE.CanvasTexture,
  radius: number,
): void {
  const mat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    opacity: 0.75,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(new THREE.CircleGeometry(radius, 20), mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.02;
  group.add(mesh);
}

// ============================================================================
// COMPOSITE 6-10 PART HERO MODELS (Pivoted at Bottom-Center y=0)
// ============================================================================
export function createHeroModel(
  heroId: HeroId,
  shadowTex: THREE.CanvasTexture,
): THREE.Group {
  const root = new THREE.Group();
  addContactShadow(root, shadowTex, 0.95);

  const palettes: Record<
    HeroId,
    { cloth: number; metal: number; accent: number; trim: number }
  > = {
    lyn: { cloth: 0x262938, metal: 0xb88b4a, accent: 0xf5b342, trim: 0x4b5563 },
    viola: { cloth: 0x1e2545, metal: 0x94a3b8, accent: 0x6ea8fe, trim: 0xc084fc },
    crow: { cloth: 0x162426, metal: 0x475569, accent: 0x4fd1a5, trim: 0x10b981 },
    balk: { cloth: 0x3b1f1c, metal: 0x8b6c5c, accent: 0xe06c55, trim: 0xd97706 },
    ares: { cloth: 0x2b1712, metal: 0x57534e, accent: 0xf97316, trim: 0xdc2626 },
    seraph: { cloth: 0x162b40, metal: 0xdbeafe, accent: 0x38bdf8, trim: 0xf5c969 },
  };
  const pal = palettes[heroId];

  const clothMat = new THREE.MeshStandardMaterial({
    color: pal.cloth,
    roughness: 0.82,
    metalness: 0.08,
  });
  const armorMat = new THREE.MeshStandardMaterial({
    color: pal.metal,
    roughness: 0.3,
    metalness: 0.85,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: pal.accent,
    emissive: pal.accent,
    emissiveIntensity: 0.95,
    roughness: 0.2,
    metalness: 0.3,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: pal.trim,
    roughness: 0.45,
    metalness: 0.55,
  });

  // Ground selection ring
  const ringMat = new THREE.MeshBasicMaterial({
    color: pal.accent,
    transparent: true,
    opacity: 0.65,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.68, 0.82, 28), ringMat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.03;
  root.add(ring);

  // Body pivot for walk-bob & recoil
  const body = new THREE.Group();
  body.name = 'body';
  root.add(body);

  const isHeavy = heroId === 'balk' || heroId === 'ares';
  const torsoW = isHeavy ? 0.76 : heroId === 'seraph' ? 0.64 : 0.54;
  const torsoH = isHeavy ? 0.88 : 0.78;

  // 1. Boots / Lower Greaves
  const bootGeo = new THREE.BoxGeometry(0.22, 0.38, 0.28);
  const leftBoot = new THREE.Mesh(bootGeo, armorMat);
  leftBoot.position.set(-0.18, 0.19, 0);
  leftBoot.castShadow = true;
  const rightBoot = new THREE.Mesh(bootGeo, armorMat);
  rightBoot.position.set(0.18, 0.19, 0);
  rightBoot.castShadow = true;
  body.add(leftBoot, rightBoot);

  // 2. Cloak / Lower Tunic
  const tunic = new THREE.Mesh(
    new THREE.CylinderGeometry(torsoW * 0.48, torsoW * 0.72, 0.58, 8),
    clothMat,
  );
  tunic.position.y = 0.56;
  tunic.castShadow = true;
  body.add(tunic);

  // 3. Armored Cuirass / Torso
  const torso = new THREE.Mesh(
    new THREE.BoxGeometry(torsoW, torsoH * 0.78, isHeavy ? 0.56 : 0.42),
    armorMat,
  );
  torso.position.y = 1.02;
  torso.castShadow = true;
  body.add(torso);

  // 4. Emissive Circuit Core on Chest
  const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), accentMat);
  core.position.set(0, 1.08, isHeavy ? 0.3 : 0.23);
  body.add(core);

  // 5. Left & Right Shoulder Pauldrons
  const pauldronGeo = new THREE.DodecahedronGeometry(isHeavy ? 0.28 : 0.2, 0);
  const leftPauldron = new THREE.Mesh(pauldronGeo, trimMat);
  leftPauldron.position.set(-(torsoW * 0.62), 1.24, 0);
  const rightPauldron = new THREE.Mesh(pauldronGeo, trimMat);
  rightPauldron.position.set(torsoW * 0.62, 1.24, 0);
  body.add(leftPauldron, rightPauldron);

  // 6. Head & Helm / Hood + Emissive Visor
  const head = new THREE.Mesh(
    new THREE.SphereGeometry(isHeavy ? 0.27 : 0.24, 14, 12),
    clothMat,
  );
  head.position.y = 1.54;
  head.castShadow = true;
  body.add(head);

  const helmCrest = new THREE.Mesh(
    new THREE.ConeGeometry(0.24, 0.36, 6),
    armorMat,
  );
  helmCrest.position.set(0, 1.76, -0.04);
  helmCrest.rotation.x = -0.25;
  body.add(helmCrest);

  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.08, 0.12), accentMat);
  visor.position.set(0, 1.56, 0.2);
  body.add(visor);

  // 7. Signature Hero Weapon Group
  const weapon = new THREE.Group();
  weapon.name = 'weapon';
  weapon.position.set(torsoW * 0.65, 1.0, 0.25);
  body.add(weapon);

  if (heroId === 'lyn') {
    // Prism Split Crossbow
    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.14, 0.95), armorMat);
    const limbs = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.08, 0.14), trimMat);
    limbs.position.z = 0.32;
    const prism = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), accentMat);
    prism.position.set(0, 0.09, 0.35);
    weapon.add(stock, limbs, prism);
  } else if (heroId === 'viola') {
    // Floating Astral Astrolabe Staff
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 1.7, 8), armorMat);
    shaft.position.y = 0.1;
    const ringOuter = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.035, 8, 20), trimMat);
    ringOuter.position.y = 1.05;
    const starOrb = new THREE.Mesh(new THREE.IcosahedronGeometry(0.14, 0), accentMat);
    starOrb.position.y = 1.05;
    weapon.add(shaft, ringOuter, starOrb);
  } else if (heroId === 'crow') {
    // Twin Shadow Scythes (both hands!)
    const makeScythe = () => {
      const g = new THREE.Group();
      const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.15, 6), trimMat);
      handle.rotation.x = Math.PI / 2;
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.42, 0.72), accentMat);
      blade.position.set(0, 0.18, 0.45);
      blade.rotation.x = 0.4;
      g.add(handle, blade);
      return g;
    };
    weapon.add(makeScythe());
    const offhand = makeScythe();
    offhand.position.set(-torsoW * 1.3, 0, 0);
    weapon.add(offhand);
  } else if (heroId === 'ares') {
    // Blazing Molten Greatsword + Berserker Horns
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, 0.52, 8), trimMat);
    grip.rotation.x = Math.PI / 2.4;
    const guard = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.1, 0.12), trimMat);
    guard.position.set(0, 0.14, 0.24);
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.08, 1.55), armorMat);
    blade.position.set(0, 0.28, 0.96);
    blade.rotation.x = -0.18;
    const magmaEdge = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.04, 1.45), accentMat);
    magmaEdge.position.set(0, 0.28, 0.98);
    magmaEdge.rotation.x = -0.18;
    weapon.add(grip, guard, blade, magmaEdge);

    // Twin Berserker Helm Horns
    const hornGeo = new THREE.ConeGeometry(0.08, 0.42, 6);
    const hornL = new THREE.Mesh(hornGeo, accentMat);
    hornL.position.set(-0.22, 1.72, 0.04);
    hornL.rotation.z = 0.55;
    const hornR = new THREE.Mesh(hornGeo, accentMat);
    hornR.position.set(0.22, 1.72, 0.04);
    hornR.rotation.z = -0.55;
    body.add(hornL, hornR);
  } else if (heroId === 'seraph') {
    // Radiant Frost-Light Halberd + Floating Wing Halo
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.048, 1.85, 8), trimMat);
    shaft.rotation.x = Math.PI / 2.8;
    const spearHead = new THREE.Mesh(new THREE.OctahedronGeometry(0.2, 0), accentMat);
    spearHead.scale.set(0.6, 0.6, 2.2);
    spearHead.position.set(0, 0.46, 0.85);
    const crossBlade = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.08, 0.26), armorMat);
    crossBlade.position.set(0, 0.38, 0.62);
    weapon.add(shaft, spearHead, crossBlade);

    // Floating Paladin Halo behind shoulders
    const halo = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.035, 8, 24), accentMat);
    halo.position.set(0, 1.52, -0.32);
    body.add(halo);
  } else {
    // Balk: Forge Hammer + Tower Aegis Shield
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.35, 8), trimMat);
    handle.rotation.x = Math.PI / 2.6;
    const headBlock = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.34, 0.56), armorMat);
    headBlock.position.set(0, 0.32, 0.52);
    const moltenEdge = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.12, 0.59), accentMat);
    moltenEdge.position.set(0, 0.32, 0.52);
    weapon.add(handle, headBlock, moltenEdge);

    // Shield on left arm
    const shield = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.1, 0.72), armorMat);
    shield.position.set(-torsoW * 1.35, -0.05, 0.2);
    const shieldRune = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.55, 0.22), accentMat);
    shieldRune.position.set(-torsoW * 1.35, -0.05, 0.2);
    weapon.add(shield, shieldRune);
  }

  // Flowing Rear Cape
  const cape = new THREE.Mesh(new THREE.BoxGeometry(torsoW * 0.9, 1.05, 0.08), clothMat);
  cape.position.set(0, 0.85, -0.28);
  cape.rotation.x = 0.18;
  body.add(cape);

  return root;
}

// ============================================================================
// COMPOSITE 5-10 PART ENEMY & BOSS MODELS (Pivoted at Bottom-Center y=0)
// ============================================================================
export function createEnemyModel(
  archetype: EnemyArchetype,
  shadowTex: THREE.CanvasTexture,
): THREE.Group {
  const root = new THREE.Group();

  const isBoss = archetype.startsWith('boss_');
  const shadowR = isBoss ? 2.1 : archetype === 'charger' ? 1.25 : 0.85;
  addContactShadow(root, shadowTex, shadowR);

  const body = new THREE.Group();
  body.name = 'body';
  root.add(body);

  const darkIron = new THREE.MeshStandardMaterial({ color: 0x2a2630, roughness: 0.72, metalness: 0.45 });
  const brass = new THREE.MeshStandardMaterial({ color: 0xb08642, roughness: 0.28, metalness: 0.88 });
  const crimson = new THREE.MeshStandardMaterial({
    color: 0xe64949,
    emissive: 0xc92a2a,
    emissiveIntensity: 0.9,
    roughness: 0.25,
    metalness: 0.2,
  });
  const violet = new THREE.MeshStandardMaterial({
    color: 0xa855f7,
    emissive: 0x9333ea,
    emissiveIntensity: 0.85,
    roughness: 0.22,
    metalness: 0.3,
  });
  const frost = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0284c7,
    emissiveIntensity: 0.9,
    roughness: 0.18,
    metalness: 0.35,
  });

  if (archetype === 'swarmer') {
    // Clockwork Hound / Spider Automaton (6 parts)
    const thorax = new THREE.Mesh(new THREE.OctahedronGeometry(0.48, 0), darkIron);
    thorax.scale.set(1.0, 0.72, 1.35);
    thorax.position.y = 0.55;
    const gearBack = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.06, 6, 12), brass);
    gearBack.rotation.x = Math.PI / 2;
    gearBack.position.y = 0.85;
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), crimson);
    eye.position.set(0, 0.62, 0.52);
    body.add(thorax, gearBack, eye);
    for (let s = -1; s <= 1; s += 2) {
      for (let f = -1; f <= 1; f += 2) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.03, 0.65, 6), brass);
        leg.position.set(s * 0.45, 0.32, f * 0.32);
        leg.rotation.z = s * 0.45;
        body.add(leg);
      }
    }
  } else if (archetype === 'spitter') {
    // Floating Arcane Obelisk Turret (5 parts)
    const spire = new THREE.Mesh(new THREE.ConeGeometry(0.45, 1.55, 4), darkIron);
    spire.position.y = 1.2;
    const baseCone = new THREE.Mesh(new THREE.ConeGeometry(0.45, 0.65, 4), darkIron);
    baseCone.rotation.x = Math.PI;
    baseCone.position.y = 0.45;
    const coreRing = new THREE.Mesh(new THREE.TorusGeometry(0.58, 0.06, 8, 18), brass);
    coreRing.position.y = 1.15;
    coreRing.rotation.x = 0.45;
    const eye = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), violet);
    eye.position.set(0, 1.15, 0.36);
    body.add(spire, baseCone, coreRing, eye);
  } else if (archetype === 'charger') {
    // Circus Iron Lion Charger (8 parts)
    const torso = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.85, 1.65), darkIron);
    torso.position.y = 0.88;
    const mane = new THREE.Mesh(new THREE.DodecahedronGeometry(0.68, 0), brass);
    mane.position.set(0, 1.12, 0.65);
    const snout = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.44, 0.55), darkIron);
    snout.position.set(0, 1.04, 1.12);
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.14, 0.16), crimson);
    visor.position.set(0, 1.18, 1.24);
    body.add(torso, mane, snout, visor);
    for (const sx of [-0.42, 0.42]) {
      for (const sz of [-0.55, 0.55]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.65, 0.26), brass);
        leg.position.set(sx, 0.33, sz);
        body.add(leg);
      }
    }
  } else if (archetype === 'splitter' || archetype === 'mini_splitter') {
    // Fission Jellyfish Core (5 parts)
    const s = archetype === 'mini_splitter' ? 0.58 : 1.0;
    const bell = new THREE.Mesh(
      new THREE.SphereGeometry(0.72 * s, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.62),
      violet,
    );
    bell.position.y = 1.05 * s;
    const nucleus = new THREE.Mesh(new THREE.OctahedronGeometry(0.35 * s, 0), frost);
    nucleus.position.y = 0.88 * s;
    body.add(bell, nucleus);
    for (let t = 0; t < 4; t++) {
      const a = (t / 4) * Math.PI * 2;
      const tent = new THREE.Mesh(new THREE.CylinderGeometry(0.06 * s, 0.02 * s, 0.78 * s, 6), brass);
      tent.position.set(Math.cos(a) * 0.34 * s, 0.52 * s, Math.sin(a) * 0.34 * s);
      body.add(tent);
    }
  } else if (archetype === 'boss_ironmaw') {
    // Act 1 Boss: Iron Maw Titan — towering 1.42x war-furnace colossus + crimson floor aura
    const auraGroup = new THREE.Group();
    auraGroup.name = 'bossAuraRing';
    const outerAura = new THREE.Mesh(
      new THREE.RingGeometry(2.35, 2.75, 36),
      new THREE.MeshBasicMaterial({ color: 0xef4444, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false }),
    );
    outerAura.rotation.x = -Math.PI / 2;
    outerAura.position.y = 0.04;
    const innerAura = new THREE.Mesh(
      new THREE.RingGeometry(1.55, 1.72, 24),
      new THREE.MeshBasicMaterial({ color: 0xf97316, transparent: true, opacity: 0.42, side: THREE.DoubleSide, depthWrite: false }),
    );
    innerAura.rotation.x = -Math.PI / 2;
    innerAura.position.y = 0.045;
    auraGroup.add(outerAura, innerAura);
    root.add(auraGroup);

    const colossus = new THREE.Group();
    colossus.scale.setScalar(1.42);
    const pelvis = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.35, 1.05, 8), darkIron);
    pelvis.position.y = 0.9;
    const chest = new THREE.Mesh(new THREE.BoxGeometry(2.45, 1.75, 1.65), brass);
    chest.position.y = 2.2;
    const jaw = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.72, 1.25), darkIron);
    jaw.position.set(0, 2.4, 0.85);
    const furnace = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.45, 0.28), crimson);
    furnace.position.set(0, 2.4, 1.44);
    const crown = new THREE.Mesh(new THREE.TorusGeometry(1.08, 0.18, 8, 18), crimson);
    crown.rotation.x = Math.PI / 2;
    crown.position.y = 3.25;
    const smokestackL = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.28, 1.1, 8), darkIron);
    smokestackL.position.set(-0.95, 3.45, -0.45);
    const smokestackR = smokestackL.clone();
    smokestackR.position.x = 0.95;
    colossus.add(pelvis, chest, jaw, furnace, crown, smokestackL, smokestackR);
    for (const s of [-1, 1]) {
      const shoulder = new THREE.Mesh(new THREE.DodecahedronGeometry(0.68, 0), brass);
      shoulder.position.set(s * 1.55, 2.85, 0.05);
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.72, 2.05, 0.78), darkIron);
      arm.position.set(s * 1.62, 1.72, 0.28);
      const fist = new THREE.Mesh(new THREE.DodecahedronGeometry(0.65, 0), crimson);
      fist.position.set(s * 1.68, 0.65, 0.55);
      colossus.add(shoulder, arm, fist);
    }
    body.add(colossus);
  } else if (archetype === 'boss_lich') {
    // Act 2 Boss: Abyssal Lich — towering 1.45x frost archon with orbiting crystal pylons + cryo aura
    const auraGroup = new THREE.Group();
    auraGroup.name = 'bossAuraRing';
    const outerAura = new THREE.Mesh(
      new THREE.RingGeometry(2.2, 2.6, 36),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.58, side: THREE.DoubleSide, depthWrite: false }),
    );
    outerAura.rotation.x = -Math.PI / 2;
    outerAura.position.y = 0.04;
    const innerAura = new THREE.Mesh(
      new THREE.RingGeometry(1.4, 1.56, 24),
      new THREE.MeshBasicMaterial({ color: 0xa855f7, transparent: true, opacity: 0.45, side: THREE.DoubleSide, depthWrite: false }),
    );
    innerAura.rotation.x = -Math.PI / 2;
    innerAura.position.y = 0.045;
    auraGroup.add(outerAura, innerAura);
    root.add(auraGroup);

    const archon = new THREE.Group();
    archon.scale.setScalar(1.45);
    const robe = new THREE.Mesh(new THREE.ConeGeometry(1.35, 2.8, 8), darkIron);
    robe.position.y = 1.5;
    const ribcage = new THREE.Mesh(new THREE.CylinderGeometry(0.82, 0.6, 1.2, 8), brass);
    ribcage.position.y = 2.35;
    const skull = new THREE.Mesh(new THREE.IcosahedronGeometry(0.58, 0), frost);
    skull.position.y = 3.25;
    const halo = new THREE.Mesh(new THREE.TorusGeometry(1.65, 0.12, 8, 24), frost);
    halo.name = 'bossWheel';
    halo.position.y = 3.05;
    halo.rotation.x = 0.25;
    const crown1 = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.88, 4), brass);
    crown1.position.set(-0.46, 3.88, 0);
    const crown2 = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.88, 4), brass);
    crown2.position.set(0.46, 3.88, 0);
    const pylons = new THREE.Group();
    pylons.name = 'bossOrbitals';
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * Math.PI * 2;
      const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), frost);
      crystal.position.set(Math.cos(a) * 1.75, 2.35, Math.sin(a) * 1.75);
      pylons.add(crystal);
    }
    archon.add(robe, ribcage, skull, halo, crown1, crown2, pylons);
    body.add(archon);
  } else {
    // Act 3 Final Boss: Koriokch, Puppet Sovereign — massive 1.48x sovereign with dual clockwork halos + golden-crimson floor aura
    const auraGroup = new THREE.Group();
    auraGroup.name = 'bossAuraRing';
    const outerAura = new THREE.Mesh(
      new THREE.RingGeometry(2.75, 3.25, 42),
      new THREE.MeshBasicMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.62, side: THREE.DoubleSide, depthWrite: false }),
    );
    outerAura.rotation.x = -Math.PI / 2;
    outerAura.position.y = 0.04;
    const innerAura = new THREE.Mesh(
      new THREE.RingGeometry(1.85, 2.08, 30),
      new THREE.MeshBasicMaterial({ color: 0xef4444, transparent: true, opacity: 0.5, side: THREE.DoubleSide, depthWrite: false }),
    );
    innerAura.rotation.x = -Math.PI / 2;
    innerAura.position.y = 0.045;
    auraGroup.add(outerAura, innerAura);
    root.add(auraGroup);

    const sovereign = new THREE.Group();
    sovereign.scale.setScalar(1.48);
    const baseDress = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 2.08, 1.9, 10), darkIron);
    baseDress.position.y = 0.98;
    const torso = new THREE.Mesh(new THREE.BoxGeometry(2.35, 1.9, 1.55), brass);
    torso.position.y = 2.55;
    const mask = new THREE.Mesh(new THREE.DodecahedronGeometry(0.84, 0), brass);
    mask.position.set(0, 3.92, 0.15);
    const eyes = new THREE.Mesh(new THREE.BoxGeometry(1.08, 0.26, 0.28), crimson);
    eyes.position.set(0, 3.98, 0.86);
    // Dual Spinning Clockwork Halos on back!
    const wheel = new THREE.Mesh(new THREE.TorusGeometry(2.45, 0.2, 8, 28), brass);
    wheel.name = 'bossWheel';
    wheel.position.set(0, 2.9, -0.9);
    const innerWheel = new THREE.Mesh(new THREE.TorusGeometry(1.65, 0.14, 8, 22), crimson);
    innerWheel.name = 'bossOrbitals';
    innerWheel.position.set(0, 2.9, -0.78);
    // Shell plates (hide visually when shellBroken === true)
    const shellGroup = new THREE.Group();
    shellGroup.name = 'shellPlates';
    for (const s of [-1, 1]) {
      const plate = new THREE.Mesh(new THREE.BoxGeometry(0.62, 2.05, 1.68), darkIron);
      plate.position.set(s * 1.55, 2.55, 0.1);
      const trim = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.4, 1.75), crimson);
      trim.position.set(s * 1.55, 2.95, 0.1);
      shellGroup.add(plate, trim);
    }
    sovereign.add(baseDress, torso, mask, eyes, wheel, innerWheel, shellGroup);
    body.add(sovereign);
  }

  return root;
}

// ============================================================================
// OPEN-SOURCE PROCEDURAL 3D ARENA ENVIRONMENT (No floating void box!)
// ============================================================================
export function buildArenaEnvironment(
  scene: THREE.Scene,
  textures: ArenaTextures,
  arenaRadius: number,
): {
  actLights: { key: THREE.DirectionalLight; hemi: THREE.HemisphereLight; accentLights: THREE.PointLight[] };
  spotlightGroup: THREE.Group;
  braziers: THREE.Mesh[];
  updateActTheme: (act: number) => void;
} {
  // 1. Extended outer terrain plane so world fades organically into horizon fog
  const outerTerrain = new THREE.Mesh(
    new THREE.CircleGeometry(95, 48),
    new THREE.MeshStandardMaterial({
      color: 0x101118,
      roughness: 0.94,
      metalness: 0.05,
    }),
  );
  outerTerrain.rotation.x = -Math.PI / 2;
  outerTerrain.position.y = -0.35;
  scene.add(outerTerrain);

  // 2. Main Elevated Arena Platform (Cobbled PBR Floor + Beveled Brass Rim)
  const floorMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.floorAlbedo,
    bumpMap: textures.floorBump,
    bumpScale: 0.08,
    roughness: 0.72,
    metalness: 0.16,
  });
  const arenaPlatform = new THREE.Mesh(
    new THREE.CylinderGeometry(arenaRadius + 0.6, arenaRadius + 1.4, 0.7, 48),
    floorMat,
  );
  arenaPlatform.position.y = -0.35;
  arenaPlatform.receiveShadow = true;
  scene.add(arenaPlatform);

  // Brass Arena Rim Ring
  const rimMat = new THREE.MeshStandardMaterial({
    color: 0xa48044,
    roughness: 0.32,
    metalness: 0.85,
  });
  const rim = new THREE.Mesh(
    new THREE.TorusGeometry(arenaRadius + 0.55, 0.34, 10, 64),
    rimMat,
  );
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.04;
  scene.add(rim);

  // Center Runic Circuit Medallion (disjoint Y +0.025 to prevent Z-fighting)
  const runePlane = new THREE.Mesh(
    new THREE.PlaneGeometry(14.5, 14.5),
    new THREE.MeshBasicMaterial({
      map: textures.runeDecal,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
  );
  runePlane.rotation.x = -Math.PI / 2;
  runePlane.position.y = 0.025;
  scene.add(runePlane);

  // 3. 8 Carved Stone & Brass Lantern Pillars around perimeter + Flickering Braziers
  const stoneMat = new THREE.MeshStandardMaterial({
    color: 0x2d303c,
    roughness: 0.82,
    metalness: 0.12,
  });
  const flameMat = new THREE.MeshStandardMaterial({
    color: 0xffb347,
    emissive: 0xff8c1a,
    emissiveIntensity: 1.6,
    roughness: 0.3,
  });
  const braziers: THREE.Mesh[] = [];

  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const px = Math.cos(a) * (arenaRadius + 1.35);
    const pz = Math.sin(a) * (arenaRadius + 1.35);

    const pillar = new THREE.Group();
    pillar.position.set(px, 0, pz);
    pillar.rotation.y = -a;

    const plinth = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.75, 1.7), stoneMat);
    plinth.position.y = 0.375;
    plinth.castShadow = true;

    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.68, 4.4, 8), stoneMat);
    shaft.position.y = 2.95;
    shaft.castShadow = true;

    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.12, 8, 12), rimMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.y = 4.9;

    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.38, 0.55, 8), rimMat);
    bowl.position.y = 5.35;

    const flame = new THREE.Mesh(new THREE.OctahedronGeometry(0.45, 0), flameMat);
    flame.position.y = 5.95;
    braziers.push(flame);

    pillar.add(plinth, shaft, collar, bowl, flame);
    scene.add(pillar);
  }

  // 4. Tall Landmark Clockwork Arch at North Edge (visible in spawn & title vista!)
  const archGroup = new THREE.Group();
  archGroup.position.set(0, 0, -(arenaRadius + 2.2));
  const leftCol = new THREE.Mesh(new THREE.BoxGeometry(2.2, 8.8, 2.2), stoneMat);
  leftCol.position.set(-4.6, 4.4, 0);
  const rightCol = new THREE.Mesh(new THREE.BoxGeometry(2.2, 8.8, 2.2), stoneMat);
  rightCol.position.set(4.6, 4.4, 0);
  const lintel = new THREE.Mesh(new THREE.BoxGeometry(12.2, 1.5, 2.5), stoneMat);
  lintel.position.set(0, 9.2, 0);
  const archGear = new THREE.Mesh(new THREE.TorusGeometry(2.4, 0.28, 8, 24), rimMat);
  archGear.position.set(0, 9.8, 0.4);
  const archCrest = new THREE.Mesh(new THREE.OctahedronGeometry(0.95, 0), flameMat);
  archCrest.position.set(0, 9.8, 0.4);
  archGroup.add(leftCol, rightCol, lintel, archGear, archCrest);
  scene.add(archGroup);

  // 5. InstancedMesh Natural Perimeter Crag Rocks & Distant Monoliths (36 instances)
  const rockGeo = new THREE.DodecahedronGeometry(1.8, 0);
  const rockMat = new THREE.MeshStandardMaterial({
    color: 0x262834,
    roughness: 0.9,
    metalness: 0.08,
  });
  const rockCount = 36;
  const rockInst = new THREE.InstancedMesh(rockGeo, rockMat, rockCount);
  const dummy = new THREE.Object3D();
  const col = new THREE.Color();
  for (let i = 0; i < rockCount; i++) {
    const a = (i / rockCount) * Math.PI * 2;
    const dist = arenaRadius + 4.5 + (i % 4) * 3.8;
    const s = 0.85 + ((i * 19) % 10) * 0.16;
    dummy.position.set(Math.cos(a) * dist, s * 0.65 - 0.35, Math.sin(a) * dist);
    dummy.rotation.set(i * 0.4, i * 1.1, i * 0.2);
    dummy.scale.set(s * 1.15, s * (1.2 + (i % 3) * 0.45), s);
    dummy.updateMatrix();
    rockInst.setMatrixAt(i, dummy.matrix);
    col.setHex(i % 3 === 0 ? 0x2c2a38 : i % 3 === 1 ? 0x242936 : 0x302b32);
    rockInst.setColorAt(i, col);
  }
  rockInst.computeBoundingSphere();
  scene.add(rockInst);

  // 6. Lighting Rig (Warm Directional Key + Cool Hemisphere Fill + 3 Accent PointLights)
  const hemi = new THREE.HemisphereLight(0x6b88bd, 0x2a1f18, 0.85);
  scene.add(hemi);

  const key = new THREE.DirectionalLight(0xffd7a3, 1.85);
  key.position.set(16, 28, 14);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.camera.left = -22;
  key.shadow.camera.right = 22;
  key.shadow.camera.top = 22;
  key.shadow.camera.bottom = -22;
  key.shadow.camera.near = 4;
  key.shadow.camera.far = 65;
  key.shadow.bias = -0.0005;
  key.shadow.normalBias = 0.02;
  scene.add(key);

  const accentLights: THREE.PointLight[] = [
    new THREE.PointLight(0xf59e0b, 18, 28, 1.6),
    new THREE.PointLight(0x6ea8fe, 14, 28, 1.6),
    new THREE.PointLight(0xe06c55, 12, 26, 1.6),
  ];
  accentLights[0].position.set(0, 8, -14);
  accentLights[1].position.set(-14, 6, 10);
  accentLights[2].position.set(14, 6, 10);
  accentLights.forEach((l) => scene.add(l));

  // 7. Koriokch Final Boss Spotlight Cone Visual
  const spotlightGroup = new THREE.Group();
  spotlightGroup.visible = false;
  const coneMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(1.6, 5.2, 16, 28, 1, true),
    new THREE.MeshBasicMaterial({
      color: 0xfde68a,
      transparent: true,
      opacity: 0.16,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  coneMesh.position.y = 8;
  const spotRing = new THREE.Mesh(
    new THREE.RingGeometry(4.85, 5.25, 40),
    new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  spotRing.rotation.x = -Math.PI / 2;
  spotRing.position.y = 0.05;
  spotlightGroup.add(coneMesh, spotRing);
  scene.add(spotlightGroup);

  const updateActTheme = (act: number) => {
    if (act === 1) {
      scene.background = new THREE.Color(0x12131c);
      scene.fog = new THREE.FogExp2(0x12131c, 0.017);
      key.color.setHex(0xffd7a3);
      hemi.color.setHex(0x6b88bd);
      flameMat.color.setHex(0xffb347);
      flameMat.emissive.setHex(0xff8c1a);
    } else if (act === 2) {
      scene.background = new THREE.Color(0x0d1324);
      scene.fog = new THREE.FogExp2(0x0d1324, 0.018);
      key.color.setHex(0xc7dcff);
      hemi.color.setHex(0x7c5fd4);
      flameMat.color.setHex(0x7dd3fc);
      flameMat.emissive.setHex(0x38bdf8);
    } else {
      scene.background = new THREE.Color(0x1a0f14);
      scene.fog = new THREE.FogExp2(0x1a0f14, 0.017);
      key.color.setHex(0xffc994);
      hemi.color.setHex(0xa84b68);
      flameMat.color.setHex(0xfb7185);
      flameMat.emissive.setHex(0xe11d48);
    }
  };
  updateActTheme(1);

  return {
    actLights: { key, hemi, accentLights },
    spotlightGroup,
    braziers,
    updateActTheme,
  };
}
