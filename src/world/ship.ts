/** 第八しらなみ丸。+z が船首、+x が右舷。
 *  機関室 y=-4.2 / 3階 寝台 y=0 / 4階 ロビー・食堂・個室・甲板 y=3.2 / 船橋 y=6.4 */
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Kit, type Area, type Group, type V3 } from './kit.ts';
import { rnd } from './textures.ts';

export type Surf = 'carpet' | 'lino' | 'steel';
export interface Zone { x0: number; x1: number; z0: number; z1: number; y: (z: number) => number; surf: Surf; area: Area }
/** front: 乗客が探すときに立つ所。peek: 覗くときの目の位置と向き。hinge は隙間が開く側（true = 布の付け根側）。
 *  slit: 覗く隙間（0〜1）。base・width: 閉じた布の付け根と幅 */
export interface Hide { id: string; kind: 'curtain' | 'closet'; label: string; cam: Vector3; yaw: number; exit: Vector3; door: Group; open: number; want: number; mine?: boolean; front: Vector3; peek: { cam: Vector3; yaw: number; hinge: boolean } | null; slit: number; base: Vector3; width: number }
export interface Node { p: Vector3; to: number[]; name: string }
export interface Ship { zones: Zone[]; hides: Hide[]; nodes: Node[]; node: (n: string) => Vector3; spot: Record<string, Vector3>; spin: Group[]; rock: Group[]; sway: { g: Group; k: number }[] }

export const Y4 = 3.2, Y5 = 6.4, YE = -4.2;
export const BAY = (k: number): number => -10 + 3 * k;

export function buildShip(kit: Kit): Ship {
  const zones: Zone[] = [], hides: Hide[] = [], spot: Record<string, Vector3> = {};
  const spin: Group[] = [], rock: Group[] = [], sway: Ship['sway'] = [];
  const zone = (area: Area, surf: Surf, x0: number, x1: number, z0: number, z1: number, y: number | ((z: number) => number)): void => { zones.push({ x0, x1, z0, z1, y: typeof y === 'number' ? () => y : y, surf, area }); };
  const S = { solid: true };
  const mark = (n: string, x: number, y: number, z: number): void => { spot[n] = new Vector3(...kit.tp(x, y, z)); };
  const mover = (name: string, area: Area, x: number, y: number, z: number, ry: number, fn: () => void): Group => {
    // 動く物は原点で形を作り、あとから置き場所へ移す
    const p = kit.tp(x, y, z), yaw = kit.yaw() + ry;
    const g = kit.use(name, area, true);
    const inv = kit as unknown as { f: unknown }; const keep = inv.f;
    inv.f = { x: 0, y: 0, z: 0, c: 1, s: 0, ry: 0 }; fn(); inv.f = keep;
    g.node.position.set(...p); g.node.rotation.y = yaw;
    kit.use(area);
    return g;
  };
  const hide = (id: string, kind: Hide['kind'], label: string, cam: V3, yaw: number, exit: V3, door: Group, front: V3, peek: { cam: V3; hinge: boolean; width: number } | null, mine = false): void => {
    hides.push({ id, kind, label, cam: new Vector3(...kit.tp(...cam)), yaw: yaw + kit.yaw(), exit: new Vector3(...kit.tp(...exit)), door, open: 1, want: 1, mine, front: new Vector3(...kit.tp(...front)), peek: peek && { cam: new Vector3(...kit.tp(...peek.cam)), yaw: kit.yaw(), hinge: peek.hinge }, slit: 0, base: door.node.position.clone(), width: peek?.width ?? 1 });
  };
  /** 羽板の戸の物入れ。背が原点の壁に付き、+z を向く。coat = 中に掛かった服 */
  const locker = (id: string, area: Area, label: string, x: number, y: number, z: number, ry: number, mat = 'wood', tint: V3 = [1, 1, 1]): void => kit.at(x, y, z, ry, () => {
    const o = { tint, occ: false };
    kit.box(mat, 0, 1.05, 0.015, 1.1, 2.1, 0.02, o); kit.box(mat, -0.55, 1.05, 0.38, 0.04, 2.1, 0.76, { tint }); kit.box(mat, 0.55, 1.05, 0.38, 0.04, 2.1, 0.76, { tint }); kit.box(mat, 0, 2.1, 0.38, 1.14, 0.05, 0.78, { tint }); kit.rod('steel', [-0.53, 1.9, 0.35], [0.53, 1.9, 0.35], 0.015);
    for (const q of [-0.42, -0.36]) kit.box('cloth', q, 1.35, 0.3, 0.04, 0.95, 0.42, { tint: mat === 'wood' ? [0.16, 0.17, 0.2] : [0.85, 0.26, 0.04], occ: false });
    const a = kit.tp(-0.57, 0, 0), b = kit.tp(0.57, 0, 0.78); kit.block(Math.min(a[0], b[0]), Math.max(a[0], b[0]), y, y + 2.1, Math.min(a[2], b[2]), Math.max(a[2], b[2]));
    const d = mover(`door-${id}`, area, -0.54, 0.02, 0.77, 0, () => { for (const q of [0.03, 1.05]) kit.box(mat, q, 1.02, 0, 0.07, 2.04, 0.04, { tint }); for (const q of [0.05, 2.0]) kit.box(mat, 0.54, q, 0, 1.05, 0.1, 0.04, { tint }); kit.box(mat, 0.54, 1.02, 0, 0.05, 2.0, 0.035, { tint }); for (let j = 0; j < 30; j++) kit.box(mat, 0.54, 0.13 + j * 0.062, 0, 1.0, 0.03, 0.022, { rx: 0.45, cell: 0.3, tint }); });
    hide(id, 'closet', label, [0.12, 1.5, 0.3], 0, [0, 0, 1.35], d, [0.1, 0, 1.5], null);
  });
  /** カーテン付きの簡易寝台。長さ 2.1（+x）、口は +z */
  const cot = (id: string, area: Area, label: string, x: number, y: number, z: number, ry: number): void => kit.at(x, y, z, ry, () => {
    kit.box('steel', 1.05, 0.35, 0.45, 2.1, 0.08, 0.9, S); kit.box('sheet', 1.05, 0.43, 0.45, 2, 0.1, 0.8); for (const q of [-0.02, 2.12]) kit.box('steel', q, 0.9, 0.45, 0.04, 1.8, 0.9); kit.box('steel', 1.05, 1.8, 0.45, 2.2, 0.04, 0.95);
    const a = kit.tp(-0.05, 0, 0), b = kit.tp(2.15, 0, 0.92); kit.block(Math.min(a[0], b[0]), Math.max(a[0], b[0]), y, y + 1.8, Math.min(a[2], b[2]), Math.max(a[2], b[2]));
    const d = mover(`door-${id}`, area, 2.08, 0.4, 0.95, Math.PI, () => kit.cloth('curtain', 0, 2.06, 0, 1.36, 0, 9, [0.5, 0.6, 0.6]));
    hide(id, 'curtain', label, [1.6, 1.05, 0.4], -Math.PI / 2 + 0.3, [1.05, 0, 1.5], d, [1.75, 0, 1.55], { cam: [1.87, 1.05, 0.74], hinge: true, width: 2.06 });
  });
  const LAMP: V3 = [0.93, 1, 0.95], WARM: V3 = [1, 0.74, 0.42], SOD: V3 = [1, 0.62, 0.26];
  /** 天井の蛍光灯 */
  const tube = (x: number, y: number, z: number, lx: number, lz: number, i: number, r: number, c = LAMP): void => {
    kit.box('clean', x, y - 0.03, z, lx + 0.12, 0.06, lz + 0.12, { occ: false }); kit.box('lamp', x, y - 0.075, z, lx, 0.05, lz, { occ: false });
    kit.lamp(x, y - 0.22, z, c, i, r);
  };

  // ───────── 3階 二等寝台
  kit.use('cabin'); kit.grids.cabin = { ceil: 2.25, g: [0, 0.5, 60, 3], h: [0.1, 0.5, 0.9] };
  zone('cabin', 'carpet', -1, 1, -12, 8, 0);
  kit.span('carpet', -4.3, 4.3, -0.15, 0, -12.1, 8); kit.span('ceil', -4.3, 4.3, 2.3, 2.42, -12.1, 9.2);
  for (const s of [-1, 1]) {
    kit.span('wall', s > 0 ? 4.2 : -4.3, s > 0 ? 4.3 : -4.2, 0, 2.3, -10, 8);
    kit.rod('wood', [s * 0.98, 0.95, -10], [s * 0.98, 0.95, -11.9], 0.025);
    kit.span('wall', s > 0 ? 1 : -1.1, s > 0 ? 1.1 : -1, 0, 2.3, -12.1, -10, S);
  }
  for (let k = 0; k <= 6; k++) for (const s of [-1, 1]) kit.span('wall', s > 0 ? 1.05 : -4.2, s > 0 ? 4.2 : -1.05, 0, 2.3, BAY(k) - 0.03, BAY(k) + 0.03, S);
  for (let k = 0; k < 6; k++) tube(0, 2.3, BAY(k) + 1.5, 0.2, 1, 2.5, 6.5);
  for (const x of [-0.8, 0.8]) kit.rod('steel', [x, 2.2, -12], [x, 2.2, 8], 0.03);
  kit.rod('white', [-0.65, 2.22, -12], [-0.65, 2.22, 8], 0.05);

  /** 二段寝台 1 組。長さ 2.1（+x）、奥行 0.9（通路は +z 側） */
  const bunk = (no: number, id?: string, mine = false): void => {
    for (const y of [0.32, 1.36]) {
      kit.box('wood', 1.05, y, 0.45, 2.1, 0.1, 0.9, { solid: y < 1, cell: 0.3 }); kit.box('sheet', 1.05, y + 0.09, 0.44, 2.04, 0.09, 0.82, { cell: 0.3, occ: false });
      kit.box('blanket', 0.62, y + 0.15, 0.45, 1.1, 0.06, 0.78, { cell: 0.25, occ: false }); kit.box('sheet', 1.84, y + 0.18, 0.44, 0.34, 0.11, 0.56, { cell: 0.2, occ: false });
      kit.box('wood', 1.05, y + 0.02, 0.9, 2.1, 0.16, 0.03, { occ: false });
    }
    kit.box('wood', 1.05, 0.14, 0.47, 2.1, 0.28, 0.82, { occ: false });
    for (const x of [-0.03, 2.13]) kit.box('wood', x, 1.1, 0.45, 0.05, 2.2, 0.9, { cell: 0.3 });
    kit.block(...(() => { const a = kit.tp(-0.05, 0, 0), b = kit.tp(2.15, 0, 0.92); return [Math.min(a[0], b[0]), Math.max(a[0], b[0]), 0, 2.2, Math.min(a[2], b[2]), Math.max(a[2], b[2])] as const; })());
    for (const x of [0.42, 0.62]) kit.rod('steel', [x, 0.4, 0.95], [x, 1.7, 0.95], 0.014);
    for (const y of [0.6, 0.9, 1.2]) kit.rod('steel', [0.42, y, 0.95], [0.62, y, 0.95], 0.012);
    for (const [y, n] of [[1.2, no], [2.12, no + 1]] as const) { kit.rod('steel', [0, y + 0.05, 0.93], [2.1, y + 0.05, 0.93], 0.01); kit.panel(`n${n}`, 2.13, y - 0.02, 0.915, 0.09, 0.06, 0); }
    const area = 'cabin';
    // 上段と、普段の下段のカーテン
    const shut = rnd() > 0.45;
    if (id) {
      const d = mover(`door-${id}`, area, 2.08, 0.42, 0.93, Math.PI, () => kit.cloth('curtain', 0, 2.06, 0, 0.83, 0, 9));
      hide(id, 'curtain', mine ? '自分の寝台' : '空いた寝台', [1.7, 0.98, 0.42], -Math.PI / 2 + 0.25, [1.05, 0, 1.45], d, [1.75, 0, 1.5], { cam: [1.87, 1, 0.74], hinge: true, width: 2.06 }, mine);
    } else {
      kit.use('open-cabin', area); if (shut) kit.cloth('curtain', 0, 2.1, 0.42, 1.25, 0.93, 9); else kit.cloth('curtain', 1.75, 2.1, 0.42, 1.25, 0.93, 5);
      kit.use('shut-cabin', area); kit.cloth('curtain', 0, 2.1, 0.42, 1.25, 0.93, 9);
    }
    kit.use('open-cabin', area); if (rnd() > 0.4 || mine) kit.cloth('curtain', 0, 2.1, 1.46, 2.18, 0.93, 9); else kit.cloth('curtain', 0, 0.35, 1.46, 2.18, 0.93, 5);
    kit.use('shut-cabin', area); kit.cloth('curtain', 0, 2.1, 1.46, 2.18, 0.93, 9);
    kit.use(area);
    if (mine) {
      // 秘密基地の中身
      kit.box('wood', 0.95, 0.86, 0.09, 1.2, 0.025, 0.15, { occ: false }); kit.box('wood', 0.95, 0.9, 0.165, 1.2, 0.05, 0.012, { occ: false });
      kit.panel('map', 0.0, 0.98, 0.45, 0.6, 0.3, Math.PI / 2);
      kit.box('white', 2.05, 1.18, 0.45, 0.08, 0.05, 0.3, { occ: false }); kit.box('warm', 2.03, 1.15, 0.45, 0.05, 0.02, 0.24, { occ: false });
      mark('berthLamp', 1.75, 1.14, 0.45); mark('berth', 1.05, 0.8, 0.9); mark('shelf', 0.95, 0.88, 0.09);
      kit.box('vinyl', 0.28, 0.56, 0.2, 0.36, 0.28, 0.26, { tint: [0.12, 0.2, 0.3], occ: false });
    }
  };
  let no = 1;
  for (let k = 0; k < 6; k++) for (const s of [1, -1]) {
    const z = BAY(k), ox = s > 0 ? 1.15 : -3.25;
    zone('cabin', 'carpet', s > 0 ? 0.9 : -4.1, s > 0 ? 4.1 : -0.9, z + 0.95, z + 2.05, 0);
    kit.at(ox, 0, z + 0.05, 0, () => bunk(no, s > 0 && k === 3 ? 'mine' : undefined, s > 0 && k === 3)); no += 2;
    kit.at(ox + 2.1, 0, z + 2.95, Math.PI, () => bunk(no, s < 0 || k !== 3 ? `berth${no}` : undefined)); no += 2;
    // 突き当たりの丸窓と小物
    const wx = s * 4.19;
    kit.cyl('steel', wx, 1.45, z + 1.5, 0.24, 0.24, 0.05, 'x'); kit.cyl('dark', wx - s * 0.02, 1.45, z + 1.5, 0.18, 0.18, 0.05, 'x');
    kit.box('wood', s * 3.95, 0.7, z + 1.5, 0.4, 0.04, 0.8, { occ: false }); kit.block(Math.min(s * 3.75, s * 4.2), Math.max(s * 3.75, s * 4.2), 0, 1, z + 1.1, z + 1.9);
    if (rnd() > 0.3) { kit.box('vinyl', s * 3.7, 0.2, z + 0.7, 0.5, 0.4, 0.3, { tint: [0.5 * rnd(), 0.3 * rnd() + 0.1, 0.4 * rnd() + 0.1] }); }
    if (rnd() > 0.35) for (const d of [0, 0.13]) kit.box('vinyl', s * (1.5 + rnd()), 0.035, z + 1.06 + d, 0.26, 0.06, 0.1, { tint: [0.35, 0.12, 0.1], occ: false });
  }
  kit.panel('s-silent', -1.04, 1.6, 7.4, 0.01, 0.01, 0);

  // 船尾側の扉と、機関室への階段
  kit.span('wall', -1.1, -0.5, 0, 2.3, -12.2, -12.1, S); kit.span('wall', 0.5, 1.1, 0, 2.3, -12.2, -12.1, S); kit.span('wall', -0.5, 0.5, 2, 2.3, -12.2, -12.1);
  const crew = mover('crewDoor', 'cabin', 0.5, 0, -12.15, 0, () => { kit.box('white', -0.5, 1, 0, 0.98, 2, 0.05); kit.panel('s-crew', -0.5, 1.45, 0.03, 0.5, 0.2, 0); kit.box('steel', -0.88, 1, 0.05, 0.12, 0.03, 0.05); });
  mark('crewDoor', 0, 1.1, -12.1);
  const SY = (z: number): number => Math.max(YE, Math.min(0, ((z + 12.4) / 6.6) * 4.2));
  zone('engine', 'steel', -0.95, 0.95, -19.1, -12, SY);
  kit.use('engine');
  kit.span('plate', -1.1, 1.1, -0.16, 0, -12.42, -12.1, { occ: false }); kit.span('steel', -1.1, 1.1, 2.3, 2.7, -19, -18.9);
  for (let i = 0; i < 21; i++) { const z = -12.4 - (i + 0.5) * (6.6 / 21); kit.span('plate', -1, 1, SY(z) - 0.16, SY(z) + 0.1, z - 0.17, z + 0.17, { occ: false }); }
  for (const s of [-1, 1]) { kit.span('white', s > 0 ? 1 : -1.1, s > 0 ? 1.1 : -1, YE, 2.4, -19, -12.2, S); kit.rod('steel', [s * 0.9, 0.95, -12.4], [s * 0.9, YE + 0.95, -19], 0.025, [1, 0.8, 0.2]); }
  kit.span('white', -1.1, 1.1, 2.3, 2.4, -19, -12.1);
  kit.box('warm', 0.9, 1.4, -14, 0.08, 0.2, 0.12, { occ: false }); kit.lamp(0.7, 1.4, -14, WARM, 2.2, 7);
  kit.box('red', -0.9, -1.2, -17.6, 0.08, 0.14, 0.14, { occ: false }); kit.lamp(-0.7, -1.2, -17.6, [1, 0.2, 0.1], 1.6, 5);

  // ───────── 機関室
  zone('engine', 'steel', -6.6, 6.6, -36.6, -19, YE);
  kit.span('plate', -7, 7, YE - 0.2, YE, -37, -19); for (const [x0, x1, z0, z1] of [[-7, 7, -24.8, -19], [-7, 7, -37, -25.8], [-7, -5.4, -25.8, -24.8], [-4.3, 7, -25.8, -24.8]]) kit.span('steel', x0, x1, 2.6, 2.8, z0, z1);
  kit.span('steel', -7.1, -7, YE, 2.6, -37, -19, S); kit.span('steel', 7, 7.1, YE, 2.6, -37, -19, S); kit.span('steel', -7, 7, YE, 2.6, -37.1, -37, S);
  kit.span('steel', -7, -1.1, YE, 2.6, -19, -18.9, S); kit.span('steel', 1.1, 7, YE, 2.6, -19, -18.9, S);
  for (let z = -36; z < -19; z += 2.4) for (const s of [-1, 1]) kit.box('steel', s * 6.9, -0.8, z, 0.2, 6.8, 0.14, { occ: false });
  for (const s of [-1, 1]) {
    const x = s * 2.7;
    kit.box('machine', x, YE + 0.25, -27.5, 2.5, 0.5, 11, S); kit.box('machine', x, YE + 1.2, -27.5, 1.9, 1.5, 10.4, S); kit.box('machine', x, YE + 2.2, -27.5, 1.3, 0.6, 10, S);
    kit.block(x - 0.95, x + 0.95, YE, YE + 3, -33, -22);
    for (let i = 0; i < 8; i++) {
      const z = -32 + i * 1.28;
      kit.cyl('steel', x, YE + 2.62, z, 0.36, 0.32, 0.3); kit.cyl('steel', x + s * 0.98, YE + 1.2, z, 0.3, 0.3, 0.08, 'x');
      kit.rod('steel', [x - s * 0.5, YE + 2.5, z], [x - s * 1.0, YE + 1.8, z], 0.05, [1, 0.75, 0.5]);
      const g = mover(`rock${s}${i}`, 'engine', x, YE + 2.86, z, 0, () => { kit.box('steel', 0, 0, 0, 0.8, 0.07, 0.12); kit.cyl('steel', 0.3, -0.06, 0, 0.06, 0.06, 0.2); kit.cyl('steel', -0.3, -0.06, 0, 0.06, 0.06, 0.2); });
      rock.push(g);
    }
    kit.cyl('steel', x + s * 0.2, 0.5, -27.5, 0.38, 0.38, 10.5, 'z', { tint: [0.9, 0.88, 0.8] }); kit.cyl('steel', x + s * 0.2, 1.7, -32, 0.38, 0.38, 2.4);
    spin.push(mover(`fly${s}`, 'engine', x, YE + 1.1, -33.3, 0, () => { kit.cyl('steel', 0, 0, 0, 0.8, 0.8, 0.22, 'z', { seg: 20 }); for (let a = 0; a < 6; a++) kit.box('red', Math.cos(a) * 0.6, Math.sin(a) * 0.6, 0.12, 0.1, 0.1, 0.03); }));
    kit.box('steel', x, YE + 0.7, -21.4, 1.1, 1.4, 0.4, S); for (let i = 0; i < 4; i++) kit.panel('gauge', x - 0.36 + i * 0.24, YE + 1.62, -21.18, 0.21, 0.21, 0); kit.box('steel', x, YE + 1.6, -21.3, 1.1, 0.5, 0.2);
    for (const [px, py, c] of [[6.4, 1.6, [0.4, 0.8, 0.5]], [6.1, 1.9, [0.9, 0.8, 0.3]], [5.6, 2.2, [0.7, 0.25, 0.2]], [6.5, 0.8, [0.5, 0.6, 0.9]]] as [number, number, V3][]) kit.cyl('steel', s * px, py, -28, 0.1, 0.1, 17.6, 'z', { tint: c, seg: 8, caps: false });
    for (const z of [-22, -27.5, -33]) { kit.box('warm', s * 4.6, 1.9, z, 0.3, 0.16, 0.3, { occ: false }); kit.lamp(s * 4.6, 1.6, z, WARM, 15, 11); }
  }
  for (const z of [-24.5, -30.5]) { kit.box('warm', 0, 1.9, z, 0.3, 0.16, 0.3, { occ: false }); kit.lamp(0, 1.6, z, WARM, 13, 11); }
  // 2号補機
  kit.box('machine', 0, YE + 0.7, -35.8, 2.6, 1.4, 1.2, S); kit.cyl('steel', 1.9, YE + 0.75, -35.8, 0.6, 0.6, 1.2, 'x', { tint: [0.6, 0.8, 0.9] }); kit.box('steel', -1.9, YE + 0.8, -35.6, 0.9, 1.6, 0.6, S);
  kit.panel('s-aux', -1.9, YE + 1.4, -35.29, 0.7, 0.28, 0); kit.panel('gauge', -2.1, YE + 1.0, -35.29, 0.25, 0.25, 0); kit.box('red', -1.75, YE + 1.02, -35.28, 0.08, 0.08, 0.05, { occ: false }); kit.box('green', -1.6, YE + 1.02, -35.28, 0.08, 0.08, 0.05, { occ: false });
  kit.box('warm', -1.9, YE + 2.1, -35.5, 0.6, 0.06, 0.1, { occ: false }); kit.lamp(-1.7, YE + 2.1, -34.9, WARM, 2.6, 5);
  mark('aux', -1.9, YE + 1.1, -35.2); mark('auxSound', 0, YE + 1, -35.6);
  // 作業台と、当直の仮眠寝台
  kit.box('wood', 6.4, YE + 0.85, -26, 0.9, 0.08, 2.6, S); kit.block(5.95, 6.9, YE, YE + 0.9, -27.3, -24.7); for (let i = 0; i < 9; i++) kit.rod('steel', [6.94, YE + 1.3, -27 + i * 0.26], [6.94, YE + 1.55 + (i % 3) * 0.08, -27 + i * 0.26], 0.018);
  kit.box('vinyl', 6.4, YE + 0.99, -25.2, 0.4, 0.2, 0.3, { tint: [0.7, 0.1, 0.08] }); mark('watch', 6.3, YE + 0.93, -26.4);
  cot('cot', 'engine', '当直の仮眠寝台', -6.85, YE, -21.2, Math.PI / 2);

  // ───────── 3階 階段の間・洗面所
  kit.use('cabin');
  zone('cabin', 'lino', -4.1, 4.1, 8, 14.2, 0);
  kit.span('lino', -4.3, 4.3, -0.15, 0, 8, 14.3); kit.span('ceil', -1.7, 4.3, 2.3, 2.42, 9.2, 14.3); kit.span('ceil', -4.3, -3.6, 2.3, 2.42, 9.2, 14.3);
  kit.span('wall', -4.3, -4.2, 0, 2.3, 8, 14.3, S); kit.span('wall', 4.2, 4.3, 0, 2.3, 8, 14.3, S); kit.span('wall', -4.3, 4.3, 0, 2.3, 14.2, 14.3, S);
  tube(0.2, 2.3, 9.4, 1.2, 0.2, 2.4, 7); tube(0.2, 2.3, 12.6, 1.2, 0.2, 2, 6); tube(2.8, 2.3, 12.2, 1.2, 0.2, 2.4, 5);
  const S4 = (z: number): number => Math.max(0, Math.min(Y4, ((z - 9.2) / 5) * Y4));
  zones.unshift({ x0: -3.55, x1: -1.85, z0: 9, z1: 14.35, y: S4, surf: 'lino', area: 'cabin' });
  for (let i = 0; i < 18; i++) { const z = 9.2 + (i + 0.5) * (5 / 18); kit.span('lino', -3.6, -1.8, S4(z) - 0.1, S4(z) + 0.09, z - 0.145, z + 0.145); kit.span('warm', -3.55, -1.85, S4(z) + 0.05, S4(z) + 0.062, z - 0.15, z - 0.146, { occ: false }); }
  for (const x of [-3.65, -1.75]) { kit.span('wall', x - 0.05, x + 0.05, 0, Y4 - 0.13, 9.2, 14.2, S); kit.rod('wood', [x + (x < -3 ? 0.1 : -0.1), 0.9, 9.2], [x + (x < -3 ? 0.1 : -0.1), Y4 + 0.9, 14.2], 0.03); }
  // 三階の天井と四階の床の間をふさぐ（開いていると船の裏側が見える）
  kit.span('wall', -3.7, -1.7, 2.3, Y4 - 0.13, 9.1, 9.2); kit.span('wall', -3.7, -1.7, 2.3, Y4 - 0.13, 14.2, 14.3);
  kit.box('steel', -2.7, 2.1, 9.115, 1.54, 0.46, 0.03, { occ: false }); kit.panel('s-lobby', -2.7, 2.1, 9.09, 1.5, 0.42, Math.PI); kit.panel('map', 0.2, 1.4, 14.18, 1.9, 0.95, Math.PI); mark('board', 0.2, 1.4, 14.1);
  kit.span('wall', 1.2, 1.3, 0, 2.3, 10, 11.2, S); kit.span('wall', 1.2, 1.3, 0, 2.3, 12.2, 14.2, S); kit.span('wall', 1.2, 4.2, 0, 2.3, 9.95, 10.05, S); kit.span('wall', 1.2, 1.3, 2, 2.3, 11.2, 12.2);
  kit.box('clean', 3.9, 0.8, 12.2, 0.6, 0.12, 3.6); kit.block(3.6, 4.2, 0, 1, 10.4, 14);
  for (let i = 0; i < 4; i++) { const z = 10.9 + i * 0.9; kit.cyl('dark', 3.88, 0.865, z, 0.17, 0.2, 0.02); kit.rod('steel', [4.15, 1.05, z], [3.95, 1.05, z], 0.018); kit.panel('gauge', 4.18, -5, z, 0.1, 0.1, 0); kit.box('clean', 4.18, 1.55, z, 0.02, 0.7, 0.6, { tint: [0.4, 0.48, 0.5] }); }
  mark('tap', 3.9, 1, 11.8); locker('mop', 'cabin', '掃除用具入れ', 2.2, 0, 14.2, Math.PI, 'white');

  // ───────── 4階 ロビー
  kit.use('lobby'); kit.grids.lobby = { ceil: 5.9, g: [0.7, 0.5, 4.2, 3.4], h: [0.75, 0.12, 1] };
  const H = Y4 + 2.7;
  zone('lobby', 'lino', -6.9, 6.9, -3, 15.9, Y4);
  kit.span('lino', -1.8, 7, Y4 - 0.15, Y4, -3, 16); kit.span('lino', -7, -3.6, Y4 - 0.15, Y4, -3, 16); kit.span('lino', -3.6, -1.8, Y4 - 0.15, Y4, -3, 9.2); kit.span('lino', -3.6, -1.8, Y4 - 0.15, Y4, 14.2, 16);
  kit.span('ceil', -7, 7, H, H + 0.1, -18, 16);
  for (let z = -16.5; z < 16; z += 3.4) for (const x of [-3.5, 0.7, 4.9]) {
    if (z < -3 && x < 0) continue;
    kit.use(z < -3 ? 'dining' : 'lobby'); tube(x, H, z, 1.5, 0.24, 7.5, 9);
  }
  kit.use('lobby');
  /** 舷側の壁。窓の並びと、扉の開口（dz0..dz1） */
  const side = (s: number, z0: number, z1: number, door?: [number, number]): void => {
    const w = (y0: number, y1: number, a: number, b: number, sol = false): void => { if (b - a > 0.02) kit.span('white', s > 0 ? 7 : -7.1, s > 0 ? 7.1 : -7, y0, y1, a, b, sol ? S : {}); };
    const run = (a: number, b: number): void => {
      if (b - a < 0.05) return;
      kit.block(s > 0 ? 7 : -7.1, s > 0 ? 7.1 : -7, Y4, H, a, b);
      w(Y4, Y4 + 0.95, a, b); w(Y4 + 1.95, H, a, b);
      const n = Math.max(1, Math.round((b - a) / 2)), st = (b - a) / n;
      for (let i = 0; i <= n; i++) w(Y4 + 0.95, Y4 + 1.95, Math.max(a, a + i * st - 0.16), Math.min(b, a + i * st + 0.16));
      kit.span('glass', s * 7.05 - 0.01, s * 7.05 + 0.01, Y4 + 0.95, Y4 + 1.95, a, b, { occ: false, cell: 9 });
    };
    if (door) { run(z0, door[0]); run(door[1], z1); w(Y4 + 2.05, H, door[0], door[1]); kit.span('steel', s * 7.05 - 0.1, s * 7.05 + 0.1, Y4, Y4 + 0.03, door[0], door[1], { occ: false }); } else run(z0, z1);
  };
  side(1, -3, 16, [-1.4, -0.3]); side(-1, -3, 16, [-2.7, -1.6]);
  // 前の壁と、甲板へ出る扉
  kit.span('white', -7, 4, Y4, H, 16, 16.1, S); kit.span('white', 5.2, 7, Y4, H, 16, 16.1, S); kit.span('white', 4, 5.2, Y4 + 2, H, 16, 16.1);
  kit.panel('s-deck', 3.1, Y4 + 1.6, 15.98, 1.3, 0.4, Math.PI);
  mover('deckDoor', 'lobby', 5.2, Y4, 16.05, 0.0, () => { kit.box('steel', -0.6, 1, 0, 1.16, 1.98, 0.08, { tint: [0.9, 0.95, 0.95] }); kit.cyl('dark', -0.6, 1.5, 0, 0.17, 0.17, 0.12, 'z'); for (const y of [0.3, 1, 1.7]) kit.rod('steel', [-1.1, y, -0.09], [-0.9, y + 0.12, -0.09], 0.025, [1, 0.5, 0.3]); });
  mark('deckDoor', 4.6, Y4 + 1.1, 16);
  // 階段の囲い
  for (const x of [-3.68, -1.72]) { kit.span('wood', x - 0.03, x + 0.03, Y4 - 0.1, Y4 + 0.95, 9.2, 14.2, S); kit.rod('steel', [x, Y4 + 1, 9.2], [x, Y4 + 1, 14.2], 0.03); }
  kit.span('wood', -3.7, -1.7, Y4 - 0.1, Y4 + 0.95, 9.13, 9.19, S); kit.panel('s-cabin', -2.7, Y4 + 0.55, 9.12, 1.3, 0.4, Math.PI);
  for (const [x, z] of [[-1.3, 1.5], [2.8, 1.5], [2.8, 11.5], [-1.2, -1]]) { kit.box('wall', x, Y4 + 1.35, z, 0.36, 2.7, 0.36, S); }
  // 案内所
  kit.box('wood', -4.6, Y4 + 0.52, 4.2, 0.6, 1.04, 4.6, S); kit.box('white', -4.55, Y4 + 1.06, 4.2, 0.8, 0.05, 4.7); kit.span('wall', -7, -4.3, Y4, H, 6.6, 6.7, S); kit.box('wood', -4.6, Y4 + 2.4, 4.2, 0.4, 0.5, 4.6);
  kit.panel('s-info', -4.38, Y4 + 2.4, 4.2, 1.9, 0.45, Math.PI / 2); kit.panel('clock', -6.97, Y4 + 1.95, 4.2, 0.55, 0.55, Math.PI / 2);
  for (let i = 0; i < 6; i++) kit.box('sheet', -6.9, Y4 + 1.0 + (i % 2) * 0.35, 2.4 + i * 0.6, 0.06, 0.28, 0.4, { tint: [0.9, 0.9 - i * 0.06, 0.7] });
  kit.cyl('steel', -4.5, Y4 + 1.12, 5.4, 0.07, 0.04, 0.06, 'y', { tint: [1, 0.85, 0.4] }); kit.box('sheet', -4.5, Y4 + 1.1, 3.8, 0.24, 0.03, 0.34, { tint: [0.4, 0.5, 0.7] }); mark('log', -4.5, Y4 + 1.12, 3.8);
  // 自動販売機
  const vends = ['v-tea', 'v-cola', 'v-beer', 'v-tea'];
  vends.forEach((t, i) => { const z = 3 + i * 1.12; kit.box('clean', 6.6, Y4 + 0.95, z, 0.72, 1.9, 1.04, { solid: true, tint: i === 1 ? [0.9, 0.2, 0.2] : [0.8, 0.85, 0.85] }); kit.panel(t, 6.235, Y4 + 0.96, z, 0.98, 1.82, -Math.PI / 2); kit.lamp(5.7, Y4 + 1.2, z, [0.9, 1, 1], 0.9, 4); });
  mark('vend', 6.2, Y4 + 1.1, 3); mark('vendSound', 6.5, Y4 + 1, 4.6);
  // 売店のシャッター
  kit.span('wall', 5.3, 7, Y4, H, 8.6, 8.7, S); kit.span('wall', 5.3, 7, Y4, H, 13, 13.1, S); kit.block(5.2, 5.4, Y4, H, 8.6, 13.1);
  for (let i = 0; i < 20; i++) kit.box('steel', 5.3 + (i % 2) * 0.02, Y4 + 0.05 + i * 0.11, 10.85, 0.05, 0.1, 4.2, { occ: i % 4 === 0, cell: 0.8 }); kit.box('wall', 5.3, H - 0.25, 10.85, 0.16, 0.5, 4.3); kit.panel('s-shop', 5.21, Y4 + 1.5, 10.85, 1.5, 0.38, -Math.PI / 2);
  locker('shop', 'lobby', '売店の物入れ', 6.2, Y4, 13.1, 0);
  // 長椅子
  const sofa = (x: number, z: number, ry: number, c: V3): void => kit.at(x, Y4, z, ry, () => { kit.box('vinyl', 0, 0.24, 0, 2.1, 0.3, 0.72, { tint: c, solid: true, cell: 0.3 }); kit.box('vinyl', 0, 0.6, -0.31, 2.1, 0.55, 0.16, { tint: c, solid: true, cell: 0.3 }); for (const s of [-1, 1]) kit.box('wood', s * 1.08, 0.35, 0, 0.08, 0.6, 0.74); });
  const RED: V3 = [0.42, 0.07, 0.06], GRN: V3 = [0.06, 0.24, 0.18];
  kit.span('redcarpet', -0.6, 3.9, Y4, Y4 + 0.012, 2.4, 9.6, { occ: false });
  sofa(0.1, 6, Math.PI / 2, RED); sofa(1.7, 3.4, 0, RED); sofa(1.7, 8.6, Math.PI, GRN); sofa(3.3, 6, -Math.PI / 2, GRN); kit.box('wood', 1.7, Y4 + 0.4, 6, 0.7, 0.05, 1.3); kit.box('wood', 1.7, Y4 + 0.2, 6, 0.4, 0.4, 0.9, S); mark('glove', 1.75, Y4 + 0.46, 8.45); spot.sofa = new Vector3(1.7, Y4, 7.9);
  kit.cyl('steel', 1.4, Y4 + 0.45, 5.8, 0.09, 0.09, 0.03);
  // テレビ
  kit.box('dark', 2.8, Y4 + 1.75, 1.2, 1.0, 0.7, 0.3); kit.panel('tv', 2.8, Y4 + 1.75, 1.36, 0.88, 0.58, 0); kit.panel('tv', 2.8, Y4 + 1.75, 1.04, 0.88, 0.58, Math.PI); mark('tv', 2.8, Y4 + 1.7, 1.2);
  // 証明写真機（カーテンの隠れ場所）
  kit.at(-6.9, Y4, 1.1, Math.PI / 2, () => {
    kit.box('white', 1.0, 1, 0.03, 2, 2, 0.05); kit.box('white', 1.65, 1, 0.45, 0.7, 2, 0.9, S); kit.box('white', 0, 1, 0.45, 0.05, 2, 0.9); kit.box('white', 1, 2.02, 0.45, 2.05, 0.06, 0.95); kit.cyl('steel', 0.6, 0.45, 0.42, 0.18, 0.18, 0.06); kit.cyl('steel', 0.6, 0.22, 0.42, 0.03, 0.03, 0.44); kit.panel('s-booth', 1.65, 1.6, 0.92, 0.66, 0.3, 0); kit.box('lamp', 1.29, 1.3, 0.45, 0.02, 0.4, 0.5, { occ: false }); kit.lamp(1.1, 1.3, 0.45, LAMP, 0.7, 2.5);
    kit.block(-6.95, -6, Y4, Y4 + 2, -0.95, 1.15);
    const d = mover('door-booth', 'lobby', 1.28, 0.75, 0.9, Math.PI, () => kit.cloth('curtain', 0, 1.26, 0, 1.2, 0, 6, [0.4, 0.5, 1]));
    hide('booth', 'curtain', '証明写真機', [0.55, 1.2, 0.35], 0.25, [0.7, 0, 1.45], d, [0.2, 0, 1.55], { cam: [0.3, 1.2, 0.66], hinge: false, width: 1.26 });
  });
  // ゲームコーナー
  ['g-ship', 'g-road', 'g-puz'].forEach((t, i) => kit.at(-6.55, Y4, 10 + i * 1.2, Math.PI / 2, () => { kit.box('vinyl', 0, 0.45, 0, 0.7, 0.9, 0.7, { tint: [0.12, 0.1, 0.22], solid: true }); kit.box('vinyl', 0, 1.4, -0.1, 0.7, 1, 0.5, { tint: [0.12, 0.1, 0.22] }); kit.panel(t, 0, 1.35, 0.17, 0.56, 0.44, 0); kit.box('steel', 0, 0.94, 0.25, 0.66, 0.08, 0.3); kit.cyl('red', -0.16, 1.02, 0.28, 0.03, 0.03, 0.05); kit.rod('steel', [0.12, 0.97, 0.28], [0.13, 1.08, 0.28], 0.012); kit.lamp(0, 1.3, 0.5, [0.7, 0.6, 1], 0.6, 3); }));
  kit.panel('s-game', -6.98, Y4 + 2.2, 11.2, 2, 0.5, Math.PI / 2); mark('ticket', -6.1, Y4 + 0.06, 12.9); mark('arcade', -6.3, Y4 + 1.3, 11.2);
  for (const [x, z] of [[-6.5, 15.4], [6.4, 15.3], [6.4, 0.6]]) { kit.cyl('white', x, Y4 + 0.2, z, 0.18, 0.24, 0.4); for (let i = 0; i < 9; i++) { const a = i * 0.7; kit.rod('cloth', [x, Y4 + 0.4, z], [x + Math.cos(a) * 0.4, Y4 + 1.1 + (i % 3) * 0.2, z + Math.sin(a) * 0.4], 0.03, [0.1, 0.3, 0.1], 4); } }
  // ロビー船尾側の仕切り: 食堂（x 0.6..）と個室の廊下（x -1.2..0.5）
  kit.span('wall', -7, -1.2, Y4, H, -3.1, -3, S); kit.span('wall', -1.2, 0.5, Y4 + 2.1, H, -3.1, -3); kit.span('wall', 0.5, 2, Y4, H, -3.1, -3, S); kit.span('wall', 2, 5, Y4 + 2.2, H, -3.1, -3); kit.span('wall', 5, 7, Y4, H, -3.1, -3, S); kit.panel('s-dining', 3.5, Y4 + 2.42, -2.98, 1.9, 0.44, 0);

  // ───────── 食堂
  kit.use('dining'); kit.grids.dining = { ceil: 5.9, g: [0.7, 0.5, 4.2, 3.4], h: [0.75, 0.12, 1] };
  zone('dining', 'lino', 0.6, 6.9, -17.9, -3, Y4); kit.span('lino', 0.5, 7, Y4 - 0.15, Y4, -18, -3);
  side(1, -18, -3); kit.span('wall', -7, -0.85, Y4, H, -18.1, -18, S); kit.span('wall', 0.15, 7, Y4, H, -18.1, -18, S); kit.span('wall', -0.85, 0.15, Y4 + 2.05, H, -18.1, -18);
  kit.span('wall', 0.5, 0.6, Y4, H, -15, -3.1, S); kit.span('wall', 0.5, 0.6, Y4, H, -18, -16.6, S); kit.span('wall', 0.5, 0.6, Y4 + 2.1, H, -16.6, -15);
  for (let i = 0; i < 3; i++) for (const x of [2.4, 5.4]) {
    const z = -5.6 - i * 2.9; kit.box('clean', x, Y4 + 0.7, z, 1.3, 0.05, 0.8); kit.box('steel', x, Y4 + 0.35, z, 0.1, 0.7, 0.1); kit.block(x - 0.65, x + 0.65, Y4, Y4 + 0.8, z - 0.4, z + 0.4);
    for (const s of [-1, 1]) for (const d of [-0.32, 0.32]) { const off = rnd() * 0.16; kit.box('vinyl', x + d, Y4 + 0.43, z + s * (0.62 + off), 0.4, 0.05, 0.4, { tint: [0.8, 0.35, 0.08] }); kit.box('vinyl', x + d, Y4 + 0.7, z + s * (0.82 + off), 0.4, 0.4, 0.04, { tint: [0.8, 0.35, 0.08] }); kit.box('steel', x + d, Y4 + 0.21, z + s * (0.62 + off), 0.05, 0.42, 0.05); }
    kit.cyl('white', x + 0.3, Y4 + 0.78, z, 0.05, 0.07, 0.1); if (i === 1 && x < 3) { kit.cyl('white', x - 0.2, Y4 + 0.77, z + 0.15, 0.06, 0.09, 0.09, 'y', { tint: [1, 0.6, 0.5] }); }
  }
  ['v-noodle', 'v-noodle', 'v-tea'].forEach((t, i) => { const z = -13.6 + i * 1.1; kit.box('clean', 6.6, Y4 + 0.95, z, 0.7, 1.9, 1.02, { solid: true, tint: [0.9, 0.6, 0.3] }); kit.panel(t, 6.24, Y4 + 0.96, z, 0.96, 1.82, -Math.PI / 2); kit.lamp(5.7, Y4 + 1.2, z, [1, 0.95, 0.85], 0.8, 4); });
  mark('diningSound', 6.4, Y4 + 1, -12.5);
  kit.box('wood', 4, Y4 + 0.5, -16.3, 4, 1, 0.6, S); kit.box('white', 4, Y4 + 1.02, -16.3, 4.1, 0.05, 0.7); kit.box('steel', 3.4, Y4 + 1.2, -16.3, 0.5, 0.32, 0.38); kit.box('steel', 5, Y4 + 1.9, -17.8, 3, 0.05, 0.4); for (let i = 0; i < 8; i++) kit.cyl('white', 3.8 + i * 0.3, Y4 + 2, -17.8, 0.09, 0.11, 0.14);
  kit.box('steel', 5.2, Y4 + 1.1, -16.3, 0.3, 0.12, 0.2, { tint: [1, 0.8, 0.3] }); mark('fuse', 5.2, Y4 + 1.15, -16.3); locker('pantry', 'dining', '食堂の物入れ', 1.35, Y4, -18, 0);

  // ───────── 個室（一等）
  kit.use('first', 'dining');
  zone('dining', 'carpet', -1.15, 0.7, -17.9, -2.9, Y4); kit.span('redcarpet', -7, 0.5, Y4 - 0.15, Y4, -18, -3);
  for (const z of [-5, -9.5, -14, -17]) { kit.box('warm', -0.35, H - 0.05, z, 0.3, 0.05, 0.3, { occ: false }); kit.lamp(-0.35, H - 0.2, z, WARM, 3.6, 6.5); }
  side(-1, -18, -3);
  for (let i = 0; i < 3; i++) {
    const z0 = -18 + i * 5, z1 = z0 + 5; // 入口は船首寄り
    if (i) kit.span('wall', -7, -1.2, Y4, H, z0 - 0.05, z0 + 0.05, S);
    kit.span('wood', -1.3, -1.2, Y4, H, z0, z1 - 1.5, S); kit.span('wood', -1.3, -1.2, Y4, H, z1 - 0.5, Math.min(z1, -3.1), S); kit.span('wood', -1.3, -1.2, Y4 + 2, H, z1 - 1.5, z1 - 0.5);
    zone('dining', 'carpet', -6.9, -1, z0 + 0.1, z1 - 0.1, Y4);
    kit.box('wood', -1.45, Y4 + 1, z1 - 1.52, 0.06, 2, 0.05); kit.box('wood', -1.75, Y4 + 1, z1 - 1.56, 0.9, 1.98, 0.05, S); // 内に開いた扉
    // ベッド・机・灯り
    kit.box('wood', -6, Y4 + 0.2, z0 + 0.65, 1.95, 0.4, 1.1, S); kit.box('sheet', -6, Y4 + 0.48, z0 + 0.65, 1.95, 0.18, 1.05); kit.box('blanket', -5.6, Y4 + 0.59, z0 + 0.65, 1.2, 0.06, 1.12, { tint: [0.6, 1.1, 1.6] }); kit.box('sheet', -6.75, Y4 + 0.64, z0 + 0.65, 0.35, 0.14, 0.7);
    kit.box('wood', -6.65, Y4 + 0.7, z1 - 1.6, 0.6, 0.05, 1.3); kit.box('wood', -6.65, Y4 + 0.35, z1 - 1.0, 0.55, 0.7, 0.05); kit.box('wood', -6.65, Y4 + 0.35, z1 - 2.2, 0.55, 0.7, 0.05); kit.block(-6.95, -6.3, Y4, Y4 + 0.8, z1 - 2.25, z1 - 0.95);
    kit.box('vinyl', -5.9, Y4 + 0.45, z1 - 1.6, 0.45, 0.06, 0.45, { tint: [0.3, 0.12, 0.08], solid: true }); kit.box('vinyl', -5.68, Y4 + 0.75, z1 - 1.6, 0.05, 0.55, 0.45, { tint: [0.3, 0.12, 0.08] });
    kit.cyl('steel', -6.7, Y4 + 0.85, z1 - 1.15, 0.06, 0.03, 0.25); kit.cyl('warm', -6.7, Y4 + 1.05, z1 - 1.15, 0.13, 0.08, 0.16); kit.lamp(-6.45, Y4 + 1.15, z1 - 1.2, WARM, 1.9, 6);
    if (i !== 1) { kit.box('warm', -4, H - 0.05, z0 + 2.5, 0.35, 0.05, 0.35, { occ: false }); kit.lamp(-4, H - 0.2, z0 + 2.5, WARM, 4.6, 7); }
    // クローゼット（羽板の扉）。廊下側の壁に寄せ、中から部屋が見える
    locker(`closet${i}`, 'dining', 'クローゼット', -1.32, Y4, z0 + 2.9, -Math.PI / 2);
    if (i === 0) mark('photo', -6.6, Y4 + 0.74, z1 - 1.75);
  }

  // ───────── 甲板
  kit.use('deck');
  for (const s of [-1, 1]) {
    zone('deck', 'steel', s > 0 ? 6.9 : -9.2, s > 0 ? 9.2 : -6.9, -17.8, 16.2, Y4);
    kit.span('deck', s > 0 ? 7 : -9.5, s > 0 ? 9.5 : -7, Y4 - 0.15, Y4, -18, 16);
    for (let z = -18; z < 16; z += 2) { kit.rod('white', [s * 9.4, Y4, z], [s * 9.4, Y4 + 1.1, z], 0.03); }
    for (const y of [0.4, 0.75, 1.1]) kit.rod('white', [s * 9.4, Y4 + y, -18], [s * 9.4, Y4 + y, 16], y > 1 ? 0.035 : 0.018);
    locker(s > 0 ? 'vestR' : 'vestL', 'deck', '救命胴衣ロッカー', s * 7.12, Y4, -10, (s * Math.PI) / 2, 'white');
    for (const z of [-15, -8, 0.6, 9]) { kit.box('warm', s * 7.16, Y4 + 2.2, z, 0.1, 0.16, 0.24, { occ: false }); kit.lamp(s * 7.4, Y4 + 2.2, z, WARM, 2.6, 7); }
    // 救命艇
    for (const z of [-11.5, -4.5]) { kit.ball('vinyl', s * 9.1, Y5 + 0.5, z, 0.95, 0.75, 2.6, [0.95, 0.32, 0.06], 14); for (const d of [-1.8, 1.8]) { kit.rod('white', [s * 7.3, Y4 + 2.7, z + d], [s * 7.6, Y5 + 1.6, z + d], 0.08); kit.rod('white', [s * 7.6, Y5 + 1.6, z + d], [s * 9.1, Y5 + 1.9, z + d], 0.07); kit.rod('steel', [s * 9.1, Y5 + 1.9, z + d], [s * 9.1, Y5 + 1.0, z + d], 0.02); } }
    // 吊った救命浮環
    for (const z of [-6.5, 4.5]) kit.cyl('vinyl', s * 7.16, Y4 + 1.4, z, 0.33, 0.33, 0.08, 'x', { tint: [1, 0.35, 0.1] });
  }
  // 後部甲板
  zone('deck', 'steel', -9.1, 9.1, -29.7, -17.7, Y4); const HX = -4.85, HZ = -25.3;
  for (const [x0, x1, z0, z1] of [[-9.5, 9.5, HZ + 0.5, -18], [-9.5, 9.5, -30, HZ - 0.5], [-9.5, HX - 0.55, HZ - 0.5, HZ + 0.5], [HX + 0.55, 9.5, HZ - 0.5, HZ + 0.5]]) kit.span('deck', x0, x1, Y4 - 0.15, Y4, z0, z1, { cell: 0.45 });
  kit.span('white', -7.1, -0.85, Y4, Y5, -18.16, -18.1); kit.span('white', 0.15, 7.1, Y4, Y5, -18.16, -18.1); kit.span('white', -0.85, 0.15, Y4 + 2.05, Y5, -18.16, -18.1);
  for (const s of [-1, 1]) { for (let z = -30; z < -18; z += 2) kit.rod('white', [s * 9.4, Y4, z], [s * 9.4, Y4 + 1.1, z], 0.03); for (const y of [0.4, 0.75, 1.1]) kit.rod('white', [s * 9.4, Y4 + y, -30], [s * 9.4, Y4 + y, -18], y > 1 ? 0.035 : 0.018); }
  kit.span('white', -9.5, 9.5, Y4, Y4 + 1.25, -30.1, -29.95, S); kit.span('wood', -9.5, 9.5, Y4 + 1.25, Y4 + 1.31, -30.15, -29.9, { occ: false }); kit.span('plate', -9.5, 9.5, 2.85, 3, -40, -30, { cell: 1 }); kit.span('white', -9.5, 9.5, -7, 2.9, -40.1, -40, { cell: 2 });
  for (const x of [-4, 4]) { kit.box('warm', x, Y4 + 2.35, -18.24, 0.24, 0.16, 0.1, { occ: false }); kit.lamp(x, Y4 + 2.3, -18.5, WARM, 4, 9); }
  kit.cyl('white', 0, Y4 + 2.2, -29.2, 0.12, 0.08, 4.4); kit.block(-0.2, 0.2, Y4, Y4 + 3, -29.4, -29); kit.box('sodium', 0, Y4 + 4.3, -29, 0.5, 0.2, 0.3, { occ: false }); kit.lamp(0, Y4 + 4.1, -28.5, SOD, 26, 15);
  // 係船機、膨張式の救命いかだ、通風筒。よけて回れる島になる
  kit.box('steel', 1.8, Y4 + 0.12, -25, 3, 0.24, 1.6, S); kit.box('machine', 0.7, Y4 + 0.7, -25, 0.6, 0.95, 1.2); kit.cyl('rope', 2, Y4 + 0.85, -25, 0.52, 0.52, 1.3, 'x', { seg: 20 }); for (const x of [1.3, 2.7]) kit.cyl('steel', x, Y4 + 0.85, -25, 0.72, 0.72, 0.07, 'x', { seg: 22 }); kit.block(0.3, 3.3, Y4, Y4 + 1.5, -25.8, -24.2);
  for (const x of [6.6, 8]) { kit.cyl('white', x, Y4 + 0.65, -28.8, 0.42, 0.42, 1.2, 'x'); kit.block(x - 0.6, x + 0.6, Y4, Y4 + 1.1, -29.25, -28.35); }
  kit.cyl('white', -7.4, Y4 + 0.9, -21.8, 0.36, 0.36, 1.8); kit.ball('white', -7.4, Y4 + 1.95, -21.75, 0.45, 0.45, 0.45); kit.block(-7.8, -7, Y4, Y4 + 2, -22.2, -21.4);
  locker('vestA', 'deck', '救命胴衣ロッカー', 3, Y4, -18.17, Math.PI, 'white'); locker('vestF', 'deck', '救命胴衣ロッカー', 1.3, Y4, 16.1, 0, 'white');
  // 機関室からの非常はしご。ふたは普段閉まっている
  for (const q of [-0.22, 0.22]) kit.rod('steel', [HX - 0.42, YE, HZ + q], [HX - 0.42, Y4 + 0.1, HZ + q], 0.022, [1, 0.8, 0.2]);
  for (let y = YE + 0.3; y < Y4; y += 0.3) kit.rod('steel', [HX - 0.42, y, HZ - 0.22], [HX - 0.42, y, HZ + 0.22], 0.016, [1, 0.8, 0.2]);
  kit.use('engine'); for (const q of [-0.22, 0.22]) kit.rod('steel', [HX - 0.42, YE, HZ + q], [HX - 0.42, 2.9, HZ + q], 0.023, [1, 0.8, 0.2]); for (let y = YE + 0.3; y < 2.9; y += 0.3) kit.rod('steel', [HX - 0.42, y, HZ - 0.22], [HX - 0.42, y, HZ + 0.22], 0.017, [1, 0.8, 0.2]);
  for (const [g, y0, y1] of [['engine', 2.6, Y4], ['coaming', Y4, Y4 + 0.3]] as const) { kit.use(g, g === 'engine' ? 'engine' : 'deck'); for (const q of [-1, 1]) { kit.span('steel', HX + (q > 0 ? 0.55 : -0.6), HX + (q > 0 ? 0.6 : -0.55), y0, y1, HZ - 0.55, HZ + 0.55); kit.span('steel', HX - 0.6, HX + 0.6, y0, y1, HZ + (q > 0 ? 0.5 : -0.55), HZ + (q > 0 ? 0.55 : -0.5)); } } kit.use('engine');
  kit.block(HX - 0.5, HX - 0.36, YE, YE + 3, HZ - 0.25, HZ + 0.25); kit.block(HX - 0.6, HX + 0.6, Y4, Y4 + 0.8, HZ - 0.55, HZ + 0.55);
  kit.box('green', HX - 0.42, YE + 2.3, HZ, 0.04, 0.24, 0.5, { occ: false }); kit.lamp(HX, YE + 2.4, HZ, [0.3, 1, 0.5], 1.8, 5);
  mover('hatch', 'deck', HX - 0.6, Y4 + 0.33, HZ, 0, () => { kit.box('steel', 0.6, 0, 0, 1.24, 0.06, 1.14, { tint: [1, 0.75, 0.2] }); kit.cyl('steel', 0.95, 0.06, 0, 0.14, 0.14, 0.03, 'y', { tint: [1, 0.3, 0.2] }); });
  mark('ladderLow', HX - 0.42, YE + 1.4, HZ); mark('ladderUp', HX, Y4 + 0.4, HZ); mark('climbLow', HX + 0.15, YE, HZ); mark('climbUp', HX + 1.15, Y4, HZ);
  kit.use('deck');

  zone('deck', 'steel', -9.1, 9.1, 15.8, 29.5, Y4); zone('deck', 'steel', -7.2, 7.2, 29.4, 33, Y4); zone('deck', 'steel', -4.4, 4.4, 32.9, 35.6, Y4);
  kit.span('deck', -9.5, 9.5, Y4 - 0.15, Y4, 16, 30, { cell: 0.45 }); kit.span('deck', -7.6, 7.6, Y4 - 0.15, Y4, 30, 33.4, { cell: 0.45 }); kit.span('deck', -4.8, 4.8, Y4 - 0.15, Y4, 33.4, 36.4, { cell: 0.45 });
  for (const s of [-1, 1]) {
    const pts: [number, number][] = [[9.5, 16], [9.5, 27], [7.9, 31.5], [5, 35], [0, 38]];
    for (let i = 0; i < 4; i++) { const [a, b] = [pts[i], pts[i + 1]]; const l = Math.hypot(b[0] - a[0], b[1] - a[1]); kit.at((s * (a[0] + b[0])) / 2, Y4 + 0.55, (a[1] + b[1]) / 2, Math.atan2(s * (b[0] - a[0]), b[1] - a[1]), () => { kit.box('white', 0, 0, 0, 0.08, 1.3, l + 0.05, { occ: false }); kit.box('wood', 0, 0.68, 0, 0.16, 0.06, l + 0.08); for (let z = -l / 2; z < l / 2; z += 1.2) kit.box('white', -s * 0.18, -0.05, z, 0.34, 1.0, 0.05); }); }
    // 係船機
    kit.at(s * 4.6, Y4, 24.5, 0, () => {
      kit.box('steel', 0, 0.12, 0, 2.6, 0.24, 1.6, S); kit.box('machine', -0.95, 0.65, 0, 0.6, 0.9, 1.2); kit.block(...(() => { const a = kit.tp(0, 0, 0); return [a[0] - 1.35, a[0] + 1.35, Y4, Y4 + 1.4, 23.6, 25.4] as const; })());
      for (const x of [-0.5, 0.75]) kit.cyl('steel', x, 0.85, 0, 0.72, 0.72, 0.07, 'x', { seg: 22 }); kit.cyl('rope', 0.12, 0.85, 0, 0.52, 0.52, 1.18, 'x', { seg: 20 }); kit.cyl('steel', 1.1, 0.85, 0, 0.3, 0.2, 0.5, 'x'); for (let i = 0; i < 5; i++) kit.cyl('rope', 0.4 + rnd() * 0.3, 0.27, -1.5 - i * 0.02, 0.55 - i * 0.06, 0.55 - i * 0.06, 0.07);
      kit.rod('rope', [0.1, 1.35, 0], [0.2, 0.45, 4.6], 0.045); });
    for (const [x, z] of [[8.3, 24.6], [6.4, 28.6], [3.2, 33.6]]) { for (const d of [-0.35, 0.35]) { kit.cyl('steel', s * x, Y4 + 0.38, z + d, 0.17, 0.17, 0.76, 'y', { tint: [0.35, 0.35, 0.38] }); kit.cyl('steel', s * x, Y4 + 0.78, z + d, 0.23, 0.23, 0.07, 'y', { tint: [0.35, 0.35, 0.38] }); } kit.block(s * x - 0.25, s * x + 0.25, Y4, Y4 + 0.85, z - 0.6, z + 0.6); }
    // 揚錨機と鎖
    kit.cyl('steel', s * 1.3, Y4 + 0.75, 30.4, 0.62, 0.62, 0.5, 'x', { seg: 10 }); for (let i = 0; i < 15; i++) kit.box('steel', s * 1.3, Y4 + 0.12 + Math.max(0, 0.6 - i * 0.1), 31 + i * 0.26, i % 2 ? 0.2 : 0.08, i % 2 ? 0.08 : 0.2, 0.3, { tint: [0.45, 0.36, 0.3], occ: false });
    // 通風筒
    kit.cyl('white', s * 3, Y4 + 0.9, 18.6, 0.34, 0.34, 1.8); kit.ball('white', s * 3, Y4 + 1.95, 18.65, 0.42, 0.42, 0.42); kit.cyl('red', s * 3, Y4 + 2, 19.12, 0.36, 0.5, 0.35, 'z', { caps: false }); kit.cyl('white', s * 3, Y4 + 2, 19.1, 0.4, 0.55, 0.36, 'z', { caps: false }); kit.cyl('dark', s * 3, Y4 + 2, 19.0, 0.38, 0.38, 0.02, 'z'); kit.block(s * 3 - 0.35, s * 3 + 0.35, Y4, Y4 + 2, 18.25, 18.95);
  }
  kit.box('machine', 0, Y4 + 0.55, 30.4, 1.6, 1.1, 1.5, S); kit.cyl('steel', 0, Y4 + 0.75, 30.4, 0.12, 0.12, 4.4, 'x'); kit.block(-2, 2, Y4, Y4 + 1.3, 29.7, 31.1);
  // ハッチと前部マスト
  kit.box('steel', 0, Y4 + 0.45, 22, 4, 0.9, 3, S); kit.box('plate', 0, Y4 + 0.93, 22, 4.2, 0.08, 3.2, { tint: [0.6, 0.9, 0.7] }); for (let i = 0; i < 8; i++) kit.rod('steel', [-1.9 + i * 0.54, Y4 + 0.2, 20.45], [-1.9 + i * 0.54, Y4 + 1.02, 20.42], 0.03, [1, 0.5, 0.3]);
  kit.cyl('white', 0, Y4 + 4.5, 26.6, 0.26, 0.14, 9); kit.block(-0.3, 0.3, Y4, Y4 + 6, 26.3, 26.9); kit.rod('white', [-2, Y4 + 6.2, 26.6], [2, Y4 + 6.2, 26.6], 0.07); for (const s of [-1, 1]) { kit.rod('steel', [0, Y4 + 8.6, 26.6], [s * 8.5, Y4 + 1.1, 17.5], 0.018); kit.rod('steel', [0, Y4 + 8.6, 26.6], [s * 1, Y4 + 1.1, 37], 0.018); for (let i = 0; i < 9; i++) kit.rod('steel', [-0.22, Y4 + 0.6 + i * 0.45, 26.34], [0.22, Y4 + 0.6 + i * 0.45, 26.34], 0.015); }
  for (const s of [-1, 1]) { kit.box('steel', s * 1.8, Y4 + 6, 26.4, 0.5, 0.3, 0.3); kit.box('sodium', s * 1.8, Y4 + 5.9, 26.22, 0.42, 0.24, 0.04, { occ: false }); kit.lamp(s * 1.8, Y4 + 5.8, 26, SOD, 44, 19); kit.box('sodium', s * 5, Y5 + 0.75, 16.35, 0.5, 0.26, 0.06, { occ: false }); kit.box('steel', s * 5, Y5 + 0.78, 16.2, 0.6, 0.4, 0.24); kit.lamp(s * 5, Y5 + 0.7, 16.9, SOD, 24, 16); }
  // 空気圧縮機
  kit.box('steel', -6.6, Y4 + 0.75, 18.1, 1.5, 1.5, 0.8, S); kit.cyl('machine', -8.1, Y4 + 0.75, 18.1, 0.45, 0.45, 1.3, 'y'); kit.panel('s-comp', -6.6, Y4 + 1.2, 18.51, 0.9, 0.36, 0); kit.box('dark', -6.4, Y4 + 0.7, 18.51, 0.4, 0.4, 0.03); kit.panel('gauge', -6.95, Y4 + 0.75, 18.53, 0.28, 0.28, 0); mark('comp', -6.5, Y4 + 1, 18.6); kit.rod('steel', [-7.3, Y4 + 1.3, 18], [-7.3, Y5 + 1, 16.1], 0.05);
  spin.push(mover('fan', 'deck', -5.95, Y4 + 0.7, 18.55, 0, () => { for (let a = 0; a < 5; a++) { const r = (a * Math.PI * 2) / 5; kit.box('steel', Math.cos(r) * 0.13, Math.sin(r) * 0.13, 0, 0.22, 0.07, 0.02, { rz: r }); } }));
  mark('whistle5', 8.2, Y4 + 0.05, 26.2); mark('mast', 0, Y4 + 6, 26.6);
  kit.panel('s-name', 0, Y5 + 1.95, 15.83, 0.1, 0.1, 0);
  for (const [x, z] of [[5.6, 18.4], [6.9, 18.4]]) { kit.cyl('white', x, Y4 + 0.65, z, 0.42, 0.42, 1.2, 'x'); kit.block(x - 0.6, x + 0.6, Y4, Y4 + 1.1, z - 0.45, z + 0.45); }
  // 船体
  for (const s of [-1, 1]) kit.span('white', s > 0 ? 9.42 : -9.5, s > 0 ? 9.5 : -9.42, -7, Y4 - 0.1, -40, 27, { cell: 2 });
  // 屋根と煙突
  kit.span('white', -7.1, 7.1, H + 0.1, Y5 - 0.02, -18, 16.1); kit.box('white', 0, Y5 + 2.6, -9, 3.4, 5.2, 4.6); kit.box('dark', 0, Y5 + 5.5, -9, 3.5, 0.8, 4.7); kit.box('vinyl', 0, Y5 + 4.4, -9, 3.44, 0.8, 4.64, { tint: [0.1, 0.2, 0.5] });
  // 船橋へ上がる外階段（左右の舷に 1 つずつ。上って反対へ下りられる）
  const S5 = (z: number): number => Math.max(Y4, Math.min(Y5, Y4 + ((z - 2) / 5.5) * 3.2));
  for (const s of [1, -1]) {
    const X = (a: number, b: number): [number, number] => (s > 0 ? [a, b] : [-b, -a]);
    zones.unshift({ x0: X(8.35, 9.25)[0], x1: X(8.35, 9.25)[1], z0: 1.8, z1: 7.7, y: S5, surf: 'steel', area: 'deck' });
    for (let i = 0; i < 16; i++) { const z = 2 + (i + 0.5) * (5.5 / 16); kit.span('plate', ...X(8.32, 9.3), S5(z), S5(z) + 0.05, z - 0.15, z + 0.12, { occ: false }); }
    kit.block(...X(8.25, 8.31), Y4, Y4 + 4.3, 2, 7.5); kit.block(...X(8.3, 9.4), Y4, Y4 + 2.7, 7.42, 7.5); for (const x of [8.29, 9.32]) { kit.rod('white', [s * x, Y4 + 1, 2], [s * x, Y5 + 1, 7.5], 0.03); kit.rod('steel', [s * x, Y4, 2], [s * x, Y5, 7.5], 0.05); }
    kit.panel('s-bridge', s * 8.8, Y4 + 2.35, 7.4, 0.8, 0.2, Math.PI); kit.rod('steel', [s * 8.3, Y4 + 2.5, 7.45], [s * 9.3, Y4 + 2.5, 7.45], 0.02);
    zone('deck', 'steel', ...X(5.1, 9.2), 7.5, 13.9, Y5); kit.span('deck', ...X(7.1, 9.5), Y5 - 0.12, Y5, 7.5, 14); kit.block(...X(9.3, 9.4), Y5, Y5 + 1.2, 7.5, 14); kit.block(...X(5, 9.4), Y5, Y5 + 1.2, 13.95, 14.05); kit.block(...X(5, 8.28), Y5, Y5 + 1.2, 7.4, 7.5);
    for (const y of [0.4, 0.75, 1.1]) { kit.rod('white', [s * 9.35, Y5 + y, 7.5], [s * 9.35, Y5 + y, 14], 0.022); kit.rod('white', [s * 5, Y5 + y, 14], [s * 9.35, Y5 + y, 14], 0.022); kit.rod('white', [s * 5, Y5 + y, 7.45], [s * 8.28, Y5 + y, 7.45], 0.022); }
    kit.box(s > 0 ? 'green' : 'red', s * 9.3, Y5 + 1.3, 13, 0.1, 0.14, 0.2, { occ: false }); kit.lamp(s * 9, Y5 + 1.3, 13, s > 0 ? [0.2, 1, 0.5] : [1, 0.2, 0.15], 0.9, 4); kit.box('warm', s * 5.12, Y5 + 2, 9.6, 0.1, 0.14, 0.2, { occ: false }); kit.lamp(s * 5.5, Y5 + 2, 9.6, WARM, 1.8, 6);
  }

  // ───────── 船橋
  kit.use('bridge'); zone('bridge', 'lino', -5.2, 5.2, 9.1, 15.3, Y5);
  kit.span('lino', -5, 5, Y5 - 0.02, Y5 + 0.004, 9, 15.6); kit.span('ceil', -5.2, 5.2, Y5 + 2.3, Y5 + 2.4, 8.9, 15.9); kit.span('white', -5, 5, Y5, Y5 + 2.3, 8.9, 9, S); kit.span('white', -5.1, -5, Y5, Y5 + 2.3, 9, 11, S); kit.span('white', -5.1, -5, Y5, Y5 + 2.3, 12, 15.7, S); kit.span('white', -5.1, -5, Y5 + 2, Y5 + 2.3, 11, 12);
  cot('settee', 'bridge', '当直の仮眠寝台', 0.1, Y5, 9.02, 0);
  kit.span('white', 5, 5.1, Y5, Y5 + 2.3, 9, 11, S); kit.span('white', 5, 5.1, Y5, Y5 + 2.3, 12, 15.7, S); kit.span('white', 5, 5.1, Y5 + 2, Y5 + 2.3, 11, 12);
  kit.span('white', -5, 5, Y5, Y5 + 0.95, 15.6, 15.7, S); kit.span('white', -5, 5, Y5 + 1.95, Y5 + 2.3, 15.6, 15.7); for (let i = 0; i <= 8; i++) kit.box('white', -5 + i * 1.25, Y5 + 1.45, 15.65, 0.1, 1, 0.1); kit.span('glass', -5, 5, Y5 + 0.95, Y5 + 1.95, 15.64, 15.66, { occ: false, cell: 9 });
  kit.box('steel', 0, Y5 + 0.5, 14.9, 7.4, 1, 0.8, S); kit.box('dark', 0, Y5 + 1.03, 14.8, 7.4, 0.06, 0.9); for (const x of [-2.6, 1.9]) { kit.box('steel', x, Y5 + 1.25, 14.7, 0.6, 0.5, 0.4); kit.panel('radar', x, Y5 + 1.27, 14.49, 0.46, 0.42, Math.PI); kit.lamp(x, Y5 + 1.3, 14.1, [0.3, 1, 0.5], 0.9, 4); }
  for (let i = 0; i < 9; i++) kit.box(i % 3 ? 'green' : 'red', -1.2 + i * 0.16, Y5 + 1.08, 14.6, 0.05, 0.03, 0.05, { occ: false });
  const helm = mover('helm', 'bridge', 0, Y5 + 1.1, 14.35, 0, () => { for (let a = 0; a < 16; a++) { const r = (a * Math.PI) / 8, q = r + Math.PI / 8; kit.rod('wood', [Math.cos(r) * 0.3, Math.sin(r) * 0.3, 0], [Math.cos(q) * 0.3, Math.sin(q) * 0.3, 0], 0.02); if (a % 2 === 0) kit.rod('wood', [0, 0, 0], [Math.cos(r) * 0.4, Math.sin(r) * 0.4, 0], 0.014); } }); sway.push({ g: helm, k: 9 });
  kit.box('steel', 0, Y5 + 0.5, 14.42, 0.3, 1, 0.12); kit.rod('steel', [3.2, Y5 + 2.25, 14.4], [3.2, Y5 + 1.65, 14.4], 0.02); kit.box('red', 3.2, Y5 + 1.62, 14.4, 0.24, 0.05, 0.05, { occ: false }); mark('whistle', 3.2, Y5 + 1.6, 14.4);
  kit.box('wood', -3.4, Y5 + 0.45, 10, 2, 0.9, 1.2, S); kit.box('sheet', -3.4, Y5 + 0.92, 10, 1.3, 0.02, 0.9); mark('chart', -3.4, Y5 + 0.95, 10); kit.box('red', -3.4, Y5 + 2.25, 10, 0.2, 0.05, 0.2, { occ: false }); kit.lamp(-3.4, Y5 + 2, 10, [1, 0.3, 0.16], 2.2, 5); kit.lamp(2.5, Y5 + 2, 11, [1, 0.3, 0.16], 1.6, 5);

  // 吊り下げ物: 船の揺れが見える
  for (const [i, x, z] of [[0, 0.7, 6], [1, -2.8, 2], [2, 4.4, 13.8]] as const) sway.push({ g: mover(`hang${i}`, 'lobby', x, H, z, 0, () => { kit.rod('steel', [0, 0, 0], [0, -0.35, 0], 0.008); kit.box('vinyl', 0, -0.45, 0, 0.7, 0.2, 0.02, { tint: [0.1, 0.35, 0.3] }); }), k: 2 });
  for (const [i, z] of [[0, -26], [1, -31]] as const) sway.push({ g: mover(`chain${i}`, 'engine', 0.6, 2.5, z, 0, () => { kit.rod('steel', [0, 0, 0], [0, -2.6, 0], 0.02); kit.box('steel', 0, -2.7, 0, 0.12, 0.2, 0.08, { tint: [1, 0.7, 0.2] }); }), k: 3 });
  crew.node.rotation.y = 0;

  // ───────── 経路
  const nodes: Node[] = []; const ix = new Map<string, number>();
  const N = (name: string, x: number, y: number, z: number): void => { ix.set(name, nodes.length); nodes.push({ name, p: new Vector3(x, y, z), to: [] }); };
  const L = (...ns: string[]): void => { for (let i = 1; i < ns.length; i++) { const a = ix.get(ns[i - 1]), b = ix.get(ns[i]); if (a === undefined || b === undefined) throw new Error(`経路: ${ns[i - 1]}-${ns[i]}`); nodes[a].to.push(b); nodes[b].to.push(a); } };
  N('e0', 0, 0, -11.6); for (let k = 0; k < 6; k++) { const z = BAY(k) + 1.5; N(`c${k}`, 0, 0, z); N(`r${k}`, 2.2, 0, z); N(`l${k}`, -2.2, 0, z); L(`c${k}`, `r${k}`); L(`c${k}`, `l${k}`); if (k) L(`c${k - 1}`, `c${k}`); } L('e0', 'c0');
  N('h0', 0, 0, 8.6); N('h1', 0.3, 0, 11.7); N('w', 2.4, 0, 11.7); N('st0', -2.7, 0, 8.6); N('st1', -2.7, Y4, 14.9); L('c5', 'h0', 'h1', 'w'); L('h0', 'st0', 'st1');
  N('e1', 0, YE, -20.2); N('ea', 0, YE, -34.4); N('ep', -4.8, YE, -20.4); N('eq', -4.8, YE, -34.6); N('es', 4.8, YE, -20.4); N('et', 4.8, YE, -34.4); L('e0', 'e1', 'ea', 'eq', 'ep', 'e1', 'es', 'et', 'ea');
  N('f0', -0.6, Y4, 14.9); N('f1', 4.6, Y4, 15.2); N('m0', -0.6, Y4, 10.3); N('m1', 4.4, Y4, 10.3); N('m2', 4.7, Y4, 5); N('m3', 4.7, Y4, 0); N('m4', -2.8, Y4, 6.5); N('m5', -2.8, Y4, 0); N('g0', -4.9, Y4, 14.9); N('g1', -4.9, Y4, 9); N('m6', 0.9, Y4, -0.4);
  L('st1', 'f0', 'f1', 'm1', 'm2', 'm3', 'm6', 'm5', 'm4', 'm0', 'f0'); L('m0', 'm1'); L('st1', 'g0', 'g1', 'm4');
  N('d0', 3.7, Y4, -2.6); N('d1', 3.9, Y4, -4); N('d2', 3.9, Y4, -14.6); N('d3', 1.3, Y4, -15.8); L('m3', 'd0', 'd1', 'd2', 'd3'); L('m6', 'd0'); N('k0', -0.35, Y4, -2.6); L('m6', 'k0'); L('m5', 'k0');
  for (let i = 0; i < 3; i++) { const z = -14 + i * 5; N(`k${3 - i}`, -0.35, Y4, z); N(`p${i}`, -3.4, Y4, z + 0.05); L(`k${3 - i}`, `p${i}`); } L('k0', 'k1', 'k2', 'k3'); N('k4', -0.35, Y4, -15.8); L('k3', 'k4', 'd3');
  for (const [s, c] of [[1, 'x'], [-1, 'y']] as const) { N(`${c}0`, s * 7.8, Y4, s > 0 ? -0.85 : -2.15); N(`${c}4`, s * 8.5, Y4, -8); N(`${c}1`, s * 8.5, Y4, -16.5); N(`${c}2`, s * 7.7, Y4, 7); N(`${c}3`, s * 8.2, Y4, 16.8); L(`${c}1`, `${c}4`, `${c}0`, `${c}2`, `${c}3`); }
  L('m3', 'x0'); L('m5', 'y0'); N('o0', 4.6, Y4, 17.2); N('o1', 0, Y4, 17.9); N('o2', -4.6, Y4, 17.2); N('o3', 7.2, Y4, 22.4); N('o4', -7.2, Y4, 22.4); N('o5', 2.7, Y4, 27.8); N('o6', -2.7, Y4, 27.8); N('o7', 7, Y4, 27.4); N('o8', -7, Y4, 27.4); N('o9', -6.6, Y4, 20);
  L('f1', 'o0', 'o1', 'o2', 'y3'); L('o0', 'x3', 'o3', 'o7', 'o5', 'o6', 'o8', 'o4', 'o9', 'y3');
  N('b0', 8.8, Y4, 1.4); N('b1', 8.8, Y5, 8.2); N('b2', 6.8, Y5, 11.5); N('b3', 3.5, Y5, 11.6); N('b4', -1, Y5, 11.8); L('x0', 'b0', 'b1', 'b2', 'b3', 'b4');
  N('q0', -8.8, Y4, 1.4); N('q1', -8.8, Y5, 8.2); N('q2', -6.8, Y5, 11.5); N('q3', -3.6, Y5, 11.6); L('y0', 'q0', 'q1', 'q2', 'q3', 'b4');
  N('a0', -0.35, Y4, -19.8); N('a1', 8.3, Y4, -19.8); N('a2', -8.4, Y4, -19.8); N('a3', 4.6, Y4, -24); N('a4', 4.4, Y4, -27.6); N('a5', -2, Y4, -27.6); N('a6', -1.8, Y4, -23.6); L('k4', 'a0', 'a1', 'x1'); L('a0', 'a2', 'y1'); L('a0', 'a6', 'a5', 'a4', 'a3', 'a0'); L('a3', 'a1'); L('a6', 'a2');

  return { zones, hides, nodes, node: (n) => nodes[ix.get(n)!].p, spot, spin, rock, sway };
}
