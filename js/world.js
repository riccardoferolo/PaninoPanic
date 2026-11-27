import * as THREE from 'three';
import { box, cyl, sph, at, mat, mesh, addOutline, canvasTexture, labelPlane, roundRect, COLORS, buildItem } from './models.js';
import { ROOM, SLOTS, SOURCES, TRAY_RACK, TRASH, REGISTER, SWITCHES, TABLES, TABLE_Y, EMOJI, unlockedFor, PRICES } from './data.js';

function tileTexture(c1, c2, n, grout) {
  const t = canvasTexture(256, 256, (ctx, w) => {
    const s = w / n;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      ctx.fillStyle = (i + j) % 2 ? c1 : c2;
      ctx.fillRect(i * s, j * s, s, s);
      if (grout) { ctx.strokeStyle = grout; ctx.lineWidth = 2; ctx.strokeRect(i * s, j * s, s, s); }
    }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

function texMat(tex, rx, ry, color = '#ffffff') {
  const t = tex.clone();
  t.needsUpdate = true;
  t.repeat.set(rx, ry);
  return new THREE.MeshToonMaterial({ map: t, color, gradientMap: mat('#fff').gradientMap });
}

function doubleLabel(text, w, h, opts) {
  const g = new THREE.Group();
  const a = labelPlane(text, w, h, opts);
  const b = labelPlane(text, w, h, opts);
  b.rotation.y = Math.PI;
  b.position.z = -0.01;
  g.add(a, b);
  return g;
}

export function buildWorld(scene) {
  const W = {};
  const root = new THREE.Group();
  scene.add(root);

  scene.background = new THREE.Color('#8fd3ff');
  scene.fog = new THREE.Fog('#8fd3ff', 30, 70);

  const hemi = new THREE.HemisphereLight('#ffffff', '#b39b84', 1.1);
  root.add(hemi);
  const sun = new THREE.DirectionalLight('#fff4e0', 1.5);
  sun.position.set(5, 14, 6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -13, right: 13, top: 11, bottom: -11, near: 1, far: 40 });
  sun.shadow.bias = -0.0005;
  root.add(sun);
  const fireLight = new THREE.PointLight('#ff7a1a', 0, 8);
  fireLight.position.set(-5, 2, -6.5);
  root.add(fireLight);

  const kitchenFloor = new THREE.Mesh(new THREE.PlaneGeometry(20, 7), texMat(tileTexture('#f4f4f4', '#2b2b38', 2, '#999'), 10, 3.5));
  kitchenFloor.rotation.x = -Math.PI / 2;
  kitchenFloor.position.set(0, 0, -4.5);
  kitchenFloor.receiveShadow = true;
  const diningFloor = new THREE.Mesh(new THREE.PlaneGeometry(20, 9), texMat(tileTexture('#ffe0b3', '#ff9f6e', 2, '#e0855a'), 10, 4.5));
  diningFloor.rotation.x = -Math.PI / 2;
  diningFloor.position.set(0, 0, 3.5);
  diningFloor.receiveShadow = true;
  root.add(kitchenFloor, diningFloor);

  const outside = new THREE.Mesh(new THREE.PlaneGeometry(120, 120), mat('#79c267'));
  outside.rotation.x = -Math.PI / 2;
  outside.position.y = -0.02;
  root.add(outside);
  const sidewalk = box(30, 0.04, 4, '#c9c3b8');
  root.add(at(sidewalk, 0, 0, 10.2));
  const road = box(60, 0.03, 7, '#4a4a55');
  root.add(at(road, 0, 0, 15.5));
  for (let i = -6; i <= 6; i++) root.add(at(box(2, 0.035, 0.2, '#ffffff', { shadow: false }), i * 4.5, 0, 15.5));

  const H = ROOM.height;
  const kitchenWall = mat('#f7f7f2');
  const diningWall = mat('#ffd98a');
  const stripe = mat('#e2312f');
  const wall = (x1, x2, z1, z2, m, y1 = 0, y2 = H) => {
    const w = box(Math.abs(x2 - x1) || 0.2, y2 - y1, Math.abs(z2 - z1) || 0.2, m);
    w.position.set((x1 + x2) / 2, (y1 + y2) / 2, (z1 + z2) / 2);
    root.add(w);
    return w;
  };
  wall(-10.1, 10.1, -8.1, -8.1, kitchenWall);
  wall(-10.1, -10.1, -8, -6.2, kitchenWall); wall(-10.1, -10.1, -4.8, -1, kitchenWall); wall(-10.1, -10.1, -6.2, -4.8, kitchenWall, 2.4, H);
  wall(-10.1, -10.1, -1, 8, diningWall);
  wall(10.1, 10.1, -8, -1, kitchenWall); wall(10.1, 10.1, -1, 8, diningWall);
  wall(-10.1, -4, 8.1, 8.1, diningWall, 0, 1); wall(-10.1, -4, 8.1, 8.1, diningWall, 2.6, H);
  wall(-2, 10.1, 8.1, 8.1, diningWall, 0, 1); wall(-2, 10.1, 8.1, 8.1, diningWall, 2.6, H);
  wall(-4, -2, 8.1, 8.1, diningWall, 2.6, H);
  for (const [x1, x2] of [[-10.1, -8.6], [-6.6, -5.9], [-4.1, -4], [-2, -1.9], [1.1, 1.6], [4.6, 5.1], [8.1, 10.1]]) wall(x1, x2, 8.1, 8.1, diningWall, 1, 2.6);
  const glass = new THREE.MeshBasicMaterial({ color: '#bfe9ff', transparent: true, opacity: 0.25 });
  for (const [x1, x2] of [[-8.6, -6.6], [-5.9, -4.1], [-1.9, 1.1], [1.6, 4.6], [5.1, 8.1]]) {
    const g = new THREE.Mesh(new THREE.PlaneGeometry(x2 - x1, 1.6), glass);
    g.position.set((x1 + x2) / 2, 1.8, 8.1);
    root.add(g);
  }
  root.add(at(box(6.1, 0.25, 0.22, stripe), -7.05, 1.0, 7.99), at(box(12.1, 0.25, 0.22, stripe), 4.05, 1.0, 7.99));
  for (const x of [-10, 10]) root.add(at(box(0.22, 0.25, 9, stripe), x === -10 ? -9.99 : 9.99, 1.0, 3.5));
  const kitchenTiles = canvasTexture(128, 128, (ctx) => { ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, 128, 128); ctx.strokeStyle = '#cfd8dc'; ctx.lineWidth = 4; ctx.strokeRect(0, 0, 64, 64); ctx.strokeRect(64, 64, 64, 64); ctx.strokeRect(64, 0, 64, 64); ctx.strokeRect(0, 64, 64, 64); });
  kitchenTiles.wrapS = kitchenTiles.wrapT = THREE.RepeatWrapping;
  const backTiles = new THREE.Mesh(new THREE.PlaneGeometry(20, 2.6), texMat(kitchenTiles, 20, 2.6));
  backTiles.position.set(0, 1.3, -7.99);
  root.add(backTiles);

  const doorFrame = mat('#7a4b2a');
  root.add(at(box(0.12, 2.6, 0.25, doorFrame), -4.0, 1.3, 8.1), at(box(0.12, 2.6, 0.25, doorFrame), -2.0, 1.3, 8.1), at(box(2.1, 0.12, 0.25, doorFrame), -3, 2.6, 8.1));
  const doorGlass = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 2.5), new THREE.MeshBasicMaterial({ color: '#d8f3ff', transparent: true, opacity: 0.18, side: THREE.DoubleSide }));
  doorGlass.position.set(-3, 1.25, 8.12);
  root.add(doorGlass);
  root.add(at(box(0.1, 2.4, 1.4, '#a37a52'), -10.05, 1.2, -5.5));
  const deliv = labelPlane('CONSEGNE', 1.3, 0.35, { bg: '#ffd23f' });
  deliv.position.set(-9.85, 2.7, -5.5);
  deliv.rotation.y = Math.PI / 2;
  root.add(deliv);

  const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(20.4, 16.4), mat('#fff8ec'));
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.set(0, H, 0);
  root.add(ceiling);
  const lampMat = new THREE.MeshStandardMaterial({ color: '#fffbe6', emissive: '#fff2b3', emissiveIntensity: 1.5 });
  const lamps = [];
  for (const x of [-6, 0, 6]) for (const z of [-5, -2.5, 1.5, 5]) {
    const l = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 0.08, 20), lampMat);
    l.position.set(x, H - 0.05, z);
    root.add(l);
    lamps.push(l);
  }

  const outsideSign = labelPlane('PANINO PANIC', 6, 1.1, { bg: '#e2312f', fg: '#ffd23f', border: '#ffd23f' });
  outsideSign.position.set(-1, 3.2, 8.25);
  root.add(outsideSign);
  const insideLogo = labelPlane('🍔 PANINO PANIC 🍟', 5, 0.8, { bg: '#e2312f', fg: '#ffffff', border: '#ffd23f' });
  insideLogo.position.set(4.5, 2.9, 7.95);
  insideLogo.rotation.y = Math.PI;
  root.add(insideLogo);

  // ---------- kitchen furniture ----------
  const steel = mat(COLORS.steel);
  const darkSteel = mat(COLORS.darkSteel);
  const counterRed = mat('#e2312f');
  const counterTop = mat('#f4f4f4');

  const frontC = box(17, 0.92, 0.8, counterRed); frontC.position.set(-1.5, 0.46, -1.0); root.add(frontC);
  root.add(at(box(17.1, 0.08, 0.9, counterTop), -1.5, 0.96, -1.0));
  for (let x = -9.5; x < 7; x += 1.4) root.add(at(box(0.5, 0.25, 0.02, '#ffd23f', { shadow: false }), x, 0.5, -0.59));

  const backC = box(20, 0.92, 1.2, steel); backC.position.set(0, 0.46, -7.4); root.add(backC);
  root.add(at(box(20, 0.08, 1.25, mat('#d9dee3')), 0, 0.96, -7.4));
  const island = box(11.4, 0.92, 1.2, steel); island.position.set(-0.5, 0.46, -4); root.add(island);
  root.add(at(box(11.5, 0.08, 1.25, mat('#c49a6c')), -0.5, 0.96, -4));

  const fridge = box(1.6, 2.4, 1.1, '#dfe6ec');
  fridge.position.set(-9.1, 1.2, -7.4);
  root.add(fridge);
  root.add(at(box(0.06, 0.8, 0.06, darkSteel), -8.5, 1.4, -6.82), at(box(0.06, 0.8, 0.06, darkSteel), -9.7, 1.4, -6.82));
  const fridgeLbl = labelPlane('🥩 CARNE', 1.1, 0.3, { bg: '#bfe9ff' });
  fridgeLbl.position.set(-9.1, 2.1, -6.84);
  root.add(fridgeLbl);

  const grillMat = new THREE.MeshToonMaterial({ color: '#2b2b30', emissive: '#ff4d00', emissiveIntensity: 0, gradientMap: mat('#fff').gradientMap });
  const grill = new THREE.Mesh(new THREE.BoxGeometry(3.1, 0.06, 0.95), grillMat);
  grill.position.set(-6.2, 0.98, -7.3);
  root.add(grill);
  for (let i = 0; i < 9; i++) root.add(at(box(0.04, 0.02, 0.9, '#111', { shadow: false }), -7.6 + i * 0.35, 1.015, -7.3));
  root.add(at(box(3.2, 0.6, 0.15, darkSteel), -6.2, 1.3, -7.85));
  const hood = box(4.8, 0.5, 1.4, steel);
  hood.position.set(-4.6, 3.0, -7.3);
  root.add(hood);

  const fryer = box(2.1, 0.15, 1.0, darkSteel);
  fryer.position.set(-2.7, 0.93, -7.3);
  root.add(fryer);
  const oilMat = new THREE.MeshToonMaterial({ color: '#d9a000', emissive: '#ff8800', emissiveIntensity: 0, gradientMap: mat('#fff').gradientMap });
  for (const x of [-3.2, -2.2]) { const o = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.02, 0.7), oilMat); o.position.set(x, 1.0, -7.25); root.add(o); }
  const friesFreezer = box(0.8, 0.2, 0.8, '#e8f4ff'); friesFreezer.position.set(-1.0, 0.95, -7.3); root.add(friesFreezer);
  const friesPile = new THREE.Group();
  for (let i = 0; i < 14; i++) { const f = box(0.03, 0.03, 0.18, COLORS.friesRaw, { shadow: false }); f.rotation.y = i; f.position.set(-1.0 + Math.sin(i * 2) * 0.2, 1.08, -7.3 + Math.cos(i * 3) * 0.2); friesPile.add(f); }
  root.add(friesPile);

  const soda = box(1.8, 1.1, 0.5, '#e2312f'); soda.position.set(0.9, 1.55, -7.75); root.add(soda);
  const sodaLogo = labelPlane('COLA', 1.2, 0.35, { bg: '#ffffff', fg: '#e2312f' }); sodaLogo.position.set(0.9, 1.85, -7.49); root.add(sodaLogo);
  for (const x of [0.4, 1.4]) { root.add(at(cyl(0.04, 0.03, 0.12, darkSteel, 8), x, 1.45, -7.35)); root.add(at(box(0.3, 0.3, 0.12, darkSteel), x, 1.5, -7.48)); }
  const cupStack = new THREE.Group();
  for (let i = 0; i < 6; i++) cupStack.add(at(cyl(0.065, 0.05, 0.17, i % 2 ? '#ffffff' : '#f2f2f2', 14), 2.6, 1.08 + i * 0.05, -7.25));
  root.add(cupStack);

  const sink = box(0.9, 0.1, 0.8, darkSteel); sink.position.set(4.4, 0.98, -7.3); root.add(sink);
  root.add(at(box(0.75, 0.02, 0.65, '#7fb8e6', { shadow: false }), 4.4, 1.0, -7.3));
  const faucet = cyl(0.03, 0.03, 0.5, steel, 8); faucet.position.set(4.4, 1.25, -7.75); root.add(faucet);
  const spout = cyl(0.03, 0.03, 0.3, steel, 8); spout.rotation.x = Math.PI / 2; spout.position.set(4.4, 1.5, -7.6); root.add(spout);

  const rack = new THREE.Group();
  rack.add(at(box(0.7, 0.04, 0.5, darkSteel), 0, 0, 0), at(box(0.04, 0.6, 0.5, darkSteel), -0.33, 0.3, 0), at(box(0.04, 0.6, 0.5, darkSteel), 0.33, 0.3, 0));
  rack.position.set(TRAY_RACK.x, 1.0, TRAY_RACK.z);
  root.add(rack);
  const rackTrays = [];
  for (let i = 0; i < 10; i++) { const t = box(0.52, 0.025, 0.38, COLORS.tray); t.position.set(0, 0.04 + i * 0.05, 0); rack.add(t); rackTrays.push(t); }
  const rackLbl = labelPlane('VASSOI', 0.8, 0.22, { bg: '#ffd23f' }); rackLbl.position.set(TRAY_RACK.x, 1.85, -7.6); root.add(rackLbl);

  const bin = new THREE.Group();
  bin.add(at(cyl(0.38, 0.32, 0.9, '#2e9e4f', 18), 0, 0.45, 0));
  bin.add(at(cyl(0.4, 0.4, 0.06, '#257d3f', 18), 0, 0.92, 0));
  bin.position.set(TRASH.x, 0, TRASH.z);
  addOutline(bin, 0.03);
  root.add(bin);
  const binLbl = labelPlane('RIFIUTI', 0.8, 0.22, { bg: '#9be15d' }); binLbl.position.set(9.88, 1.6, TRASH.z); binLbl.rotation.y = -Math.PI / 2; root.add(binLbl);

  const crates = {};
  const crateContent = {
    bun: () => { const g = new THREE.Group(); for (let i = 0; i < 4; i++) { const s = sph(0.1, COLORS.bunTop); s.scale.y = 0.6; g.add(at(s, -0.1 + (i % 2) * 0.2, 0.12, -0.08 + Math.floor(i / 2) * 0.16)); } return g; },
    lettuce: () => { const g = new THREE.Group(); for (let i = 0; i < 3; i++) g.add(at(sph(0.1, COLORS.lettuce), -0.12 + i * 0.12, 0.13, (i % 2) * 0.06)); return g; },
    tomato: () => { const g = new THREE.Group(); for (let i = 0; i < 5; i++) g.add(at(sph(0.07, COLORS.tomato), -0.12 + (i % 3) * 0.12, 0.11, -0.06 + Math.floor(i / 3) * 0.12)); return g; },
    cheese: () => { const g = new THREE.Group(); for (let i = 0; i < 5; i++) g.add(at(box(0.22, 0.012, 0.22, COLORS.cheese), 0, 0.09 + i * 0.014, 0)); return g; },
  };
  for (const s of SOURCES) {
    if (!crateContent[s.give]) continue;
    const g = new THREE.Group();
    g.add(at(box(0.48, 0.14, 0.4, '#b9824e'), 0, 0.07, 0));
    const content = crateContent[s.give]();
    g.add(content);
    g.position.set(s.x, 1.0, s.z);
    root.add(g);
    crates[s.give] = content;
  }
  crates.fries = friesPile;
  crates.cup = cupStack;
  for (const s of SLOTS.filter((x) => x.type === 'board')) root.add(at(box(0.55, 0.04, 0.4, '#d9a066'), s.x, 1.02, s.z));
  const toolBoard = box(0.08, 1.6, 1.6, '#7a4b2a'); toolBoard.position.set(-9.95, 1.2, -2.7); root.add(toolBoard);
  const toolLbl = labelPlane('ATTREZZI', 1.2, 0.3, { bg: '#ffd23f' }); toolLbl.position.set(-9.9, 2.2, -2.7); toolLbl.rotation.y = Math.PI / 2; root.add(toolLbl);

  const reg = new THREE.Group();
  reg.add(at(box(0.6, 0.18, 0.5, '#2f3542'), 0, 0.09, 0));
  const screen = box(0.45, 0.32, 0.04, '#1b1420');
  screen.position.set(0, 0.35, 0);
  screen.rotation.x = -0.3;
  reg.add(screen);
  const regScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.27), new THREE.MeshBasicMaterial({ color: '#3fd16b' }));
  regScreen.position.set(0, 0.35, 0.025);
  regScreen.rotation.x = -0.3;
  reg.add(regScreen);
  reg.position.set(REGISTER.x, 1.0, REGISTER.z);
  root.add(reg);
  const cassa = doubleLabel('CASSA', 1.4, 0.4, { bg: '#3fd16b', fg: '#ffffff' }); cassa.position.set(REGISTER.x, 2.5, -1.0); root.add(cassa);
  const ritiro = doubleLabel('RITIRO', 2.4, 0.45, { bg: '#ffd23f' }); ritiro.position.set(-2.9, 2.5, -1.0); root.add(ritiro);
  for (const x of [-7.4, -6.6]) root.add(at(cyl(0.015, 0.015, 1.1, darkSteel, 6), x, 3.05, -1.0));
  for (const x of [-3.9, -1.9]) root.add(at(cyl(0.015, 0.015, 1.1, darkSteel, 6), x, 3.05, -1.0));

  const menuCanvas = document.createElement('canvas');
  menuCanvas.width = 1024; menuCanvas.height = 300;
  const menuTex = new THREE.CanvasTexture(menuCanvas);
  menuTex.colorSpace = THREE.SRGBColorSpace;
  const menuMat = new THREE.MeshBasicMaterial({ map: menuTex });
  const menuBoard = new THREE.Mesh(new THREE.PlaneGeometry(5, 1.46), menuMat);
  menuBoard.position.set(2.5, 2.55, -0.95);
  root.add(menuBoard);
  root.add(at(box(5.15, 1.6, 0.06, '#1b1420'), 2.5, 2.55, -1.0));
  const menuBack = new THREE.Mesh(new THREE.PlaneGeometry(5, 1.46), menuMat);
  menuBack.position.set(2.5, 2.55, -1.05);
  menuBack.rotation.y = Math.PI;
  root.add(menuBack);

  // ---------- switches ----------
  const switchObjs = {};
  for (const sw of SWITCHES) {
    const g = new THREE.Group();
    g.position.set(sw.x, sw.y, sw.z);
    if (sw.id === 'lights') {
      g.add(box(0.22, 0.32, 0.05, '#ffffff'));
      const k = box(0.07, 0.12, 0.05, '#e2312f'); k.position.z = -0.04; g.add(k);
      g.rotation.y = Math.PI;
      switchObjs.lights = k;
    } else if (sw.id === 'power') {
      g.add(box(0.5, 0.6, 0.12, '#ffd23f'));
      const lever = box(0.08, 0.25, 0.08, '#1b1420'); lever.position.set(0, 0, 0.1); g.add(lever);
      const led = sph(0.05, '#e2312f', { mat: { unique: true } }); led.position.set(0.17, 0.22, 0.07); g.add(led);
      switchObjs.power = { lever, led };
      const l = labelPlane('⚡ QUADRO', 0.6, 0.18, { bg: '#ffffff' }); l.position.set(0, 0.42, 0.07); g.add(l);
    } else if (sw.id === 'sign') {
      const signC = document.createElement('canvas');
      signC.width = 512; signC.height = 220;
      const st = new THREE.CanvasTexture(signC);
      st.colorSpace = THREE.SRGBColorSpace;
      const plane = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.39), new THREE.MeshBasicMaterial({ map: st, side: THREE.DoubleSide }));
      plane.rotation.y = Math.PI;
      g.add(plane);
      g.add(at(cyl(0.005, 0.005, 0.5, '#333', 4), -0.3, 0.38, 0), at(cyl(0.005, 0.005, 0.5, '#333', 4), 0.3, 0.38, 0));
      switchObjs.sign = { canvas: signC, tex: st, plane };
    }
    root.add(g);
  }

  // ---------- tables ----------
  const tableObjs = {};
  for (const t of TABLES) {
    const g = new THREE.Group();
    g.position.set(t.x, 0, t.z);
    const top = box(1.1, 0.06, 0.75, '#ffffff');
    top.position.y = TABLE_Y - 0.03;
    g.add(top);
    g.add(at(cyl(0.06, 0.06, TABLE_Y - 0.06, '#2f3542', 8), 0, (TABLE_Y - 0.06) / 2, 0));
    g.add(at(cyl(0.3, 0.3, 0.04, '#2f3542', 14), 0, 0.02, 0));
    const crumbs = new THREE.Group();
    for (let i = 0; i < 9; i++) crumbs.add(at(sph(0.025, i % 3 ? '#8c5a2b' : '#d94b3d', { shadow: false }), -0.4 + Math.random() * 0.8, TABLE_Y + 0.01, -0.25 + Math.random() * 0.5));
    const stain = new THREE.Mesh(new THREE.CircleGeometry(0.16, 12), new THREE.MeshBasicMaterial({ color: '#c98b4a', transparent: true, opacity: 0.7 }));
    stain.rotation.x = -Math.PI / 2;
    stain.position.set(0.1, TABLE_Y + 0.004, 0.05);
    crumbs.add(stain);
    crumbs.visible = false;
    g.add(crumbs);
    const chairs = [];
    for (const side of [-1, 1]) {
      const c = new THREE.Group();
      c.add(at(box(0.42, 0.05, 0.42, '#e2312f'), 0, 0.45, 0));
      c.add(at(box(0.05, 0.5, 0.42, '#e2312f'), side * 0.2, 0.72, 0));
      for (const [lx, lz] of [[-0.17, -0.17], [0.17, -0.17], [-0.17, 0.17], [0.17, 0.17]]) c.add(at(cyl(0.02, 0.02, 0.45, '#2f3542', 6), lx, 0.225, lz));
      g.add(c);
      chairs.push({ obj: c, side });
    }
    addOutline(g, 0.03);
    root.add(g);
    tableObjs[t.id] = { g, chairs, crumbs, top };
  }

  const plants = [[-9.4, 7.4], [9.4, 7.4], [9.4, 0.0], [-9.4, 0.3]];
  for (const [x, z] of plants) {
    const p = new THREE.Group();
    p.add(at(cyl(0.25, 0.2, 0.45, '#c4683b', 12), 0, 0.22, 0));
    p.add(at(sph(0.35, '#3fa34d'), 0, 0.75, 0), at(sph(0.25, '#56c25e'), 0.15, 1.0, 0.05), at(sph(0.22, '#3fa34d'), -0.15, 0.95, -0.1));
    p.position.set(x, 0, z);
    addOutline(p, 0.03);
    root.add(p);
  }
  for (let i = 0; i < 6; i++) {
    const tree = new THREE.Group();
    tree.add(at(cyl(0.2, 0.25, 2, '#7a4b2a', 8), 0, 1, 0));
    tree.add(at(sph(1.3, '#4caf50'), 0, 2.8, 0));
    tree.position.set(-24 + i * 9.5, 0, 11.5 + (i % 2) * 9);
    root.add(tree);
  }

  const jukebox = new THREE.Group();
  jukebox.add(at(box(0.9, 1.5, 0.6, '#b46bff'), 0, 0.75, 0));
  jukebox.add(at(cyl(0.45, 0.45, 0.6, '#ff6fb5', 20), 0, 1.5, 0));
  jukebox.children[1].rotation.x = Math.PI / 2;
  jukebox.add(at(box(0.6, 0.5, 0.05, '#2ee6d6'), 0, 0.9, 0.31));
  jukebox.position.set(9.5, 0, 2.6);
  jukebox.rotation.y = -Math.PI / 2;
  jukebox.visible = false;
  addOutline(jukebox, 0.03);
  root.add(jukebox);

  // ---------- API ----------
  let lastLights = null, lastPower = null, lastSign = null, lastDay = null;
  W.setLights = (on, phase) => {
    const key = on + phase;
    if (key === lastLights) return;
    lastLights = key;
    const night = phase === 'prep' || phase === 'closing' || phase === 'summary';
    hemi.intensity = on ? 1.1 : 0.4;
    hemi.color.set(on ? '#ffffff' : '#6f7cff');
    sun.intensity = on ? 1.5 : 0.3;
    lampMat.emissiveIntensity = on ? 1.6 : 0;
    lampMat.color.set(on ? '#fffbe6' : '#555555');
    const sky = night ? '#20284a' : '#8fd3ff';
    scene.background.set(on ? sky : '#141a33');
    scene.fog.color.set(on ? sky : '#141a33');
    outside.material = mat(night || !on ? '#2c5530' : '#79c267');
    if (switchObjs.lights) switchObjs.lights.position.y = on ? 0.05 : -0.05;
  };
  W.setPower = (on) => {
    if (on === lastPower) return;
    lastPower = on;
    grillMat.emissiveIntensity = on ? 0.35 : 0;
    oilMat.emissiveIntensity = on ? 0.25 : 0;
    switchObjs.power.lever.rotation.z = on ? -0.7 : 0.7;
    switchObjs.power.led.material.color.set(on ? '#3fd16b' : '#e2312f');
  };
  W.setSign = (open) => {
    if (open === lastSign) return;
    lastSign = open;
    const { canvas, tex } = switchObjs.sign;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, 512, 220);
    ctx.fillStyle = open ? '#3fd16b' : '#e2312f';
    roundRect(ctx, 6, 6, 500, 208, 30); ctx.fill();
    ctx.lineWidth = 10; ctx.strokeStyle = '#ffffff'; ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 110px "Baloo 2","Arial Black",sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(open ? 'APERTO' : 'CHIUSO', 256, 118);
    tex.needsUpdate = true;
  };
  W.setMenu = (day) => {
    if (day === lastDay) return;
    lastDay = day;
    const ctx = menuCanvas.getContext('2d');
    const unl = unlockedFor(day);
    ctx.fillStyle = '#1b1420'; ctx.fillRect(0, 0, 1024, 300);
    ctx.fillStyle = '#ffd23f';
    ctx.font = '900 54px "Baloo 2","Arial Black",sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('MENU', 512, 60);
    const entries = [['burger', 'Hamburger', PRICES.base]];
    for (const [k, n, p] of [['cheese', '+ Formaggio', PRICES.extra], ['lettuce', '+ Insalata', PRICES.extra], ['tomato', '+ Pomodoro', PRICES.extra], ['fries', 'Patatine', PRICES.fries], ['drink', 'Bibita', PRICES.drink]]) if (unl.has(k)) entries.push([k, n, p]);
    ctx.textAlign = 'left';
    ctx.font = '700 38px "Baloo 2",sans-serif';
    entries.forEach(([k, n, p], i) => {
      const col = i % 3, row = Math.floor(i / 3);
      const x = 40 + col * 330, y = 130 + row * 75;
      ctx.fillStyle = '#ffffff';
      ctx.fillText(`${EMOJI[k] || ''} ${n}`, x, y);
      ctx.fillStyle = '#3fd16b';
      ctx.fillText(`${p}€`, x + 250, y);
    });
    menuTex.needsUpdate = true;
  };
  W.setTables = (tables) => {
    for (const t of TABLES) {
      const st = tables[t.id];
      const o = tableObjs[t.id];
      if (!st) continue;
      o.crumbs.visible = st.dirty;
      for (const ch of o.chairs) {
        if (st.chairsUp) {
          ch.obj.position.set(ch.side * 0.25, TABLE_Y + 0.92, 0);
          ch.obj.rotation.set(Math.PI, 0, 0);
        } else {
          ch.obj.position.set(ch.side * 0.85, 0, 0);
          ch.obj.rotation.set(0, 0, 0);
        }
      }
    }
  };
  W.setTables(Object.fromEntries(TABLES.map((t) => [t.id, { chairsUp: false, dirty: false }])));
  W.setTrays = (n) => rackTrays.forEach((t, i) => { t.visible = i < n; });
  W.setStock = (stock, day) => {
    const unl = unlockedFor(day);
    for (const [k, obj] of Object.entries(crates)) obj.visible = (stock[k] || 0) > 0 && (k === 'cup' ? unl.has('drink') : unl.has(k));
  };
  W.setUpgrades = (up) => { jukebox.visible = !!up.jukebox; };
  W.fireLight = fireLight;
  W.update = (dt, t, fires) => {
    const anyFire = fires.grill || fires.fryer;
    fireLight.intensity = anyFire ? 6 + Math.sin(t * 25) * 2 + Math.random() * 2 : 0;
    if (anyFire) fireLight.position.x = fires.grill ? -6.2 : -2.7;
    if (jukebox.visible) jukebox.children[1].scale.setScalar(1 + Math.sin(t * 8) * 0.03);
  };
  W.root = root;
  return W;
}
