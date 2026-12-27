import * as THREE from "three";
import type { CharacterId } from "@/game/store";

export type Actor = {
  group: THREE.Group;
  materials: THREE.MeshLambertMaterial[];
  update: (time: number, moving: boolean, crouch: boolean, sprint: boolean, attack: boolean) => void;
  torch: THREE.Mesh;
};

function lambert(color: number, emissive = 0x000000, intensity = 1) {
  const m = new THREE.MeshLambertMaterial({ color, emissive, emissiveIntensity: intensity });
  return m;
}

function limb(mat: THREE.Material, w: number, h: number, d: number) {
  const pivot = new THREE.Group();
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  mesh.position.y = -h / 2;
  mesh.castShadow = true;
  pivot.add(mesh);
  return pivot;
}

export function createSurvivor(id: CharacterId): Actor {
  const mara = id === "mara";
  const skin = lambert(mara ? 0xc48b6a : 0xa97858);
  const cloth = lambert(mara ? 0x243656 : 0x4a4e55);
  const pants = lambert(mara ? 0x1a1c22 : 0x2a2420);
  const hair = lambert(mara ? 0x1a120e : 0x2a2118);
  const shoe = lambert(0x121212);
  const materials = [skin, cloth, pants, hair, shoe];
  const group = new THREE.Group();

  const legL = limb(pants, 0.16, 0.42, 0.16);
  const legR = limb(pants, 0.16, 0.42, 0.16);
  legL.position.set(-0.11, 0.84, 0);
  legR.position.set(0.11, 0.84, 0);
  const shoeL = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.08, 0.22), shoe);
  const shoeR = shoeL.clone();
  shoeL.position.set(-0.11, 0.04, 0.03);
  shoeR.position.set(0.11, 0.04, 0.03);
  shoeL.castShadow = shoeR.castShadow = true;

  const torso = new THREE.Group();
  torso.position.y = 0.84;
  const chest = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.48, 0.24), cloth);
  chest.position.y = 0.28;
  chest.castShadow = true;
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.28, 0.26), skin);
  head.position.y = 0.68;
  head.castShadow = true;
  const hairMesh = new THREE.Mesh(
    new THREE.BoxGeometry(mara ? 0.28 : 0.3, mara ? 0.14 : 0.18, mara ? 0.28 : 0.3),
    hair,
  );
  hairMesh.position.set(0, mara ? 0.8 : 0.78, mara ? -0.01 : 0.02);
  hairMesh.castShadow = true;
  const nose = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.06), skin);
  nose.position.set(0, 0.66, 0.15);

  const armL = limb(cloth, 0.12, 0.42, 0.12);
  const armR = limb(cloth, 0.12, 0.42, 0.12);
  armL.position.set(-0.28, 0.46, 0);
  armR.position.set(0.28, 0.46, 0);

  const torchMat = lambert(0x2a241c, 0xe39a45, 0.05);
  materials.push(torchMat);
  const torch = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 0.28, 6), torchMat);
  torch.position.set(0, -0.34, 0.1);
  torch.rotation.x = 0.8;
  torch.visible = false;
  armR.add(torch);

  torso.add(chest, head, hairMesh, nose, armL, armR);
  group.add(legL, legR, shoeL, shoeR, torso);

  let phase = 0;
  const update: Actor["update"] = (time, moving, crouch, sprint) => {
    const speed = moving ? (sprint ? 11 : 7.2) : 1.4;
    phase += speed * (1 / 60);
    const swing = Math.sin(phase) * (moving ? (sprint ? 0.7 : 0.5) : 0.04);
    const c = crouch ? 1 : 0;
    legL.rotation.x = swing + c * 0.9;
    legR.rotation.x = -swing + c * 0.9;
    armL.rotation.x = -swing * 0.75;
    armR.rotation.x = swing * 0.75 + 0.15;
    torso.rotation.x = c * 0.45;
    torso.position.y = 0.84 - c * 0.22;
    shoeL.position.z = 0.03 + Math.max(0, swing) * 0.05;
    shoeR.position.z = 0.03 + Math.max(0, -swing) * 0.05;
    void time;
  };

  return { group, materials, update, torch };
}

export function createElizabeth(): Actor {
  const skin = lambert(0xd9ccc6);
  const dress = lambert(0x14080c);
  const hair = lambert(0x07060a);
  const gold = lambert(0x8a6a32, 0xe39a45, 0.25);
  const eye = lambert(0x1a0000, 0xff1a22, 1.4);
  const materials = [skin, dress, hair, gold, eye];
  const group = new THREE.Group();

  const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.72, 1.55, 8), dress);
  skirt.position.y = 0.78;
  skirt.castShadow = true;
  const bodice = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.42, 0.24), dress);
  bodice.position.y = 1.62;
  bodice.castShadow = true;
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.3, 0.24), skin);
  head.position.y = 2.02;
  head.castShadow = true;
  const hairBack = new THREE.Mesh(new THREE.BoxGeometry(0.3, 1.15, 0.12), hair);
  hairBack.position.set(0, 1.55, -0.14);
  const hairTop = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.16, 0.28), hair);
  hairTop.position.y = 2.18;
  const eyeL = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.035, 0.04), eye);
  const eyeR = eyeL.clone();
  eyeL.position.set(-0.06, 2.04, 0.12);
  eyeR.position.set(0.06, 2.04, 0.12);
  const crown = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.06, 0.22), gold);
  crown.position.y = 2.28;

  const armL = limb(dress, 0.1, 0.55, 0.1);
  const armR = limb(dress, 0.1, 0.55, 0.1);
  armL.position.set(-0.24, 1.78, 0);
  armR.position.set(0.24, 1.78, 0);

  const torch = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.01, 0.01), gold);
  torch.visible = false;

  group.add(skirt, bodice, head, hairBack, hairTop, eyeL, eyeR, crown, armL, armR);

  const update: Actor["update"] = (time, _moving, _crouch, _sprint, attack) => {
    group.position.y += Math.sin(time * 2.1) * 0.07;
    skirt.rotation.y = Math.sin(time * 1.4) * 0.08;
    armL.rotation.x = attack ? -1.1 : Math.sin(time * 1.2) * 0.15 - 0.2;
    armR.rotation.x = attack ? -1.1 : -Math.sin(time * 1.2) * 0.15 - 0.2;
    bodice.rotation.x = attack ? -0.45 : 0;
    head.rotation.x = attack ? -0.2 : Math.sin(time * 0.7) * 0.05;
  };

  return { group, materials, update, torch };
}

export function createShade(): Actor {
  const body = lambert(0x0c1214, 0x12383c, 0.35);
  const eye = lambert(0x041010, 0x9fe7d2, 1.1);
  const materials = [body, eye];
  const group = new THREE.Group();
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.7, 0.22), body);
  torso.position.y = 1.15;
  torso.castShadow = true;
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.24, 0.22), body);
  head.position.y = 1.62;
  const eyeL = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.03, 0.04), eye);
  const eyeR = eyeL.clone();
  eyeL.position.set(-0.05, 1.64, 0.11);
  eyeR.position.set(0.05, 1.64, 0.11);
  const armL = limb(body, 0.1, 0.5, 0.1);
  const armR = limb(body, 0.1, 0.5, 0.1);
  armL.position.set(-0.26, 1.35, 0);
  armR.position.set(0.26, 1.35, 0);
  const legL = limb(body, 0.12, 0.5, 0.12);
  const legR = limb(body, 0.12, 0.5, 0.12);
  legL.position.set(-0.1, 0.78, 0);
  legR.position.set(0.1, 0.78, 0);
  group.add(torso, head, eyeL, eyeR, armL, armR, legL, legR);
  const torch = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.01, 0.01), body);
  torch.visible = false;
  let phase = Math.random() * 6;
  const update: Actor["update"] = (_time, moving, _c, _s, attack) => {
    phase += moving ? 0.18 : 0.04;
    const swing = Math.sin(phase) * (moving ? 0.45 : 0.05);
    legL.rotation.x = swing;
    legR.rotation.x = -swing;
    armL.rotation.x = attack ? -1 : -swing * 0.6;
    armR.rotation.x = attack ? -1 : swing * 0.6;
    torso.rotation.x = 0.25 + (attack ? -0.3 : 0);
    torso.position.y = 1.15;
  };
  return { group, materials, update, torch };
}

export function createCrouchedNpc(): THREE.Group {
  const survivor = createSurvivor("leo");
  survivor.update(0, false, true, false, false);
  survivor.torch.visible = false;
  return survivor.group;
}
