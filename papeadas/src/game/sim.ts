import * as THREE from "three";
import { getAudio, type AudioBus } from "@/game/audio";
import { createCrouchedNpc, createElizabeth, createShade, createSurvivor, type Actor } from "@/game/actors";
import { commands, input, keyDown, keys, setForcedKeys } from "@/game/input";
import { dom, persistSettings, useHud, type CharacterId, type Note } from "@/game/store";
import {
  BOOKS,
  BRAZIERS,
  CELLS,
  CONSOLE,
  DOOR_CRYPT,
  DOOR_MANSION,
  FLASH_POS,
  FOUNTAIN,
  GHOST,
  HIDES,
  IVAN,
  MEDS,
  NOTES,
  SPAWN,
  buildWorld,
  collide,
  descendCrypt,
  footY,
  segmentBlocked,
  zoneForY,
  type WorldHandle,
} from "@/game/world";

type Mind = {
  x: number;
  z: number;
  y: number;
  yaw: number;
  inCrypt: boolean;
  state: "patrol" | "investigate" | "chase" | "search" | "attack";
  wp: number;
  waypoints: Array<{ x: number; z: number }>;
  timer: number;
  attackCd: number;
  stuck: number;
  lost: number;
  ix: number;
  iz: number;
  active: boolean;
  struck: boolean;
  damage: number;
  speedPatrol: number;
  speedChase: number;
  vision: number;
  ghostDoors: boolean;
  actor: Actor;
  kind: "elizabeth" | "shade";
};

type Snap = {
  x: number;
  z: number;
  inCrypt: boolean;
  flash: boolean;
  keyM: boolean;
  keyC: boolean;
  entered: boolean;
  consoleSeen: boolean;
  cryptEntered: boolean;
  books: number[];
  braziers: boolean[];
  meds: boolean[];
  cells: boolean[];
  noteIds: string[];
  doorM: boolean;
  doorC: boolean;
  tutorialDone: boolean;
  ivanLine: number;
};

const NOTE_COPY: Note[] = [
  {
    id: "path",
    title: "Nota en el camino",
    body: "Si lees esto, ya pulsaste start. La llave de la casa duerme en la fuente del oeste. No enciendas la luz cuando ella esté cerca.",
  },
  {
    id: "library",
    title: "Nota de la biblioteca",
    body: "La condesa se nombra en tres signos. Primero la sangre. Después el espejo. Al final la luna. Solo entonces el cajón suelta la llave de abajo.",
  },
  {
    id: "study",
    title: "Nota del estudio",
    body: "No es un cartucho. Es un censo. Quien muere en la partida no despierta. En la cripta, enciende los tres braseros.",
  },
  {
    id: "cottage",
    title: "Nota de la cabaña",
    body: "Vi la consola encenderse sola. Muestra cosas que aún no pasan. Si oyes el vestido, deja de correr.",
  },
  {
    id: "crypt",
    title: "Inscripción",
    body: "Erzsébet cuenta las noches. El fuego le devuelve la cuenta. Apaga tu luz y agáchate tras la piedra si el vestido se acerca.",
  },
];

const WORDS = ["Luna", "Sangre", "Espejo"];
const SOLUTION = [1, 2, 0];
const HELPERS = [
  { x: 0, z: 7.2 },
  { x: 0, z: 1.5 },
  { x: -9.2, z: 2.6 },
  { x: 9.2, z: 2.6 },
  { x: 0, z: -7.2 },
  { x: 0, z: -16.4 },
  { x: 0, z: -27 },
];
const EL_WPS = [
  { x: 0, z: 6.2 },
  { x: 0, z: 1.6 },
  { x: -9.4, z: 2.4 },
  { x: -10.2, z: 6.4 },
  { x: 0, z: 1.6 },
  { x: 9.2, z: 3.2 },
  { x: 9.6, z: 6.8 },
  { x: 0, z: -7.4 },
  { x: 3.2, z: -8.4 },
  { x: 0, z: 4 },
];
const SH1 = [
  { x: 23, z: 1 },
  { x: 28, z: -3 },
  { x: 30, z: 6 },
  { x: 24, z: 8 },
];
const SH2 = [
  { x: -32, z: 16 },
  { x: -36, z: 6 },
  { x: -30, z: -2 },
  { x: -34, z: 10 },
];

const _fwd = new THREE.Vector3();
const _look = new THREE.Vector3();

declare global {
  interface Window {
    __controlsTest?: {
      getYaw: () => number;
      getSpeed: () => number;
      setKeys?: (codes: string[]) => void;
    };
    __ready?: boolean;
    __game?: {
      teleport: (x: number, z: number) => void;
      interact: () => void;
      state: () => Record<string, unknown>;
    };
  }
}

export function mountGame(canvas: HTMLCanvasElement) {
  const low =
    (navigator as Navigator & { deviceMemory?: number }).deviceMemory !== undefined &&
    ((navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8) <= 4;
  const hud0 = useHud.getState();
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: !low,
    alpha: false,
    powerPreference: "high-performance",
    failIfMajorPerformanceCaveat: false,
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, low ? 1 : 1.35));
  renderer.setClearColor(0x0b2428);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = hud0.shadows;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const world = buildWorld(hud0.shadows);
  const camera = new THREE.PerspectiveCamera(62, 1, 0.08, 220);
  const audio = getAudio();
  const player = createSurvivor(hud0.character);
  world.scene.add(player.group);
  const elizabeth = makeMind("elizabeth", createElizabeth(), EL_WPS, {
    damage: 34,
    speedPatrol: 1.65,
    speedChase: 4.55,
    vision: 13,
    ghostDoors: true,
  });
  const shadeA = makeMind("shade", createShade(), SH1, {
    damage: 16,
    speedPatrol: 1.3,
    speedChase: 3.3,
    vision: 9,
    ghostDoors: false,
  });
  const shadeB = makeMind("shade", createShade(), SH2, {
    damage: 14,
    speedPatrol: 1.15,
    speedChase: 3.1,
    vision: 8.5,
    ghostDoors: false,
  });
  shadeA.active = true;
  shadeB.active = true;
  world.scene.add(elizabeth.actor.group, shadeA.actor.group, shadeB.actor.group);
  elizabeth.actor.group.visible = false;
  player.group.position.set(SPAWN.x, 0, SPAWN.z);
  player.group.visible = false;
  const ivan = createCrouchedNpc();
  ivan.position.set(IVAN.x, 0, IVAN.z);
  ivan.rotation.y = Math.PI / 2 + Math.PI;
  world.scene.add(ivan);
  const ghost = createShade();
  ghost.group.position.set(GHOST.x, 0, GHOST.z);
  for (const m of ghost.materials) {
    m.transparent = true;
    m.opacity = 0.4;
  }
  world.scene.add(ghost.group);

  const spot = new THREE.SpotLight(0xffe2c0, 0, 17, 0.6, 0.55, 1);
  const spotTarget = new THREE.Object3D();
  world.scene.add(spot, spotTarget);
  spot.target = spotTarget;

  const pickups = spawnPickups(world);
  const bookSprites = spawnBooks(world);

  const st = {
    x: SPAWN.x,
    z: SPAWN.z,
    y: 0,
    yaw: 0,
    camYaw: 0,
    pitch: 0.2,
    speed: 0,
    inCrypt: false,
    crouch: false,
    sprinting: false,
    flash: false,
    flashOn: false,
    battery: 100,
    keyM: false,
    keyC: false,
    entered: false,
    consoleSeen: false,
    cryptEntered: false,
    books: [0, 0, 0],
    braziers: [false, false, false],
    meds: [true, true, true],
    cells: [true, true],
    notes: [] as string[],
    doorM: false,
    doorC: false,
    health: 100,
    invuln: 0,
    hurt: 0,
    shake: 0,
    foot: 0,
    interactCd: 0,
    whisper: 12,
    subLeft: 0,
    toastLeft: 0,
    tutorialT: 0,
    tutorialDone: false,
    played: 0,
    sealing: 0,
    ivanLine: 0,
    ghostSeen: false,
    bark: 0,
    introT: 0,
    character: hud0.character as CharacterId,
    snapped: false,
  };
  let snap: Snap = capture();
  let hudAcc = 0;
  let alive = true;
  const timer = new THREE.Timer();
  timer.connect(document);
  let acc = 0;
  const qa = new URLSearchParams(window.location.search).has("qa");

  function capture(): Snap {
    return {
      x: st.x,
      z: st.z,
      inCrypt: st.inCrypt,
      flash: st.flash,
      keyM: st.keyM,
      keyC: st.keyC,
      entered: st.entered,
      consoleSeen: st.consoleSeen,
      cryptEntered: st.cryptEntered,
      books: [...st.books],
      braziers: [...st.braziers],
      meds: [...st.meds],
      cells: [...st.cells],
      noteIds: [...st.notes],
      doorM: st.doorM,
      doorC: st.doorC,
      tutorialDone: st.tutorialDone,
      ivanLine: st.ivanLine,
    };
  }

  function apply(s: Snap) {
    st.x = s.x;
    st.z = s.z;
    st.inCrypt = s.inCrypt;
    st.y = footY(st.x, st.z, st.inCrypt);
    st.flash = s.flash;
    st.flashOn = false;
    st.battery = Math.max(st.battery, 55);
    st.keyM = s.keyM;
    st.keyC = s.keyC;
    st.entered = s.entered;
    st.consoleSeen = s.consoleSeen;
    st.cryptEntered = s.cryptEntered;
    st.books = [...s.books];
    st.braziers = [...s.braziers];
    st.meds = [...s.meds];
    st.cells = [...s.cells];
    st.notes = [...s.noteIds];
    st.doorM = s.doorM;
    st.doorC = s.doorC;
    st.tutorialDone = s.tutorialDone;
    st.ivanLine = s.ivanLine;
    st.health = 100;
    st.invuln = 1.2;
    st.crouch = false;
    st.sealing = 0;
    elizabeth.active = st.entered;
    elizabeth.state = "patrol";
    elizabeth.x = 0;
    elizabeth.z = st.cryptEntered ? -8 : 4;
    elizabeth.inCrypt = false;
    elizabeth.stuck = 0;
    elizabeth.lost = 0;
    syncWorld();
    say("Vuelves al último lugar que la casa recuerda.", 3.2);
  }

  function fullReset() {
    st.x = SPAWN.x;
    st.z = SPAWN.z;
    st.y = 0;
    st.yaw = 0;
    st.camYaw = 0;
    st.pitch = 0.2;
    st.inCrypt = false;
    st.crouch = false;
    st.flash = false;
    st.flashOn = false;
    st.battery = 100;
    st.keyM = false;
    st.keyC = false;
    st.entered = false;
    st.consoleSeen = false;
    st.cryptEntered = false;
    st.books = [0, 0, 0];
    st.braziers = [false, false, false];
    st.meds = [true, true, true];
    st.cells = [true, true];
    st.notes = [];
    st.doorM = false;
    st.doorC = false;
    st.health = 100;
    st.tutorialDone = false;
    st.tutorialT = 0;
    st.ivanLine = 0;
    st.ghostSeen = false;
    st.sealing = 0;
    st.played = 0;
    elizabeth.active = false;
    elizabeth.state = "patrol";
    elizabeth.x = 0;
    elizabeth.z = 3.2;
    elizabeth.inCrypt = false;
    shadeA.x = SH1[0]?.x ?? 23;
    shadeA.z = SH1[0]?.z ?? 1;
    shadeB.x = SH2[0]?.x ?? -32;
    shadeB.z = SH2[0]?.z ?? 16;
    ghost.group.visible = true;
    for (const m of elizabeth.actor.materials) m.opacity = 1;
    syncWorld();
    snap = capture();
  }

  function syncWorld() {
    world.doors.mansion.collider.active = !st.doorM;
    world.doors.crypt.collider.active = !st.doorC;
    world.doors.mansion.pivot.rotation.y = st.doorM ? 1.35 * world.doors.mansion.sign : 0;
    world.doors.crypt.pivot.rotation.y = st.doorC ? 1.35 * world.doors.crypt.sign : 0;
    pickups.flash.visible = !st.flash;
    pickups.keyM.visible = !st.keyM;
    for (let i = 0; i < 3; i++) {
      const mesh = pickups.meds[i];
      if (mesh) mesh.visible = st.meds[i] ?? false;
      const flame = world.flames[i];
      if (flame) flame.visible = st.braziers[i] ?? false;
    }
    for (let i = 0; i < 2; i++) {
      const mesh = pickups.cells[i];
      if (mesh) mesh.visible = st.cells[i] ?? false;
    }
    paintBooks();
    world.drawer.position.x = st.keyC ? -12.2 : -12.55;
    elizabeth.actor.group.visible = elizabeth.active && st.sealing < 6;
    pushHud(true);
  }

  function paintBooks() {
    for (let i = 0; i < 3; i++) {
      const sprite = bookSprites[i];
      if (!sprite) continue;
      const word = WORDS[st.books[i] ?? 0] ?? "Luna";
      paintLabel(sprite.material.map as THREE.CanvasTexture, word);
    }
  }

  function say(text: string, sec = 4.6) {
    st.subLeft = sec;
    useHud.setState({ subtitle: text });
  }

  function toast(text: string) {
    st.toastLeft = 3.4;
    useHud.setState({ toast: text });
  }

  function objective() {
    if (!st.flash) return "Recoge la linterna del camino";
    if (!st.keyM) return "Busca la llave en la fuente del jardín";
    if (!st.entered) return "Abre la mansión y entra";
    if (!st.keyC) return "En la biblioteca: sangre, espejo, luna";
    if (!st.consoleSeen) return "Examina la consola del estudio";
    if (!st.cryptEntered) return "Abre la cripta, al norte del estudio";
    const n = st.braziers.filter(Boolean).length;
    if (n < 3) return `Enciende los tres braseros (${n}/3)`;
    return "La condesa se debilita";
  }

  function targetOf() {
    if (!st.flash) return FLASH_POS;
    if (!st.keyM) return FOUNTAIN;
    if (!st.entered) return DOOR_MANSION;
    if (!st.keyC) return BOOKS[0] ?? FOUNTAIN;
    if (!st.consoleSeen) return CONSOLE;
    if (!st.cryptEntered) return DOOR_CRYPT;
    const i = st.braziers.findIndex((v) => !v);
    return i >= 0 ? BRAZIERS[i] ?? null : null;
  }

  function items() {
    const list: string[] = [];
    if (st.flash) list.push(st.flashOn ? "Linterna encendida" : "Linterna");
    if (st.keyM) list.push("Llave de la mansión");
    if (st.keyC) list.push("Llave de la cripta");
    return list;
  }

  function notes(): Note[] {
    return NOTE_COPY.filter((n) => st.notes.includes(n.id));
  }

  function pushHud(force = false) {
    const phase = useHud.getState().phase;
    useHud.setState({
      health: Math.round(st.health),
      battery: Math.round(st.battery),
      objective: objective(),
      prompt: force ? useHud.getState().prompt : useHud.getState().prompt,
      items: items(),
      notes: notes(),
      flashOn: st.flashOn,
      hasFlash: st.flash,
      crouching: st.crouch,
      sprinting: st.sprinting,
      nearThreat: threatNear(),
      braziers: st.braziers.filter(Boolean).length,
      character: st.character,
    });
    if (dom.root) dom.root.dataset.threat = threatNear() && phase === "play" ? "1" : "0";
    void force;
  }

  function threatNear() {
    return [elizabeth, shadeA, shadeB].some((m) => m.active && Math.hypot(m.x - st.x, m.z - st.z) < 9);
  }

  function hidden() {
    if (!st.crouch) return false;
    return HIDES.some((h) => {
      if (h.id === "sarco" && !st.inCrypt) return false;
      if (h.id !== "sarco" && st.inCrypt) return false;
      return Math.hypot(st.x - h.x, st.z - h.z) < h.r;
    });
  }

  function damage(n: number) {
    if (st.invuln > 0 || st.sealing > 0) return;
    const phase = useHud.getState().phase;
    if (phase !== "play") return;
    st.health = Math.max(0, st.health - n);
    st.invuln = 0.85;
    st.hurt = 1;
    st.shake = 1;
    audio.hit();
    pushHud(true);
    if (st.health <= 0) {
      useHud.setState({ phase: "dead", health: 0, subtitle: "" });
    }
  }

  function learn(id: string, sec = 5) {
    const note = NOTE_COPY.find((n) => n.id === id);
    if (!note) return;
    if (!st.notes.includes(id)) {
      st.notes.push(id);
      checkpoint();
    }
    say(note.body, sec);
  }

  function checkpoint() {
    snap = capture();
  }

  function canSee(m: Mind) {
    if (!m.active) return false;
    const dx = st.x - m.x;
    const dz = st.z - m.z;
    const dist = Math.hypot(dx, dz) || 0.0001;
    const hide = hidden();
    if (hide && !(st.flashOn && dist < 5.5) && !(m.state === "chase" && dist < 1.55)) return false;
    let vision = st.crouch ? m.vision * 0.5 : m.vision;
    if (st.flashOn) vision *= 1.3;
    if (dist > vision) return false;
    if (Math.abs(m.y - st.y) > 2.8) return false;
    const fx = -Math.sin(m.yaw);
    const fz = -Math.cos(m.yaw);
    if ((fx * dx + fz * dz) / dist < 0.62) return false;
    const zone = zoneForY(m.y);
    if (segmentBlocked(m.x, m.z, st.x, st.z, world.colliders, m.ghostDoors, zone)) return false;
    return true;
  }

  function canHear(m: Mind) {
    const dist = Math.hypot(m.x - st.x, m.z - st.z);
    if (Math.abs(m.y - st.y) > 3.2) return st.sprinting && dist < 8;
    if (st.sprinting && dist < 12) return true;
    if (!st.crouch && st.speed > 0.6 && dist < 5.2) return true;
    return false;
  }

  function stepMind(m: Mind, tx: number, tz: number, speed: number, dt: number) {
    const dx = tx - m.x;
    const dz = tz - m.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.4) return true;
    const vx = (dx / d) * speed;
    const vz = (dz / d) * speed;
    m.yaw = Math.atan2(-vx, -vz);
    const zone = zoneForY(m.y);
    const moved = collide(m.x + vx * dt, m.z + vz * dt, 0.32, zone, world.colliders, m.ghostDoors);
    const travel = Math.hypot(moved.x - m.x, moved.z - m.z);
    if (travel < speed * dt * 0.25) {
      const ax = collide(m.x + vx * dt, m.z, 0.32, zone, world.colliders, m.ghostDoors);
      const az = collide(m.x, m.z + vz * dt, 0.32, zone, world.colliders, m.ghostDoors);
      if (Math.hypot(ax.x - m.x, ax.z - m.z) > Math.hypot(az.x - m.x, az.z - m.z)) {
        m.x = ax.x;
        m.z = ax.z;
      } else {
        m.x = az.x;
        m.z = az.z;
      }
      m.stuck += dt;
    } else {
      m.x = moved.x;
      m.z = moved.z;
      m.stuck = Math.max(0, m.stuck - dt);
    }
    m.inCrypt = descendCrypt(m.x, m.z, m.y, m.inCrypt);
    m.y = footY(m.x, m.z, m.inCrypt);
    return false;
  }

  function helperFor(m: Mind) {
    let best = HELPERS[0] ?? { x: 0, z: 0 };
    let score = Infinity;
    for (const h of HELPERS) {
      const s = Math.hypot(h.x - m.x, h.z - m.z) + Math.hypot(h.x - st.x, h.z - st.z);
      if (s < score) {
        score = s;
        best = h;
      }
    }
    return best;
  }

  function updateMind(m: Mind, dt: number) {
    if (!m.active) {
      m.actor.group.visible = false;
      return;
    }
    m.attackCd = Math.max(0, m.attackCd - dt);
    const see = canSee(m);
    const hear = canHear(m);
    const dist = Math.hypot(m.x - st.x, m.z - st.z);
    if (see && m.state !== "attack") {
      if (m.state !== "chase") {
        if (m.kind === "elizabeth") say(pick(["Quédate.", "Te oigo respirar.", "Esta casa ya te anotó."]), 2.4);
        audio.stinger();
      }
      m.state = dist < 1.35 ? "attack" : "chase";
      m.lost = 0;
      m.ix = st.x;
      m.iz = st.z;
    }
    if (m.state === "patrol") {
      if (hear) {
        m.state = "investigate";
        m.ix = st.x;
        m.iz = st.z;
        m.timer = 0;
      } else {
        const wp = m.waypoints[m.wp] ?? m.waypoints[0];
        if (wp && stepMind(m, wp.x, wp.z, m.speedPatrol, dt)) m.wp = (m.wp + 1) % m.waypoints.length;
      }
    } else if (m.state === "investigate") {
      m.timer += dt;
      const arrived = stepMind(m, m.ix, m.iz, m.speedPatrol * 1.35, dt);
      if (arrived && m.timer > 2.4) m.state = "patrol";
      if (m.timer > 8) m.state = "patrol";
    } else if (m.state === "chase") {
      if (!see) m.lost += dt;
      else m.lost = 0;
      const goal = m.stuck > 0.65 ? helperFor(m) : { x: st.x, z: st.z };
      stepMind(m, goal.x, goal.z, m.kind === "elizabeth" && st.inCrypt ? m.speedChase + 0.45 : m.speedChase, dt);
      if (dist < 1.32 && see) {
        m.state = "attack";
        m.timer = 0;
        m.struck = false;
      }
      if (m.lost > 4.2) {
        m.state = "search";
        m.timer = 0;
      }
      if (m.kind === "elizabeth" && m.lost === 0 && Math.random() < dt * 0.08) {
        say(pick(["No hay puerta que yo no cruce.", "Apaga eso.", "Tus amigos también jugaron."]), 2.2);
      }
    } else if (m.state === "search") {
      m.timer += dt;
      stepMind(m, m.ix, m.iz, m.speedPatrol, dt);
      if (m.timer > 3.2) m.state = "patrol";
    } else if (m.state === "attack") {
      m.timer += dt;
      m.yaw = Math.atan2(-(st.x - m.x), -(st.z - m.z));
      if (!m.struck && m.timer > 0.42) {
        m.struck = true;
        const safe = hidden() && !st.flashOn;
        if (dist < 1.7 && !safe) damage(m.damage);
      }
      if (m.timer > 1.15) {
        m.struck = false;
        m.timer = 0;
        m.state = dist < 2.3 ? "attack" : "chase";
        if (m.state === "attack" && dist >= 1.7) m.state = "chase";
      }
    }
    if (m.kind === "shade" && m.stuck > 1.4) {
      m.wp = (m.wp + 1) % m.waypoints.length;
      m.stuck = 0;
      if (m.state === "chase") m.state = "patrol";
    }
    m.y = footY(m.x, m.z, m.inCrypt);
    m.actor.group.visible = true;
    m.actor.group.position.set(m.x, m.y, m.z);
    m.actor.group.rotation.y = m.yaw + Math.PI;
    m.actor.update(timer.getElapsed(), m.state !== "attack", false, m.state === "chase", m.state === "attack");
    if (m.kind === "elizabeth" && st.sealing > 0) {
      const k = Math.max(0, 1 - st.sealing / 6);
      for (const mat of m.actor.materials) {
        mat.transparent = true;
        mat.opacity = k;
      }
      m.actor.group.position.y += st.sealing * 0.15;
    }
  }

  function nearestAct() {
    type Act = { d: number; prompt: string; run: () => void };
    const acts: Act[] = [];
    const add = (x: number, z: number, r: number, prompt: string, run: () => void, ok = true) => {
      if (!ok || prompt.length === 0) return;
      const d = Math.hypot(st.x - x, st.z - z);
      if (d <= r) acts.push({ d, prompt, run });
    };
    add(FLASH_POS.x, FLASH_POS.z, 1.7, "Recoger linterna", () => {
      st.flash = true;
      st.flashOn = true;
      pickups.flash.visible = false;
      audio.chime();
      say("La luz es corta. Úsala a pulsos cuando entres.", 3.6);
      checkpoint();
    }, !st.flash);
    add(NOTES.path.x, NOTES.path.z, 1.6, "Leer nota", () => learn("path"), true);
    add(FOUNTAIN.x, FOUNTAIN.z, 2.5, st.keyM ? "La fuente calla" : "Pedir la llave", () => {
      if (st.keyM) return;
      st.keyM = true;
      pickups.keyM.visible = false;
      audio.chime();
      say("El agua suelta una llave fría. La cerradura de la mansión la recuerda.", 4.2);
      checkpoint();
    });
    add(DOOR_MANSION.x, DOOR_MANSION.z, 2.1, st.doorM ? "" : st.keyM ? "Abrir la mansión" : "Puerta cerrada", () => {
      if (st.doorM) return;
      if (!st.keyM) {
        say("La cerradura no cede.", 2.2);
        return;
      }
      st.doorM = true;
      world.doors.mansion.collider.active = false;
      audio.creak();
      say("La puerta cede hacia dentro. Algo, al fondo, deja de fingir que duerme.", 4);
      checkpoint();
    });
    add(NOTES.library.x, NOTES.library.z, 1.6, "Leer nota", () => learn("library"));
    for (let i = 0; i < BOOKS.length; i++) {
      const b = BOOKS[i];
      if (!b) continue;
      add(b.x, b.z, 1.65, `Símbolo: ${WORDS[st.books[i] ?? 0]}`, () => {
        st.books[i] = ((st.books[i] ?? 0) + 1) % 3;
        paintBooks();
        const ok = SOLUTION.every((v, idx) => st.books[idx] === v);
        if (ok && !st.keyC) {
          st.keyC = true;
          audio.chime();
          say("El cajón cede. Dentro, la llave de la cripta.", 3.8);
          checkpoint();
        } else if (SOLUTION.every((_, idx) => st.books[idx] !== 0) && !ok) {
          say("El cajón sigue cerrado.", 1.8);
        }
      });
    }
    add(IVAN.x, IVAN.z, 2.1, "Hablar con Iván", () => {
      const lines = [
        "Iván: No corras si oyes el vestido. Ella sigue el ruido.",
        "Iván: Biblioteca, de frente al estante. Sangre, espejo, luna.",
        "Iván: Yo no bajo a la cripta. Si vuelves, no me mires a los ojos.",
      ];
      say(lines[st.ivanLine % lines.length] ?? lines[0] ?? "", 4);
      st.ivanLine++;
    }, st.entered && !st.inCrypt);
    add(NOTES.study.x, NOTES.study.z, 1.6, "Leer nota", () => learn("study"));
    add(CONSOLE.x, CONSOLE.z, 1.8, "Mirar la consola", () => {
      if (!st.consoleSeen) {
        st.consoleSeen = true;
        checkpoint();
      }
      world.screen.emissive.set(0xc43a4a);
      world.screen.emissiveIntensity = 0.9;
      say("La pantalla te muestra en el recibidor, un minuto atrás. O dentro de una hora. Tu cara ya está dentro.", 5.2);
    });
    add(DOOR_CRYPT.x, DOOR_CRYPT.z, 2, st.doorC ? "" : st.keyC ? "Abrir la cripta" : "Hace falta otra llave", () => {
      if (st.doorC) return;
      if (!st.keyC) {
        say("Esta cerradura espera la llave de la biblioteca.", 2.6);
        return;
      }
      st.doorC = true;
      world.doors.crypt.collider.active = false;
      audio.creak();
      say("Aire viejo. Los escalones bajan más de lo que la casa admite.", 3.6);
      checkpoint();
    });
    add(NOTES.crypt.x, NOTES.crypt.z, 1.7, "Leer inscripción", () => learn("crypt"), st.inCrypt);
    for (let i = 0; i < BRAZIERS.length; i++) {
      const b = BRAZIERS[i];
      if (!b) continue;
      add(b.x, b.z, 1.7, st.braziers[i] ? "Brasero encendido" : "Encender brasero", () => {
        if (st.braziers[i]) return;
        st.braziers[i] = true;
        const flame = world.flames[i];
        if (flame) flame.visible = true;
        audio.chime();
        const n = st.braziers.filter(Boolean).length;
        if (n >= 3) beginSeal();
        else {
          say(`El fuego acepta el nombre. Quedan ${3 - n}.`, 2.8);
          checkpoint();
        }
      }, st.inCrypt);
    }
    add(NOTES.cottage.x, NOTES.cottage.z, 1.6, "Leer nota", () => learn("cottage"));
    for (let i = 0; i < MEDS.length; i++) {
      const m = MEDS[i];
      if (!m) continue;
      add(m.x, m.z, 1.5, "Tomar vial", () => {
        if (!st.meds[i]) return;
        st.meds[i] = false;
        const mesh = pickups.meds[i];
        if (mesh) mesh.visible = false;
        st.health = Math.min(100, st.health + 45);
        audio.chime();
        say("Sabe a hierro. El pulso vuelve.", 2.2);
        checkpoint();
      }, st.meds[i]);
    }
    for (let i = 0; i < CELLS.length; i++) {
      const c = CELLS[i];
      if (!c) continue;
      add(c.x, c.z, 1.5, "Recoger pilas", () => {
        if (!st.cells[i]) return;
        st.cells[i] = false;
        const mesh = pickups.cells[i];
        if (mesh) mesh.visible = false;
        st.battery = Math.min(100, st.battery + 50);
        audio.chime();
        say("Pilas gastadas, pero todavía dan luz.", 2.2);
      }, st.cells[i]);
    }
    add(GHOST.x, GHOST.z, 2.2, "Escuchar", () => {
      st.ghostSeen = true;
      ghost.group.visible = false;
      say("Salí del juego hace tres noches. El cuerpo sigue en la cama. No mires la pantalla al volver.", 5);
    }, ghost.group.visible);
    acts.sort((a, b) => a.d - b.d);
    return acts[0] ?? null;
  }

  function doInteract() {
    if (st.interactCd > 0 || st.sealing > 0) return;
    const phase = useHud.getState().phase;
    if (phase !== "play") return;
    const act = nearestAct();
    if (!act || !act.prompt) return;
    st.interactCd = 0.28;
    act.run();
    pushHud(true);
  }

  function beginSeal() {
    st.sealing = 0.01;
    elizabeth.state = "patrol";
    audio.stinger();
    say("Los tres nombres arden. Elizabeth suelta el cuello de la noche.", 4.5);
  }

  function updatePlayer(dt: number) {
    const phase = useHud.getState().phase;
    const paused =
      phase !== "play" ||
      useHud.getState().showNotes ||
      useHud.getState().showHelp ||
      useHud.getState().showSettings ||
      st.sealing > 0;
    if (input.crouchToggle) {
      input.crouchToggle = false;
      if (!paused) st.crouch = !st.crouch;
    }
    if (input.flashToggle) {
      input.flashToggle = false;
      if (st.flash && st.battery > 1) st.flashOn = !st.flashOn;
      else if (!st.flash) say("Aún no tienes luz.", 1.6);
    }
    if (input.interact) {
      input.interact = false;
      doInteract();
    }
    st.interactCd = Math.max(0, st.interactCd - dt);
    st.invuln = Math.max(0, st.invuln - dt);
    if (paused) {
      st.speed = 0;
      st.sprinting = false;
      return;
    }
    const wantSprint =
      input.sprintHeld || keyDown("ShiftLeft") || keyDown("ShiftRight") || keyDown("Space");
    if (wantSprint) st.crouch = false;
    st.sprinting = wantSprint;
    let ix = input.stickX;
    let iz = input.stickY;
    if (keyDown("KeyA") || keyDown("ArrowLeft")) ix -= 1;
    if (keyDown("KeyD") || keyDown("ArrowRight")) ix += 1;
    if (keyDown("KeyW") || keyDown("ArrowUp")) iz += 1;
    if (keyDown("KeyS") || keyDown("ArrowDown")) iz -= 1;
    const mag = Math.hypot(ix, iz);
    if (mag > 1) {
      ix /= mag;
      iz /= mag;
    }
    const fx = -Math.sin(st.camYaw);
    const fz = -Math.cos(st.camYaw);
    const rx = Math.cos(st.camYaw);
    const rz = -Math.sin(st.camYaw);
    const mx = fx * iz + rx * ix;
    const mz = fz * iz + rz * ix;
    const moving = mx * mx + mz * mz > 0.001;
    const speed = st.crouch ? 1.55 : st.sprinting ? 5.35 : 3.15;
    if (moving) {
      const len = Math.hypot(mx, mz) || 1;
      const vx = (mx / len) * speed;
      const vz = (mz / len) * speed;
      const targetYaw = Math.atan2(-vx, -vz);
      st.yaw = dampAngle(st.yaw, targetYaw, 8, dt);
      const zone = zoneForY(st.y);
      const next = collide(st.x + vx * dt, st.z + vz * dt, 0.34, zone, world.colliders, false);
      st.speed = Math.hypot(next.x - st.x, next.z - st.z) / dt;
      st.x = next.x;
      st.z = next.z;
    } else st.speed = 0;
    const lim = 50;
    const rr = Math.hypot(st.x, st.z);
    if (rr > lim) {
      st.x *= lim / rr;
      st.z *= lim / rr;
    }
    st.inCrypt = descendCrypt(st.x, st.z, st.y, st.inCrypt);
    st.y = footY(st.x, st.z, st.inCrypt);
    if (!st.entered && st.x > -13.4 && st.x < 13.4 && st.z < 9.5 && st.z > -11.5 && st.y > -1) {
      st.entered = true;
      elizabeth.active = true;
      elizabeth.x = 0;
      elizabeth.z = 2.4;
      elizabeth.y = 0;
      say("Elizabeth: Bienvenida a mi casa. Quédate... viva.", 4.2);
      toast("Ella ya está despierta.");
      checkpoint();
    }
    if (!st.cryptEntered && st.inCrypt && st.z < -23) {
      st.cryptEntered = true;
      say("Abajo no hay noche. Solo el juego, boca arriba.", 3.4);
      checkpoint();
    }
    if (st.entered && st.flash) {
      if (st.flashOn) st.battery = Math.max(0, st.battery - 12 * dt);
      else st.battery = Math.min(100, st.battery + 8 * dt);
      if (st.battery <= 0) st.flashOn = false;
    }
    if (moving) {
      st.foot -= dt;
      const step = st.crouch ? 0.62 : st.sprinting ? 0.32 : 0.48;
      if (st.foot <= 0) {
        st.foot = step;
        audio.foot();
      }
    }
  }

  function update(dt: number) {
    const phase = useHud.getState().phase;
    if (commands.startIntro) {
      commands.startIntro = false;
      st.character = useHud.getState().character;
      swapPlayer(st.character);
      fullReset();
      st.introT = 0;
      useHud.setState({ phase: "intro", showNotes: false, showHelp: false, showSettings: false, banner: "" });
    }
    if (commands.skipIntro && phase === "intro") {
      commands.skipIntro = false;
      st.introT = 20;
    }
    if (commands.restartCheckpoint) {
      commands.restartCheckpoint = false;
      apply(snap);
      useHud.setState({ phase: "play", showNotes: false });
    }
    if (commands.restartChapter) {
      commands.restartChapter = false;
      fullReset();
      st.tutorialDone = false;
      useHud.setState({ phase: "play", banner: "", subtitle: "" });
    }
    if (commands.toMenu) {
      commands.toMenu = false;
      useHud.setState({ phase: "menu", showNotes: false, showHelp: false, showSettings: false, banner: "", subtitle: "" });
    }
    if (phase === "intro") {
      st.introT += dt;
      scriptIntro(st.introT);
      if (st.introT >= 16.4) {
        st.camYaw = 0;
        st.pitch = 0.18;
        useHud.setState({ phase: "play", banner: "" });
        say("La grava está fría. La mansión ya sabe tu nombre.", 3.6);
      }
      return;
    }
    if (phase === "menu" || phase === "select") {
      const t = timer.getElapsed();
      const a = t * 0.08;
      camera.position.set(Math.sin(a) * 26, 8.5, Math.cos(a) * 24);
      camera.lookAt(0, 3, -1);
      ambience(dt, t);
      return;
    }
    if (phase === "ending" || phase === "dead" || phase === "pause") {
      ambience(dt, timer.getElapsed());
      if (phase !== "pause") return;
    }
    updatePlayer(dt);
    const overlays = useHud.getState();
    const sim =
      phase === "play" && !overlays.showNotes && !overlays.showHelp && !overlays.showSettings;
    if (sim && st.sealing === 0) {
      updateMind(elizabeth, dt);
      updateMind(shadeA, dt);
      updateMind(shadeB, dt);
    } else if (st.sealing > 0 && sim) {
      st.sealing += dt;
      elizabeth.x = THREE.MathUtils.damp(elizabeth.x, 0, 2, dt);
      elizabeth.z = THREE.MathUtils.damp(elizabeth.z, -29, 2, dt);
      elizabeth.inCrypt = true;
      elizabeth.y = -6;
      updateMind(elizabeth, dt * 0.15);
      if (st.sealing > 2.2 && st.sealing < 2.4) say("Despiertas en la alfombra. El mando sigue caliente.", 4);
      if (st.sealing > 6.5) {
        st.sealing = 0;
        useHud.setState({ phase: "ending", chapterDone: true, subtitle: "" });
        persistSettings();
      }
    }
    if (!st.tutorialDone && phase === "play") {
      st.tutorialT += dt;
      if (st.tutorialT > 1.1 && st.tutorialT < 1.25) toast("Palanca o WASD para moverte. Arrastra la pantalla para mirar.");
      if (st.tutorialT > 7 && st.tutorialT < 7.15) toast("Mayús corre. C agacha. F enciende la linterna.");
      if (st.tutorialT > 13 && st.tutorialT < 13.15) {
        toast("Agáchate en el armario o el seto y apaga la luz si oyes el vestido.");
        st.tutorialDone = true;
      }
    }
    oneShots();
    const act = phase === "play" ? nearestAct() : null;
    let prompt = act?.prompt ?? "";
    if (!prompt && phase === "play") {
      const hide = HIDES.find((h) => Math.hypot(st.x - h.x, st.z - h.z) < h.r + 0.2 && (h.id === "sarco") === st.inCrypt);
      if (hide && st.crouch && !st.flashOn) prompt = "Oculto";
      else if (hide) prompt = "Agáchate y apaga la luz";
    }
    if (prompt !== useHud.getState().prompt) useHud.setState({ prompt });
    ambience(dt, timer.getElapsed());
    if (st.subLeft > 0) {
      st.subLeft -= dt;
      if (st.subLeft <= 0) useHud.setState({ subtitle: "" });
    }
    if (st.toastLeft > 0) {
      st.toastLeft -= dt;
      if (st.toastLeft <= 0) useHud.setState({ toast: "" });
    }
    hudAcc += dt;
    if (hudAcc > 0.12) {
      hudAcc = 0;
      pushHud();
    }
  }

  const seen = new Set<string>();
  function oneShots() {
    const spots = [
      { id: "cem", x: 26, z: 2, r: 5, text: "Las lápidas no tienen fechas. Solo partidas." },
      { id: "cot", x: 17, z: 29, r: 4, text: "La cabaña tiene la puerta entreabierta." },
    ];
    for (const s of spots) {
      if (seen.has(s.id)) continue;
      if (Math.hypot(st.x - s.x, st.z - s.z) < s.r) {
        seen.add(s.id);
        say(s.text, 3.2);
      }
    }
  }

  function scriptIntro(t: number) {
    if (t < 7) {
      const a = t * 0.18;
      camera.position.set(Math.sin(a) * 28, 11, Math.cos(a) * 20);
      camera.lookAt(0, 4, -1);
      if (t > 0.4 && t < 0.6) say("Esta noche encontraron un juego sin editor y sin título.", 4.2);
    } else if (t < 12) {
      const u = (t - 7) / 5;
      camera.position.set(0, 7 - u * 4, 24 - u * 8);
      camera.lookAt(0, 2.2, 6);
      if (t > 7.2 && t < 7.4) say("La caja decía: si mueres en el juego, mueres de verdad.", 4);
      useHud.setState({ banner: t > 8.6 && t < 12 ? "STAY ALIVE" : "" });
    } else {
      const u = Math.min(1, (t - 12) / 4);
      camera.position.set(0, 3.4 - u * 1.4, 27.2);
      camera.lookAt(0, 1.4, 18);
      if (t > 12.2 && t < 12.4) say("Alguien pulsó start. El televisor se apagó. Tú no.", 3.6);
      useHud.setState({ banner: "" });
    }
    player.group.position.set(SPAWN.x, 0, SPAWN.z);
    player.group.rotation.y = Math.PI;
  }

  function ambience(dt: number, time: number) {
    world.sky.uniforms.uTime.value = time;
    world.candles.emissiveIntensity = 0.65 + Math.sin(time * 9.5) * 0.18 + Math.sin(time * 23) * 0.06;
    world.foyer.intensity = (st.inCrypt ? 0.2 : inHouse() ? 2.4 : 1.35) * (0.85 + Math.sin(time * 8) * 0.08);
    const lit = st.braziers.filter(Boolean).length;
    world.cryptLight.intensity = st.inCrypt ? 0.35 + lit * 0.55 : 0.15;
    world.hemi.intensity = st.inCrypt ? 0.18 : inHouse() ? 0.24 : 0.52;
    const fog = world.scene.fog as THREE.FogExp2;
    fog.density = st.inCrypt ? 0.055 : inHouse() ? 0.02 : 0.028;
    world.foliage.position.y = Math.sin(time * 0.7) * 0.03;
    const attr = world.fireflyPos;
    const base = world.fireflyBase;
    for (let i = 0; i < base.length / 3; i++) {
      const y0 = base[i * 3 + 1] ?? 1;
      attr.setY(i, y0 + Math.sin(time * 1.4 + i) * 0.35);
    }
    attr.needsUpdate = true;
    for (let i = 0; i < world.flames.length; i++) {
      const f = world.flames[i];
      if (!f || !f.visible) continue;
      f.scale.y = 0.85 + Math.sin(time * 7 + i) * 0.2;
    }
    const doorA = world.doors.mansion;
    const doorB = world.doors.crypt;
    doorA.pivot.rotation.y = THREE.MathUtils.damp(doorA.pivot.rotation.y, st.doorM ? 1.35 * doorA.sign : 0, 5, dt);
    doorB.pivot.rotation.y = THREE.MathUtils.damp(doorB.pivot.rotation.y, st.doorC ? 1.35 * doorB.sign : 0, 5, dt);
    world.screen.emissiveIntensity = st.consoleSeen ? 0.55 + Math.sin(time * 5) * 0.25 : 0.2 + Math.sin(time * 2) * 0.08;
    st.whisper -= dt;
    if (st.whisper <= 0 && useHud.getState().phase === "play") {
      st.whisper = 16 + Math.random() * 18;
      audio.whisper();
    }
    const near = elizabeth.active ? Math.hypot(elizabeth.x - st.x, elizabeth.z - st.z) : 99;
    const danger = elizabeth.state === "chase" || elizabeth.state === "attack" ? 1 : near < 8 ? 0.45 : 0;
    audio.setDanger(danger);
    if (danger > 0.4 && Math.random() < dt * 1.6) audio.whisper();
    world.moon.position.set(st.x + 16, 30, st.z + 12);
    world.moon.target.position.set(st.x, st.y + 1, st.z);
    world.moon.castShadow = useHud.getState().shadows;
    renderer.shadowMap.enabled = useHud.getState().shadows;
    audio.sync();
    pickups.flash.position.y = 0.32 + Math.sin(time * 2.2) * 0.06;
    pickups.flash.rotation.y = time * 0.8;
    pickups.keyM.rotation.y = time;
  }

  function inHouse() {
    return st.y > -1 && st.x > -13.5 && st.x < 13.5 && st.z > -11.6 && st.z < 9.7;
  }

  function presentPlayer(time: number) {
    player.group.position.set(st.x, st.y, st.z);
    player.group.rotation.y = st.yaw + Math.PI;
    player.torch.visible = st.flash;
    const mat = player.torch.material as THREE.MeshLambertMaterial;
    mat.emissiveIntensity = st.flashOn ? 1.3 : 0.04;
    player.update(time, st.speed > 0.25, st.crouch, st.sprinting, false);
    ivan.position.y = Math.sin(time * 1.5) * 0.02;
  }

  function presentCamera() {
    const phase = useHud.getState().phase;
    if (phase === "menu" || phase === "select" || phase === "intro") return;
    const dist = st.crouch ? 2.8 : 4.2;
    const eye = st.crouch ? 1.02 : 1.42;
    const fx = -Math.sin(st.camYaw);
    const fz = -Math.cos(st.camYaw);
    const back = dist * Math.cos(st.pitch * 0.75);
    let cx = st.x - fx * back;
    let cz = st.z - fz * back;
    const cy = st.y + eye * 0.72 + 0.25;
    const zone = zoneForY(st.y);
    for (let i = 1; i <= 8; i++) {
      const t = i / 8;
      const sx = st.x + (cx - st.x) * t;
      const sz = st.z + (cz - st.z) * t;
      const hit = collide(sx, sz, 0.22, zone, world.colliders, false);
      if (Math.hypot(hit.x - sx, hit.z - sz) > 0.03) {
        const k = Math.max(0.12, (i - 1) / 8);
        cx = st.x + (cx - st.x) * k;
        cz = st.z + (cz - st.z) * k;
        break;
      }
    }
    st.shake = Math.max(0, st.shake - 0.016);
    const jx = (Math.random() - 0.5) * st.shake * 0.18;
    const jy = (Math.random() - 0.5) * st.shake * 0.12;
    camera.position.set(cx + jx, cy + jy, cz);
    _look.set(st.x, st.y + eye + Math.sin(st.pitch) * 1.6, st.z);
    camera.lookAt(_look);
    camera.getWorldDirection(_fwd);
    spot.position.copy(camera.position);
    spotTarget.position.copy(camera.position).addScaledVector(_fwd, 8);
    spot.intensity = st.flashOn && st.battery > 0 && phase === "play" ? 16 : 0;
    if (dom.hurt) dom.hurt.style.opacity = String(Math.max(0, st.hurt));
    st.hurt = Math.max(0, st.hurt - 0.02);
    const tgt = targetOf();
    if (dom.compass && tgt && phase === "play") {
      const dx = tgt.x - st.x;
      const dz = tgt.z - st.z;
      const rx = Math.cos(st.camYaw);
      const rz = -Math.sin(st.camYaw);
      const dotF = fx * dx + fz * dz;
      const dotR = rx * dx + rz * dz;
      dom.compass.style.transform = `rotate(${Math.atan2(dotR, dotF)}rad)`;
      dom.compass.style.opacity = "1";
    } else if (dom.compass) dom.compass.style.opacity = "0";
    if (dom.root) dom.root.dataset.threat = threatNear() && phase === "play" ? "1" : "0";
  }

  function swapPlayer(id: CharacterId) {
    world.scene.remove(player.group);
    const next = createSurvivor(id);
    // Keep the same group reference by copying children is hard; reassign via closure fields.
    player.group = next.group;
    player.materials = next.materials;
    player.update = next.update;
    player.torch = next.torch;
    world.scene.add(player.group);
  }

  function resize() {
    const parent = canvas.parentElement;
    const w = parent?.clientWidth || window.innerWidth;
    const h = parent?.clientHeight || window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / Math.max(1, h);
    camera.updateProjectionMatrix();
  }
  resize();
  window.addEventListener("resize", resize);

  function onKeyDown(e: KeyboardEvent) {
    if (e.code === "Space" || e.code.startsWith("Arrow")) e.preventDefault();
    if (e.repeat) return;
    keys.add(e.code);
    audio.ensure();
    if (e.code === "KeyE") input.interact = true;
    if (e.code === "KeyF") input.flashToggle = true;
    if (e.code === "KeyC") input.crouchToggle = true;
    if (e.code === "Escape") {
      const phase = useHud.getState().phase;
      if (phase === "play") useHud.setState({ phase: "pause" });
      else if (phase === "pause") useHud.setState({ phase: "play", showNotes: false, showHelp: false, showSettings: false });
    }
  }
  function onKeyUp(e: KeyboardEvent) {
    keys.delete(e.code);
  }
  function onBlur() {
    keys.clear();
    input.sprintHeld = false;
  }
  window.addEventListener("keydown", onKeyDown);
  window.addEventListener("keyup", onKeyUp);
  window.addEventListener("blur", onBlur);

  if (qa) {
    fullReset();
    useHud.setState({ phase: "play", subtitle: "", toast: "", banner: "" });
    st.tutorialDone = true;
  }

  window.__controlsTest = {
    getYaw: () => st.yaw,
    getSpeed: () => st.speed,
    setKeys: (codes: string[]) => setForcedKeys(codes),
  };
  window.__game = {
    teleport: (x: number, z: number) => {
      st.x = x;
      st.z = z;
      st.inCrypt = descendCrypt(x, z, footY(x, z, z < -22), z < -23);
      st.y = footY(st.x, st.z, st.inCrypt);
    },
    interact: () => doInteract(),
    state: () => ({
      x: st.x,
      z: st.z,
      y: st.y,
      health: st.health,
      keyM: st.keyM,
      keyC: st.keyC,
      flash: st.flash,
      entered: st.entered,
      books: [...st.books],
      braziers: [...st.braziers],
      phase: useHud.getState().phase,
      doorM: st.doorM,
      crypt: st.inCrypt,
    }),
  };

  function frame(now: number) {
    if (!alive) return;
    timer.update(now);
    const delta = Math.min(timer.getDelta(), 0.05);
    const sens = useHud.getState().sensitivity;
    if (useHud.getState().phase === "play" && st.sealing === 0) {
      st.camYaw -= input.lookDx * sens;
      st.pitch = Math.max(-0.55, Math.min(0.7, st.pitch - input.lookDy * sens));
    }
    input.lookDx = 0;
    input.lookDy = 0;
    acc += delta;
    let steps = 0;
    const step = 1 / 60;
    while (acc >= step && steps < 5) {
      update(step);
      acc -= step;
      steps++;
    }
    const time = timer.getElapsed();
    const phaseNow = useHud.getState().phase;
    const showPlayer = phaseNow === "play" || phaseNow === "pause" || phaseNow === "dead" || phaseNow === "ending" || phaseNow === "intro";
    player.group.visible = showPlayer;
    if (phaseNow === "menu" || phaseNow === "select") elizabeth.actor.group.visible = false;
    if (showPlayer && phaseNow !== "intro") presentPlayer(time);
    else if (phaseNow === "intro") player.torch.visible = false;
    presentCamera();
    renderer.render(world.scene, camera);
    if (!window.__ready) window.__ready = true;
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  return () => {
    alive = false;
    timer.dispose();
    audio.dispose();
    window.removeEventListener("resize", resize);
    window.removeEventListener("keydown", onKeyDown);
    window.removeEventListener("keyup", onKeyUp);
    window.removeEventListener("blur", onBlur);
    delete window.__controlsTest;
    delete window.__game;
    window.__ready = false;
    renderer.dispose();
  };
}

function makeMind(
  kind: Mind["kind"],
  actor: Actor,
  waypoints: Array<{ x: number; z: number }>,
  stats: { damage: number; speedPatrol: number; speedChase: number; vision: number; ghostDoors: boolean },
): Mind {
  const wp0 = waypoints[0] ?? { x: 0, z: 0 };
  return {
    x: wp0.x,
    z: wp0.z,
    y: 0,
    yaw: 0,
    inCrypt: false,
    state: "patrol",
    wp: 0,
    waypoints,
    timer: 0,
    attackCd: 0,
    stuck: 0,
    lost: 0,
    ix: wp0.x,
    iz: wp0.z,
    active: false,
    struck: false,
    damage: stats.damage,
    speedPatrol: stats.speedPatrol,
    speedChase: stats.speedChase,
    vision: stats.vision,
    ghostDoors: stats.ghostDoors,
    actor,
    kind,
  };
}

function pick(lines: string[]) {
  return lines[Math.floor(Math.random() * lines.length)] ?? lines[0] ?? "";
}

function dampAngle(current: number, target: number, speed: number, dt: number) {
  let d = target - current;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  const max = speed * dt;
  if (Math.abs(d) <= max) return target;
  return current + Math.sign(d) * max;
}

function makeCanvas(word: string) {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 128;
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  paintLabel(tex, word);
  return tex;
}

function paintLabel(tex: THREE.CanvasTexture, word: string) {
  const canvas = tex.image as HTMLCanvasElement;
  const g = canvas.getContext("2d");
  if (!g) return;
  g.clearRect(0, 0, 256, 128);
  g.fillStyle = "#14110e";
  g.fillRect(0, 0, 256, 128);
  g.strokeStyle = "#e39a45";
  g.lineWidth = 6;
  g.strokeRect(8, 8, 240, 112);
  g.fillStyle = "#efe6d6";
  g.font = "600 40px Cinzel, Palatino, serif";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText(word, 128, 68);
  tex.needsUpdate = true;
}

function spawnBooks(world: WorldHandle) {
  const sprites: THREE.Sprite[] = [];
  for (let i = 0; i < BOOKS.length; i++) {
    const b = BOOKS[i];
    if (!b) continue;
    const tex = makeCanvas(WORDS[0] ?? "Luna");
    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true });
    const sprite = new THREE.Sprite(mat);
    sprite.position.set(b.x, 1.35, b.z);
    sprite.scale.set(0.85, 0.42, 1);
    world.scene.add(sprite);
    const stand = new THREE.Mesh(
      new THREE.BoxGeometry(0.34, 0.4, 0.08),
      new THREE.MeshLambertMaterial({ color: 0x3a2418 }),
    );
    stand.position.set(b.x, 0.95, b.z);
    world.scene.add(stand);
    sprites.push(sprite);
  }
  return sprites;
}

function spawnPickups(world: WorldHandle) {
  const gold = new THREE.MeshLambertMaterial({ color: 0xe39a45, emissive: 0xe39a45, emissiveIntensity: 0.35 });
  const paper = new THREE.MeshLambertMaterial({ color: 0xefe6d6, emissive: 0xefe6d6, emissiveIntensity: 0.15 });
  const vial = new THREE.MeshLambertMaterial({ color: 0x9d2c2c, emissive: 0x9d2c2c, emissiveIntensity: 0.3 });
  const cell = new THREE.MeshLambertMaterial({ color: 0xe39a45, emissive: 0xffd59a, emissiveIntensity: 0.4 });
  const flashMat = new THREE.MeshLambertMaterial({ color: 0x22262c, emissive: 0xe39a45, emissiveIntensity: 0.7 });

  const flash = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.32, 6), flashMat);
  body.rotation.z = Math.PI / 2;
  flash.add(body);
  flash.position.set(FLASH_POS.x, 0.35, FLASH_POS.z);
  world.scene.add(flash);

  const keyM = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.035, 6, 10), gold);
  keyM.position.set(FOUNTAIN.x, 1.35, FOUNTAIN.z + 0.8);
  world.scene.add(keyM);

  const noteSpots = [NOTES.path, NOTES.library, NOTES.study, NOTES.crypt, NOTES.cottage];
  for (const n of noteSpots) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.02, 0.2), paper);
    const y = n === NOTES.crypt ? -5.4 : 0.75;
    const lift = n === NOTES.path ? 0.25 : y;
    mesh.position.set(n.x, n === NOTES.path ? 0.2 : lift, n.z);
    mesh.rotation.y = 0.4;
    world.scene.add(mesh);
  }
  const meds: THREE.Mesh[] = [];
  for (const m of MEDS) {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.22, 6), vial);
    mesh.position.set(m.x, m === MEDS[2] ? 0.4 : 0.9, m.z);
    world.scene.add(mesh);
    meds.push(mesh);
  }
  const cells: THREE.Mesh[] = [];
  for (const c of CELLS) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.1, 0.08), cell);
    mesh.position.set(c.x, c.z < -10 ? -5.3 : 0.9, c.z);
    world.scene.add(mesh);
    cells.push(mesh);
  }
  return { flash, keyM, meds, cells };
}
