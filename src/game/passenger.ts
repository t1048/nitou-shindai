/** 静かな乗客。音を消しながら歩き、誰かに気づいてもらおうとしている。 */
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { Kit, Group } from '../world/kit.ts';
import type { Ship, Hide } from '../world/ship.ts';
import type { World } from './world.ts';

export type Mode = 'off' | 'stand' | 'script' | 'wander' | 'look' | 'chase' | 'wait' | 'leave';
/** 探す動き: come 歩いてくる → stop 前に立って向く → look 覗き込んで探す → done 離れる前に耳を澄ます。found は見つけたとき */
export type Phase = 'come' | 'stop' | 'look' | 'done' | 'found';
export interface Target { pos: Vector3; hide: Hide | null; running: boolean; moving: boolean; light: boolean; climbing?: boolean }

export function buildPassenger(kit: Kit): { body: Group; head: Group } {
  const O: [number, number, number] = [0.85, 0.26, 0.04], C: [number, number, number] = [0.05, 0.055, 0.065], P: [number, number, number] = [0.5, 0.52, 0.5];
  const body = kit.use('pax', 'lobby', true);
  kit.cyl('cloth', 0, 0.56, 0, 0.27, 0.2, 0.96, 'y', { tint: C, sq: 0.72, seg: 18 }); kit.cyl('cloth', 0, 1.25, 0, 0.2, 0.23, 0.46, 'y', { tint: C, sq: 0.68, seg: 18 }); kit.ball('cloth', 0, 1.46, -0.01, 0.235, 0.12, 0.15, C);
  for (const s of [-1, 1]) {
    kit.box('cloth', s * 0.1, 1.24, 0.17, 0.17, 0.46, 0.1, { tint: O, occ: false, cell: 0.1 }); kit.box('cloth', s * 0.1, 1.5, 0.05, 0.13, 0.1, 0.3, { tint: O, occ: false }); kit.box('cloth', s * 0.1, 1.24, -0.16, 0.17, 0.46, 0.09, { tint: O, occ: false, cell: 0.1 });
    kit.rod('rope', [s * 0.02, 1.14, 0.23], [s * 0.2, 1.14, 0.17], 0.012); kit.rod('rope', [s * 0.02, 1.3, 0.23], [s * 0.2, 1.3, 0.17], 0.012);
    kit.rod('cloth', [s * 0.24, 1.46, 0], [s * 0.3, 1.1, 0.02], 0.062, C, 10); kit.rod('cloth', [s * 0.3, 1.12, 0.02], [s * 0.29, 0.78, 0.05], 0.054, C, 10); kit.ball('vinyl', s * 0.29, 0.7, 0.055, 0.035, 0.09, 0.05, P); for (let i = 0; i < 4; i++) kit.rod('vinyl', [s * 0.29, 0.66, 0.02 + i * 0.022], [s * 0.285, 0.54, 0.03 + i * 0.022], 0.009, P, 5);
    kit.ball('dark', s * 0.1, 0.05, 0.05, 0.06, 0.05, 0.14);
  }
  const head = kit.use('paxHead', 'lobby', true);
  kit.cyl('vinyl', 0, 0.03, 0, 0.055, 0.05, 0.14, 'y', { tint: P }); kit.ball('vinyl', 0, 0.2, 0.015, 0.09, 0.13, 0.105, P, 16); kit.ball('cloth', 0, 0.235, -0.02, 0.107, 0.13, 0.112, [0.018, 0.018, 0.02], 16);
  for (let i = 0; i < 30; i++) { const a = -1.5 + i * 0.1035; kit.rod('cloth', [Math.sin(a) * 0.09, 0.3, Math.cos(a) * 0.1], [Math.sin(a) * 0.105, -0.03 + ((i * 7) % 5) * 0.022, Math.cos(a) * 0.135], i % 9 === 4 ? 0.004 : 0.0105, [0.018, 0.018, 0.02], 5); }
  kit.ball('dark', 0, 0.115, 0.1, 0.028, 0.045, 0.02);
  head.node.parent = body.node; head.node.position.set(0, 1.52, 0.02);
  return { body, head };
}

export class Passenger {
  mode: Mode = 'off'; pos = new Vector3(0, -50, 0); yaw = 0; path: Vector3[] = []; timer = 0; sees = 0; lastSeen = 99; sight = 99; lastPos = new Vector3(); saw = false; hideTarget: Hide | null = null;
  speed = 1.2; hunt = false; blind = 0; onStep: ((p: Vector3) => void) | null = null; onCatch: (() => void) | null = null; onSpot: (() => void) | null = null; onArrive: (() => void) | null = null; onSearch: ((n: number) => void) | null = null;
  phase: Phase = 'come'; face: Vector3 | null = null; leaning = false; low = false; fades = false; private lean = 0;
  private world: World; private ship: Ship; private gait = 0; private re = 0; private stuck = 0; private ghost = 0; private body: Group; private head: Group; private shown = 0;
  constructor(world: World, ship: Ship, g: { body: Group; head: Group }) { this.world = world; this.ship = ship; this.body = g.body; this.head = g.head; }

  place(p: Vector3, yaw: number, mode: Mode): void { this.pos.copyFrom(p); this.yaw = yaw; this.mode = mode; this.path = []; this.sees = 0; this.lastSeen = this.sight = 99; this.timer = 0; this.stuck = 0; this.ghost = 0; this.hideTarget = null; this.phase = 'come'; this.face = null; this.leaning = false; this.lean = 0; }
  /** 隠れ場所の正面で覗き込んでいる間だけ true。見つかるのはこの間だけ */
  get searching(): boolean { return this.mode === 'wait' && this.phase === 'look' && this.timer > 0.7; }
  /** 見つけた。すぐには襲わず、開ける動きを見せてから捕まえる */
  find(): void { this.phase = 'found'; this.timer = 0; }
  off(): void { this.mode = 'off'; this.pos.y = -50; }
  private near(p: Vector3): number { let b = 0, bd = 1e9; this.ship.nodes.forEach((n, i) => { const dy = Math.abs(n.p.y - p.y); if (dy > 2.4) return; let d = Vector3.Distance(n.p, p) + dy * 2; if (this.world.wallBetween(n.p, p)) d += 14; if (d < bd) { bd = d; b = i; } }); return b; }
  /** 最短の経路。動いている機械のそばは通れない */
  route(to: Vector3): Vector3[] | null {
    const ns = this.ship.nodes, a = this.near(this.pos), b = this.near(to), dist = ns.map(() => 1e9), prev = ns.map(() => -1), done = ns.map(() => false); dist[a] = 0;
    for (;;) { let u = -1; for (let i = 0; i < ns.length; i++) if (!done[i] && dist[i] < 1e9 && (u < 0 || dist[i] < dist[u])) u = i; if (u < 0) return null; if (u === b) break; done[u] = true; for (const v of ns[u].to) { if (this.world.safe(ns[v].p)) continue; const d = dist[u] + Vector3.Distance(ns[u].p, ns[v].p); if (d < dist[v]) { dist[v] = d; prev[v] = u; } } }
    const out: Vector3[] = [to.clone()]; for (let i = b; i >= 0; i = prev[i]) out.unshift(ns[i].p);
    // 線の途中にいるときは、手前の点へ引き返さない。階段で往復しないため
    const on = (p: Vector3, u: Vector3, v: Vector3): boolean => { const dx = v.x - u.x, dz = v.z - u.z, l = dx * dx + dz * dz; if (l < 0.01) return true; const k = ((p.x - u.x) * dx + (p.z - u.z) * dz) / l; return k > 0 && k < 1.02 && Math.hypot(p.x - u.x - dx * k, p.z - u.z - dz * k) < 0.7 && Math.abs(p.y - u.y - (v.y - u.y) * k) < 1.1; };
    if (out.length > 2 && on(to, out[out.length - 3], out[out.length - 2])) out.splice(out.length - 2, 1);
    if (out.length > 1 && on(this.pos, out[0], out[1])) out.shift();
    while (out.length > 1 && Math.abs(out[1].y - this.pos.y) < 0.3 && Math.abs(out[0].y - this.pos.y) < 0.3 && !this.world.wallBetween(this.pos, out[1])) out.shift();
    return out;
  }
  go(p: Vector3): boolean { const r = this.route(p); if (!r) return false; this.path = r; return true; }
  private far(from: Vector3, min: number): void { const c = this.ship.nodes.filter((n) => Vector3.Distance(n.p, from) > min && !this.world.safe(n.p)); for (let i = 0; i < 6 && c.length; i++) if (this.go(c[Math.floor(Math.random() * c.length)].p)) return; }
  canSee(t: Target): boolean {
    if (t.hide || t.climbing) return false; const d = Vector3.Distance(this.pos, t.pos); if (d > 15 || Math.abs(this.pos.y - t.pos.y) > 2.2) return false;
    const dx = (t.pos.x - this.pos.x) / d, dz = (t.pos.z - this.pos.z) / d; if (d > 2 && dx * Math.sin(this.yaw) + dz * Math.cos(this.yaw) < 0.15) return false; return !this.world.sightBlocked(this.pos, t.pos);
  }
  /** 行き止まりの点か。機関室は、乗客がはしごを上れないので全体が行き止まり */
  deadEnd(n: { p: Vector3; to: number[] }): boolean { return n.to.length === 1 || n.p.y < -3; }
  /** 行き止まりに着いて、立ち止まっているか。姿を消せるのはこの間だけ */
  get resting(): boolean { return this.mode === 'wander' && !this.path.length && this.ship.nodes.some((n) => this.deadEnd(n) && Math.abs(n.p.y - this.pos.y) < 1 && (n.p.y < -3 || Vector3.Distance(n.p, this.pos) < 0.6)); }
  /** 目を離して遠くへ行く。姿を消せる場面（fades）では、消えるために行き止まりへ向かう */
  leave(from: Vector3): void { this.mode = 'leave'; this.blind = 5; this.hunt = false; this.hideTarget = null; this.sees = 0; if (!this.fades || !this.retreat(from)) this.far(from, 18); }
  /** 遠い行き止まりへ去る。機関室は、遊ぶ人の行き先をふさぐので選ばない */
  private retreat(from: Vector3): boolean {
    const d = (n: { p: Vector3 }): number => Vector3.Distance(n.p, from), c = this.ship.nodes.filter((n) => this.deadEnd(n) && n.p.y > -3 && d(n) > 9 && !this.world.safe(n.p)).sort((a, b) => d(b) - d(a)).slice(0, 3);
    while (c.length) if (this.go(c.splice(Math.floor(Math.random() * c.length), 1)[0].p)) return true; return false;
  }
  hid(h: Hide, d: number): void {
    if (this.mode === 'off' || this.mode === 'stand' || this.mode === 'script' || this.mode === 'leave') return;
    this.saw = this.mode === 'chase' && this.sight < 1.1;
    if (this.mode === 'chase' || this.mode === 'look' || (d < 13 && Math.random() < 0.7)) { this.mode = 'wait'; this.hideTarget = h; this.timer = 0; this.phase = 'come'; this.low = h.cam.y - h.exit.y < 1.15; if (!this.go(h.front)) this.leave(h.exit); }
  }
  update(dt: number, t: Target): void {
    if (this.mode === 'off') return;
    const d = Vector3.Distance(this.pos, t.pos); this.blind -= dt; this.lastSeen += dt; this.sight += dt;
    if (this.mode !== 'stand' && this.mode !== 'script') {
      const see = this.blind < 0 && !this.world.safe(t.pos) && this.canSee(t);
      if (see) { this.sight = 0; this.sees += dt * (1.9 - d / 11) * (t.light ? 1.3 : 1); if (this.mode === 'chase') { this.lastSeen = 0; this.lastPos.copyFrom(t.pos); } } else this.sees = Math.max(0, this.sees - dt * 0.4);
      if (see && this.sees > 1 && this.mode !== 'chase') { this.mode = 'chase'; this.lastSeen = 0; this.lastPos.copyFrom(t.pos); this.re = 0; this.onSpot?.(); }
      if (t.running && t.moving && !t.hide && d < 10 && this.blind < 0 && (this.mode === 'wander' || this.mode === 'look') && !this.world.safe(t.pos)) { this.re -= dt; if (this.re < 0) { this.re = 1; this.mode = 'look'; this.timer = 0; this.go(t.pos); } }
      if (!t.hide && !t.climbing && d < 0.95 && Math.abs(this.pos.y - t.pos.y) < 1 && this.mode !== 'leave' && !this.world.safe(t.pos) && !this.world.wallBetween(this.pos, t.pos)) { this.onCatch?.(); return; }
    }
    if (this.mode !== 'stand') { const on = this.leaning || (this.mode === 'wait' && (this.phase === 'look' || this.phase === 'found')); this.lean += ((on ? 1 : 0) - this.lean) * Math.min(1, dt * 2.6); }
    let sp = 0;
    switch (this.mode) {
      case 'script': sp = this.speed; if (!this.path.length && this.face) this.turn(Math.atan2(this.face.x - this.pos.x, this.face.z - this.pos.z), dt * 2.5); break;
      case 'wander':
        sp = 1.25;
        if (!this.path.length) { this.timer += dt; if (this.timer > 1.6) { this.timer = 0; const c = this.ship.nodes.filter((n) => { const q = Vector3.Distance(n.p, t.pos); return !this.world.safe(n.p) && (Math.random() < 0.3 || (q > 4 && q < 17)); }); if (c.length) this.go(c[Math.floor(Math.random() * c.length)].p); } }
        break;
      case 'look': sp = 1.9; if (!this.path.length) { this.timer += dt; this.yaw += Math.sin(this.timer * 1.4) * dt * 1.5; if (this.timer > 4.5) { this.mode = 'wander'; this.timer = 0; } } break;
      case 'leave': sp = 1.7; if (!this.path.length) { this.mode = 'wander'; this.timer = -2; } break;
      case 'chase':
        sp = this.hunt ? (d < 5 ? 2.3 : d > 14 ? 3.6 : 3.0) : 3.15; if (this.hunt && !t.hide) { this.lastSeen = 0; this.lastPos.copyFrom(t.pos); }
        if (this.world.safe(t.pos)) { this.leave(t.pos); break; }
        this.re -= dt; if (this.re < 0) { this.re = 0.35; const p = this.lastSeen < 0.8 ? t.pos : this.lastPos; if (Math.abs(p.y - this.pos.y) < 0.4 && !this.world.wallBetween(this.pos, p)) this.path = [p.clone()]; else if (!this.go(p)) this.leave(t.pos); }
        if (this.lastSeen > 3.5 && !this.path.length) { this.mode = 'look'; this.timer = 0; } if (this.lastSeen > 9) { this.mode = 'look'; this.timer = 0; }
        break;
      case 'wait':
        if (!this.hideTarget) { this.leave(t.pos); break; }
        if (this.path.length) { sp = Math.hypot(this.hideTarget.front.x - this.pos.x, this.hideTarget.front.z - this.pos.z) < 3 ? 1 : this.saw ? 2.6 : 1.5; break; }
        this.search(dt, this.hideTarget);
        break;
      default: break;
    }
    if (sp > 0 && this.path.length) {
      const q = this.path[0], dx = q.x - this.pos.x, dz = q.z - this.pos.z, l = Math.hypot(dx, dz);
      if (l < 0.22) { this.path.shift(); } else {
        this.turn(Math.atan2(dx, dz), dt * 7); const s = Math.min(l, sp * dt), ox = this.pos.x, oz = this.pos.z; this.ghost -= dt;
        if (this.ghost > 0 || this.mode === 'script') { this.pos.x += (dx / l) * s; this.pos.z += (dz / l) * s; } else this.world.slide(this.pos, (dx / l) * s, (dz / l) * s, 0.2);
        const y = this.world.floor(this.pos.x, this.pos.z, this.pos.y); if (y !== null) this.pos.y = y.y; else this.pos.y += Math.sign(q.y - this.pos.y) * Math.min(Math.abs(q.y - this.pos.y), dt * 2);
        const mv = Math.hypot(this.pos.x - ox, this.pos.z - oz); if (mv < s * 0.4) { this.stuck += dt; if (this.stuck > 0.6) { this.ghost = 1; this.stuck = 0; } } else this.stuck = 0;
        this.gait += s; if (this.gait > (sp > 2.5 ? 0.95 : 0.7)) { this.gait = 0; this.onStep?.(this.pos); }
      }
    }
  }
  /** 隠れ場所の前での一連の動き。入るところを見ていたら、長く探す */
  private search(dt: number, h: Hide): void {
    this.turn(Math.atan2(h.cam.x - this.pos.x, h.cam.z - this.pos.z), dt * 2.5); if (this.phase === 'come') { this.phase = 'stop'; this.timer = 0; this.onArrive?.(); }
    const was = this.timer; this.timer += dt;
    if (this.phase === 'stop') { if (this.timer > 2.2) { this.phase = 'look'; this.timer = 0; this.onSearch?.(0); } }
    else if (this.phase === 'look') { for (const k of [1, 2, 3]) if (was < k * 1.9 && this.timer >= k * 1.9) this.onSearch?.(k); if (this.timer > (h.kind === 'closet' ? 4.5 : 6) + (this.saw ? 2 : 0)) { this.phase = 'done'; this.timer = 0; } }
    else if (this.phase === 'done') { if (this.timer > 1.4) this.leave(h.exit); }
    else if (this.timer > 1.1) this.onCatch?.();
  }
  private turn(a: number, k: number): void { let d = a - this.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); this.yaw += Math.max(-k, Math.min(k, d)); }
  /** 姿の更新。1 秒 12 コマで動かし、人らしくない硬さを出す */
  draw(time: number): void {
    const on = this.mode !== 'off'; this.body.node.setEnabled(on); if (!on) return; if (time - this.shown < 1 / 14 && Vector3.DistanceSquared(this.body.node.position, this.pos) < 0.5) return; this.shown = time;
    const w = (this.gait / 0.8) * Math.PI, mv = this.path.length > 0; const e = this.lean, sweep = Math.sin(time * 1.5); this.body.node.position.set(this.pos.x, this.pos.y + (mv ? Math.abs(Math.sin(w)) * 0.03 : 0) - e * (this.low ? 0.6 : 0.04), this.pos.z); this.body.node.rotation.set((this.mode === 'chase' ? 0.2 : 0.06) + e * 0.16, this.yaw + e * sweep * 0.1, mv ? Math.sin(w) * 0.05 : Math.sin(time * 0.7) * 0.012);
    const up = this.mode === 'chase' || this.mode === 'wait' ? -0.05 : 0.5; this.head.node.rotation.set(up + (-0.12 - up) * e, Math.sin(time * 0.4) * 0.12 * (1 - e) + sweep * 0.5 * e, this.mode === 'chase' ? Math.sin(time * 23) * 0.12 : 0.1 + e * 0.22 * Math.sin(time * 0.9));
  }
}
