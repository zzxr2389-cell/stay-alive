import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

export type Zone = "ground" | "crypt" | "both";

export type Box = {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  zone: Zone;
  kind: "wall" | "door" | "prop";
  active: boolean;
};

export type DoorRig = { pivot: THREE.Group; collider: Box; sign: number };

export type WorldHandle = {
  scene: THREE.Scene;
  colliders: Box[];
  doors: { mansion: DoorRig; crypt: DoorRig };
  candles: THREE.MeshLambertMaterial;
  moon: THREE.DirectionalLight;
  hemi: THREE.HemisphereLight;
  foyer: THREE.PointLight;
  cryptLight: THREE.PointLight;
  sky: THREE.ShaderMaterial;
  foliage: THREE.Object3D;
  flames: THREE.Mesh[];
  screen: THREE.MeshLambertMaterial;
  drawer: THREE.Mesh;
  fireflyPos: THREE.BufferAttribute;
  fireflyBase: Float32Array;
};

export const SPAWN = { x: 0, z: 23 };
export const FLASH_POS = { x: 1.35, z: 19.2 };
export const NOTES = {
  path: { x: -1.7, z: 15.2 },
  library: { x: -10.2, z: 7.2 },
  study: { x: -4.2, z: -6.4 },
  crypt: { x: -5.4, z: -31.2 },
  cottage: { x: 17, z: 32.2 },
};
export const FOUNTAIN = { x: -24, z: 8 };
export const BOOKS = [
  { x: -11.6, z: 0.15 },
  { x: -11.6, z: 2.35 },
  { x: -11.6, z: 4.55 },
];
export const CONSOLE = { x: 4.6, z: -8.1 };
export const DOOR_MANSION = { x: 0, z: 10.35 };
export const DOOR_CRYPT = { x: 0, z: -11.55 };
export const BRAZIERS = [
  { x: -4.6, z: -27.2 },
  { x: 4.6, z: -27.2 },
  { x: 0, z: -33.4 },
];
export const MEDS = [
  { x: 8.4, z: 1.2 },
  { x: 16.2, z: 31.4 },
  { x: 27.5, z: 6.5 },
];
export const CELLS = [
  { x: 9.4, z: 2.4 },
  { x: 2.2, z: -30.5 },
];
export const HIDES = [
  { id: "armario", x: -4.15, z: 8.15, r: 0.7 },
  { id: "seto", x: -27.1, z: 11.2, r: 0.85 },
  { id: "sarco", x: 1.7, z: -29.2, r: 0.9 },
];
export const IVAN = { x: 10.4, z: 7.5 };
export const GHOST = { x: 26.2, z: 1.2 };

export function onStairs(x: number, z: number) {
  return Math.abs(x) < 2.05 && z <= -12.45 && z >= -22.15;
}

export function footY(x: number, z: number, inCrypt: boolean) {
  if (onStairs(x, z)) {
    const t = (-12.45 - z) / (22.15 - 12.45);
    return -6 * Math.min(1, Math.max(0, t));
  }
  if (inCrypt && Math.abs(x) < 7.9 && z < -21.5 && z > -35.6) return -6;
  return 0;
}

export function descendCrypt(x: number, z: number, y: number, inCrypt: boolean) {
  if (onStairs(x, z)) {
    if (y < -5.4) return true;
    if (y > -0.7) return false;
  } else if (z > -11.2 && y > -1) return false;
  return inCrypt;
}

export function collide(x: number, z: number, radius: number, zone: Zone, boxes: Box[], ghostDoors: boolean) {
  let cx = x;
  let cz = z;
  for (let pass = 0; pass < 2; pass++) {
    for (const b of boxes) {
      if (!b.active) continue;
      if (ghostDoors && b.kind === "door") continue;
      if (zone !== "both" && b.zone !== "both" && b.zone !== zone) continue;
      const nx = Math.max(b.minX, Math.min(cx, b.maxX));
      const nz = Math.max(b.minZ, Math.min(cz, b.maxZ));
      const dx = cx - nx;
      const dz = cz - nz;
      const d2 = dx * dx + dz * dz;
      if (d2 >= radius * radius) continue;
      if (d2 > 1e-8) {
        const d = Math.sqrt(d2);
        const push = (radius - d) / d;
        cx += dx * push;
        cz += dz * push;
      } else {
        const left = cx - b.minX;
        const right = b.maxX - cx;
        const near = cz - b.minZ;
        const far = b.maxZ - cz;
        const m = Math.min(left, right, near, far);
        if (m === left) cx = b.minX - radius;
        else if (m === right) cx = b.maxX + radius;
        else if (m === near) cz = b.minZ - radius;
        else cz = b.maxZ + radius;
      }
    }
  }
  return { x: cx, z: cz };
}

export function segmentBlocked(
  x0: number,
  z0: number,
  x1: number,
  z1: number,
  boxes: Box[],
  ghostDoors: boolean,
  zone: Zone,
) {
  const dx = x1 - x0;
  const dz = z1 - z0;
  for (const b of boxes) {
    if (!b.active || b.kind === "prop") continue;
    if (ghostDoors && b.kind === "door") continue;
    if (zone !== "both" && b.zone !== "both" && b.zone !== zone) continue;
    if (segHits(x0, z0, dx, dz, b)) return true;
  }
  return false;
}

function segHits(x0: number, z0: number, dx: number, dz: number, b: Box) {
  let t0 = 0;
  let t1 = 1;
  const ps = [-dx, dx, -dz, dz];
  const qs = [x0 - b.minX, b.maxX - x0, z0 - b.minZ, b.maxZ - z0];
  for (let i = 0; i < 4; i++) {
    const p = ps[i] ?? 0;
    const q = qs[i] ?? 0;
    if (Math.abs(p) < 1e-9) {
      if (q < 0) return false;
    } else {
      const r = q / p;
      if (p < 0) {
        if (r > t1) return false;
        if (r > t0) t0 = r;
      } else {
        if (r < t0) return false;
        if (r < t1) t1 = r;
      }
    }
  }
  return t0 <= t1;
}

function makeTex(paint: (ctx: CanvasRenderingContext2D, s: number) => void) {
  const s = 128;
  const canvas = document.createElement("canvas");
  canvas.width = s;
  canvas.height = s;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas");
  paint(ctx, s);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function noise(base: string, a: string, b: string) {
  return makeTex((ctx, s) => {
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 700; i++) {
      ctx.globalAlpha = 0.12 + Math.random() * 0.4;
      ctx.fillStyle = i % 2 ? a : b;
      const w = 1 + Math.random() * 3;
      ctx.fillRect(Math.random() * s, Math.random() * s, w, w);
    }
    ctx.globalAlpha = 1;
  });
}

export function buildWorld(shadows: boolean): WorldHandle {
  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x0b2428, 0.028);
  scene.background = new THREE.Color(0x0b2428);

  const sky = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: { uTime: { value: 0 } },
    vertexShader: "varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: `
      varying vec3 vP;
      uniform float uTime;
      void main() {
        vec3 n = normalize(vP);
        float h = n.y * 0.5 + 0.5;
        vec3 bot = vec3(0.03, 0.07, 0.08);
        vec3 mid = vec3(0.05, 0.18, 0.19);
        vec3 top = vec3(0.02, 0.07, 0.11);
        vec3 col = mix(bot, mid, smoothstep(0.05, 0.45, h));
        col = mix(col, top, smoothstep(0.45, 1.0, h));
        float band = sin(n.x * 9.0 + uTime * 0.15) * sin(n.z * 7.0 - uTime * 0.11);
        float aurora = smoothstep(0.35, 0.62, h) * smoothstep(0.92, 0.55, h) * (0.35 + 0.65 * band);
        col += vec3(0.05, 0.55, 0.42) * aurora * 0.45;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  scene.add(new THREE.Mesh(new THREE.SphereGeometry(160, 18, 12), sky));

  const hemi = new THREE.HemisphereLight(0x8ed0c8, 0x2a1c14, 0.52);
  scene.add(hemi);
  const moon = new THREE.DirectionalLight(0xd5eef0, 0.9);
  moon.position.set(28, 36, 18);
  moon.castShadow = shadows;
  moon.shadow.mapSize.set(1024, 1024);
  moon.shadow.camera.near = 1;
  moon.shadow.camera.far = 90;
  const shadow = 22;
  moon.shadow.camera.left = -shadow;
  moon.shadow.camera.right = shadow;
  moon.shadow.camera.top = shadow;
  moon.shadow.camera.bottom = -shadow;
  moon.shadow.bias = -0.0008;
  scene.add(moon, moon.target);

  const foyer = new THREE.PointLight(0xff9a45, 1.6, 16, 2);
  foyer.position.set(0, 3.1, 5.2);
  const cryptLight = new THREE.PointLight(0xff6a3c, 0.2, 18, 2);
  cryptLight.position.set(0, -3.2, -29);
  scene.add(foyer, cryptLight);

  const grassTex = noise("#3e4a44", "#2a332e", "#667066");
  grassTex.repeat.set(22, 22);
  const plaster = new THREE.MeshLambertMaterial({ map: noise("#6d645c", "#4e4842", "#8a8076") });
  const wood = new THREE.MeshLambertMaterial({ map: noise("#4a3424", "#2c1e14", "#6a4a30") });
  const stone = new THREE.MeshLambertMaterial({ map: noise("#5c615e", "#3a3e3c", "#7a807c") });
  const roof = new THREE.MeshLambertMaterial({ color: 0x161311 });
  const bushMat = new THREE.MeshLambertMaterial({ color: 0x1c3c32 });
  const glass = new THREE.MeshLambertMaterial({ color: 0x1a1210, emissive: 0xff8a3a, emissiveIntensity: 0.9 });
  const candles = new THREE.MeshLambertMaterial({ color: 0x3a2a18, emissive: 0xffb15a, emissiveIntensity: 0.8 });
  const waterMat = new THREE.MeshLambertMaterial({
    color: 0x14383c,
    emissive: 0x0e4a48,
    emissiveIntensity: 0.45,
    transparent: true,
    opacity: 0.85,
  });
  const screen = new THREE.MeshLambertMaterial({ color: 0x10080c, emissive: 0x6a1028, emissiveIntensity: 0.35 });
  const flameMat = new THREE.MeshLambertMaterial({ color: 0x2a1208, emissive: 0xff6a22, emissiveIntensity: 1.1 });
  const gold = new THREE.MeshLambertMaterial({ color: 0xe39a45, emissive: 0xe39a45, emissiveIntensity: 0.2 });

  const lists = {
    plaster: [] as THREE.BufferGeometry[],
    wood: [] as THREE.BufferGeometry[],
    stone: [] as THREE.BufferGeometry[],
    roof: [] as THREE.BufferGeometry[],
    glass: [] as THREE.BufferGeometry[],
    bush: [] as THREE.BufferGeometry[],
  };
  const unit = new THREE.BoxGeometry(1, 1, 1);
  const colliders: Box[] = [];

  function put(list: THREE.BufferGeometry[], x: number, y: number, z: number, w: number, h: number, d: number) {
    const g = unit.clone();
    g.scale(w, h, d);
    g.translate(x, y, z);
    list.push(g);
  }
  function col(x: number, z: number, w: number, d: number, zone: Zone, kind: Box["kind"]): Box {
    const box: Box = {
      minX: x - w / 2,
      maxX: x + w / 2,
      minZ: z - d / 2,
      maxZ: z + d / 2,
      zone,
      kind,
      active: true,
    };
    colliders.push(box);
    return box;
  }

  const wallH = 6.3;
  const wallY = wallH / 2;
  put(lists.plaster, -7.775, wallY, 10, 12.45, wallH, 0.5);
  put(lists.plaster, 7.775, wallY, 10, 12.45, wallH, 0.5);
  col(-7.775, 10, 12.45, 0.5, "ground", "wall");
  col(7.775, 10, 12.45, 0.5, "ground", "wall");
  put(lists.plaster, -14, wallY, -1, 0.5, wallH, 22);
  put(lists.plaster, 14, wallY, -1, 0.5, wallH, 22);
  col(-14, -1, 0.5, 22, "ground", "wall");
  col(14, -1, 0.5, 22, "ground", "wall");
  put(lists.plaster, -7.725, wallY, -12, 12.55, wallH, 0.5);
  put(lists.plaster, 7.725, wallY, -12, 12.55, wallH, 0.5);
  col(-7.725, -12, 12.55, 0.5, "ground", "wall");
  col(7.725, -12, 12.55, 0.5, "ground", "wall");
  put(lists.plaster, -5.7, wallY, -1.425, 0.4, wallH, 5.15);
  put(lists.plaster, -5.7, wallY, 7.125, 0.4, wallH, 5.75);
  col(-5.7, -1.425, 0.4, 5.15, "ground", "wall");
  col(-5.7, 7.125, 0.4, 5.75, "ground", "wall");
  put(lists.plaster, 5.7, wallY, -1.425, 0.4, wallH, 5.15);
  put(lists.plaster, 5.7, wallY, 7.125, 0.4, wallH, 5.75);
  col(5.7, -1.425, 0.4, 5.15, "ground", "wall");
  col(5.7, 7.125, 0.4, 5.75, "ground", "wall");
  put(lists.plaster, -7.775, wallY, -4, 12.45, wallH, 0.4);
  put(lists.plaster, 7.775, wallY, -4, 12.45, wallH, 0.4);
  col(-7.775, -4, 12.45, 0.4, "ground", "wall");
  col(7.775, -4, 12.45, 0.4, "ground", "wall");
  put(lists.roof, 0, 6.55, -1, 29.2, 0.45, 23.2);

  const tower = new THREE.CylinderGeometry(2.3, 2.5, 9.5, 8);
  tower.translate(-12.4, 5.2, -10.2);
  lists.stone.push(tower);
  const cap = new THREE.ConeGeometry(3.3, 3.2, 8);
  cap.translate(-12.4, 11.2, -10.2);
  lists.roof.push(cap);
  col(-12.4, -10.2, 3.2, 3.2, "ground", "prop");

  const wins: Array<[number, number, number]> = [
    [-6, 3.3, 10.28],
    [6, 3.3, 10.28],
    [-10, 3.1, 10.28],
    [10, 3.1, 10.28],
    [-8, 3.2, -12.28],
    [8, 3.2, -12.28],
  ];
  for (const w of wins) {
    const g = unit.clone();
    g.scale(1.25, 1.6, 0.12);
    g.translate(w[0], w[1], w[2]);
    lists.glass.push(g);
  }
  for (const w of [
    [14.28, 3.2, 2],
    [14.28, 3.2, -6],
    [-14.28, 3.2, 2],
    [-14.28, 3.2, -6],
  ] as Array<[number, number, number]>) {
    const g = unit.clone();
    g.scale(0.12, 1.5, 1.2);
    g.translate(w[0], w[1], w[2]);
    lists.glass.push(g);
  }

  put(lists.wood, 3.5, 0.45, 6.3, 1.5, 0.9, 0.8);
  col(3.5, 6.3, 1.5, 0.8, "ground", "prop");
  put(lists.wood, -5.05, 1.1, 8.15, 0.22, 2.2, 1.5);
  put(lists.wood, -4.45, 1.1, 7.45, 1.15, 2.2, 0.18);
  put(lists.wood, -4.45, 1.1, 8.85, 1.15, 2.2, 0.18);
  col(-5.05, 8.15, 0.22, 1.5, "ground", "prop");
  col(-4.45, 7.45, 1.15, 0.18, "ground", "prop");
  col(-4.45, 8.85, 1.15, 0.18, "ground", "prop");
  put(lists.wood, -13.2, 1.4, 2.2, 0.45, 2.8, 8);
  col(-13.2, 2.2, 0.45, 8, "ground", "prop");
  put(lists.wood, -10.4, 0.45, 7.2, 1.4, 0.9, 0.7);
  col(-10.4, 7.2, 1.4, 0.7, "ground", "prop");
  const drawerGeo = unit.clone();
  drawerGeo.scale(0.55, 0.22, 0.4);
  drawerGeo.translate(-12.55, 0.7, 2.2);
  const drawer = new THREE.Mesh(drawerGeo, wood);
  drawer.castShadow = true;
  scene.add(drawer);
  put(lists.wood, 9.3, 0.48, 4.2, 1.5, 0.85, 3.3);
  col(9.3, 4.2, 1.5, 3.3, "ground", "prop");
  put(lists.wood, -4.4, 0.48, -7.6, 1.7, 0.9, 0.8);
  col(-4.4, -7.6, 1.7, 0.8, "ground", "prop");
  put(lists.wood, 4.6, 0.5, -8.1, 1.5, 0.95, 0.7);
  col(4.6, -8.1, 1.5, 0.7, "ground", "prop");
  const screenGeo = unit.clone();
  screenGeo.scale(0.9, 0.55, 0.08);
  screenGeo.translate(4.6, 1.25, -7.75);
  scene.add(new THREE.Mesh(screenGeo, screen));
  put(lists.stone, 0, 0.08, 10.7, 3.4, 0.16, 0.7);
  put(lists.stone, 0, 0.16, 11.25, 3.8, 0.12, 0.55);

  function makeDoor(x: number, z: number, sign: number): DoorRig {
    const pivot = new THREE.Group();
    pivot.position.set(x, 0, z);
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(2.85, 3.35, 0.14), wood);
    mesh.position.set(1.42, 1.68, 0);
    mesh.castShadow = true;
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), gold);
    knob.position.set(2.5, 1.55, 0.1);
    pivot.add(mesh, knob);
    scene.add(pivot);
    const collider = col(x + 1.42, z, 2.85, 0.36, "ground", "door");
    return { pivot, collider, sign };
  }
  const mansionDoor = makeDoor(-1.45, 10, 1);
  const cryptDoor = makeDoor(-1.35, -12, -1);

  put(lists.stone, FOUNTAIN.x, 0.35, FOUNTAIN.z, 2.6, 0.7, 2.6);
  col(FOUNTAIN.x, FOUNTAIN.z, 2.5, 2.5, "ground", "prop");
  const basin = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.6, 0.35, 10), stone);
  basin.position.set(FOUNTAIN.x, 0.7, FOUNTAIN.z);
  const water = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.25, 0.12, 10), waterMat);
  water.position.set(FOUNTAIN.x, 0.82, FOUNTAIN.z);
  const statue = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, 1.3, 6), stone);
  statue.position.set(FOUNTAIN.x, 1.5, FOUNTAIN.z);
  scene.add(basin, water, statue);
  put(lists.bush, -24, 0.7, 12.1, 6.2, 1.4, 0.7);
  put(lists.bush, -28.2, 0.7, 8, 0.7, 1.4, 4.6);
  put(lists.bush, -24, 0.7, 4.1, 5.2, 1.4, 0.7);
  put(lists.bush, -20.6, 0.7, 6.2, 0.7, 1.4, 2.4);
  col(-24, 12.1, 6.2, 0.7, "ground", "prop");
  col(-28.2, 8, 0.7, 4.6, "ground", "prop");
  col(-24, 4.1, 5.2, 0.7, "ground", "prop");
  col(-20.6, 6.2, 0.7, 2.4, "ground", "prop");

  put(lists.plaster, 15.05, 1.5, 28.4, 2.1, 3, 0.4);
  put(lists.plaster, 18.95, 1.5, 28.4, 2.1, 3, 0.4);
  put(lists.plaster, 14, 1.5, 31, 0.4, 3, 5.2);
  put(lists.plaster, 20, 1.5, 31, 0.4, 3, 5.2);
  put(lists.plaster, 17, 1.5, 33.6, 6, 3, 0.4);
  put(lists.roof, 17, 3.2, 31, 6.8, 0.35, 6);
  col(15.05, 28.4, 2.1, 0.4, "ground", "wall");
  col(18.95, 28.4, 2.1, 0.4, "ground", "wall");
  col(14, 31, 0.4, 5.2, "ground", "wall");
  col(20, 31, 0.4, 5.2, "ground", "wall");
  col(17, 33.6, 6, 0.4, "ground", "wall");

  const cY = -6;
  put(lists.stone, 0, cY + 2.4, -35.4, 16.2, 4.8, 0.45);
  put(lists.stone, -8, cY + 2.4, -28.8, 0.45, 4.8, 13.2);
  put(lists.stone, 8, cY + 2.4, -28.8, 0.45, 4.8, 13.2);
  put(lists.stone, -5.2, cY + 2.4, -22.3, 5.6, 4.8, 0.45);
  put(lists.stone, 5.2, cY + 2.4, -22.3, 5.6, 4.8, 0.45);
  col(0, -35.4, 16.2, 0.45, "crypt", "wall");
  col(-8, -28.8, 0.45, 13.2, "crypt", "wall");
  col(8, -28.8, 0.45, 13.2, "crypt", "wall");
  col(-5.2, -22.3, 5.6, 0.45, "crypt", "wall");
  col(5.2, -22.3, 5.6, 0.45, "crypt", "wall");
  put(lists.stone, 0, cY + 0.45, -29.2, 1.3, 0.9, 2.5);
  col(0, -29.2, 1.3, 2.5, "crypt", "prop");
  put(lists.roof, 0, -1.15, -29, 16.4, 0.3, 14);
  put(lists.stone, -2.45, -1.2, -17.2, 0.4, 3.2, 9);
  put(lists.stone, 2.45, -1.2, -17.2, 0.4, 3.2, 9);
  col(-2.45, -17.2, 0.4, 9, "both", "wall");
  col(2.45, -17.2, 0.4, 9, "both", "wall");
  const rampMesh = new THREE.Mesh(new THREE.BoxGeometry(3.5, 0.18, 10.2), stone);
  rampMesh.position.set(0, -3, -17.3);
  rampMesh.rotation.x = -Math.atan2(6, 9.7);
  rampMesh.receiveShadow = true;
  scene.add(rampMesh);

  const flames: THREE.Mesh[] = [];
  for (const b of BRAZIERS) {
    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.22, 0.7, 7), stone);
    bowl.position.set(b.x, cY + 0.35, b.z);
    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.45, 6), flameMat);
    flame.position.set(b.x, cY + 0.95, b.z);
    flame.visible = false;
    scene.add(bowl, flame);
    flames.push(flame);
  }

  for (const c of [
    [0, 2.55, 5.2],
    [9.3, 1.05, 3.2],
    [9.3, 1.05, 5.2],
    [-10.4, 1.05, 7.2],
    [-4.4, 1.05, -7.6],
    [17, 1.15, 31.6],
  ] as Array<[number, number, number]>) {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.22, 5), candles);
    mesh.position.set(c[0], c[1], c[2]);
    scene.add(mesh);
  }
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.04, 6, 10), gold);
  ring.position.set(0, 3.05, 5.2);
  ring.rotation.x = Math.PI / 2;
  scene.add(ring);

  const ground = new THREE.Mesh(new THREE.PlaneGeometry(150, 150), new THREE.MeshLambertMaterial({ map: grassTex }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.06;
  ground.receiveShadow = true;
  const path = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 20), new THREE.MeshLambertMaterial({ color: 0x2c3330 }));
  path.rotation.x = -Math.PI / 2;
  path.position.set(0, -0.02, 20);
  path.receiveShadow = true;
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(27.2, 21.2), stone);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, 0.02, -1);
  floor.receiveShadow = true;
  const cryptFloor = new THREE.Mesh(new THREE.PlaneGeometry(15.2, 13), stone);
  cryptFloor.rotation.x = -Math.PI / 2;
  cryptFloor.position.set(0, -5.98, -29);
  cryptFloor.receiveShadow = true;
  scene.add(ground, path, floor, cryptFloor);

  const postGeo = new THREE.BoxGeometry(0.15, 1.1, 0.15);
  const posts = new THREE.InstancedMesh(postGeo, wood, 28);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < 28; i++) {
    const x = -20 + (i % 14) * 3.1;
    const z = i < 14 ? 40 : -42;
    dummy.position.set(x, 0.55, z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    posts.setMatrixAt(i, dummy.matrix);
    if (Math.abs(x) > 2.2) col(x, z, 0.4, 0.4, "ground", "prop");
  }
  posts.instanceMatrix.needsUpdate = true;
  scene.add(posts);
  put(lists.wood, -10, 0.7, 40, 16, 0.12, 0.08);
  put(lists.wood, 10, 0.7, 40, 16, 0.12, 0.08);

  const trunkGeo = new THREE.CylinderGeometry(0.14, 0.22, 1.7, 5);
  trunkGeo.translate(0, 0.85, 0);
  const leafGeo = new THREE.ConeGeometry(1.15, 3.3, 6);
  leafGeo.translate(0, 2.7, 0);
  const spots: Array<[number, number, number]> = [];
  let guard = 0;
  while (spots.length < 46 && guard < 900) {
    guard++;
    const x = (Math.random() - 0.5) * 92;
    const z = (Math.random() - 0.5) * 92;
    const r2 = x * x + z * z;
    if (r2 > 46 * 46 || r2 < 16 * 16) continue;
    if (x > -17 && x < 17 && z > -15 && z < 13) continue;
    if (Math.abs(x) < 4.2 && z > 8 && z < 36) continue;
    if (Math.hypot(x + 24, z - 8) < 7) continue;
    if (x > 12 && x < 22 && z > 26 && z < 36) continue;
    if (x > 20 && x < 34 && z > -8 && z < 12) continue;
    if (Math.abs(x) < 4 && z < -12 && z > -38) continue;
    if (spots.some((s) => (x - s[0]) ** 2 + (z - s[1]) ** 2 < 8)) continue;
    spots.push([x, z, 0.85 + Math.random() * 0.7]);
  }
  const trunks = new THREE.InstancedMesh(trunkGeo, wood, spots.length);
  const foliage = new THREE.InstancedMesh(leafGeo, new THREE.MeshLambertMaterial({ color: 0x1d3b34 }), spots.length);
  for (let i = 0; i < spots.length; i++) {
    const s = spots[i];
    if (!s) continue;
    dummy.position.set(s[0], 0, s[1]);
    dummy.rotation.set(0, Math.random() * 3, 0);
    dummy.scale.set(1, s[2], 1);
    dummy.updateMatrix();
    trunks.setMatrixAt(i, dummy.matrix);
    foliage.setMatrixAt(i, dummy.matrix);
    foliage.setColorAt(i, new THREE.Color().setHSL(0.42, 0.28, 0.16 + Math.random() * 0.08));
    col(s[0], s[1], 0.55, 0.55, "ground", "prop");
  }
  trunks.instanceMatrix.needsUpdate = true;
  foliage.instanceMatrix.needsUpdate = true;
  if (foliage.instanceColor) foliage.instanceColor.needsUpdate = true;
  scene.add(trunks, foliage);

  const graves = new THREE.InstancedMesh(new THREE.BoxGeometry(0.7, 0.95, 0.18), stone, 12);
  for (let i = 0; i < 12; i++) {
    const x = 22 + (i % 4) * 2.1;
    const z = -4 + Math.floor(i / 4) * 2.4;
    dummy.position.set(x, 0.48, z);
    dummy.rotation.set(0, (i % 3) * 0.08, 0);
    dummy.scale.set(1, 0.8 + (i % 3) * 0.15, 1);
    dummy.updateMatrix();
    graves.setMatrixAt(i, dummy.matrix);
    col(x, z, 0.7, 0.4, "ground", "prop");
  }
  graves.instanceMatrix.needsUpdate = true;
  scene.add(graves);

  const paint = new THREE.MeshLambertMaterial({ color: 0x3a241c, emissive: 0x2a140e, emissiveIntensity: 0.25 });
  for (const p of [
    [-5.4, 2.2, 6.2],
    [5.4, 2.2, 6.4],
    [0.2, 2.3, -11.7],
  ] as Array<[number, number, number]>) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.2, 0.06), paint);
    m.position.set(p[0], p[1], p[2]);
    scene.add(m);
  }

  function merge(list: THREE.BufferGeometry[], material: THREE.Material, cast = false) {
    if (!list.length) return;
    const geo = mergeGeometries(list, false);
    if (!geo) return;
    const mesh = new THREE.Mesh(geo, material);
    mesh.castShadow = cast && shadows;
    mesh.receiveShadow = true;
    scene.add(mesh);
    for (const g of list) g.dispose();
  }
  merge(lists.plaster, plaster, true);
  merge(lists.wood, wood, shadows);
  merge(lists.stone, stone, shadows);
  merge(lists.roof, roof, false);
  merge(lists.glass, glass, false);
  merge(lists.bush, bushMat, false);
  unit.dispose();

  const count = 36;
  const arr = new Float32Array(count * 3);
  const base = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const x = (Math.random() - 0.5) * 70;
    const y = 0.5 + Math.random() * 2.2;
    const z = (Math.random() - 0.5) * 70;
    arr[i * 3] = base[i * 3] = x;
    arr[i * 3 + 1] = base[i * 3 + 1] = y;
    arr[i * 3 + 2] = base[i * 3 + 2] = z;
  }
  const fGeo = new THREE.BufferGeometry();
  const fireflyPos = new THREE.BufferAttribute(arr, 3);
  fGeo.setAttribute("position", fireflyPos);
  scene.add(
    new THREE.Points(
      fGeo,
      new THREE.PointsMaterial({ color: 0xb7f0d8, size: 0.08, transparent: true, opacity: 0.75, depthWrite: false }),
    ),
  );

  return {
    scene,
    colliders,
    doors: { mansion: mansionDoor, crypt: cryptDoor },
    candles,
    moon,
    hemi,
    foyer,
    cryptLight,
    sky,
    foliage,
    flames,
    screen,
    drawer,
    fireflyPos,
    fireflyBase: base,
  };
}
