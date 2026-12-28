/** 歩ける場所・壁・見通しの判定 */
import type { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { Kit, Box } from '../world/kit.ts';
import type { Ship, Zone } from '../world/ship.ts';

export class World {
  kit: Kit; ship: Ship; doors: Record<string, Box | null> = {}; safeAt: ((p: Vector3) => boolean) = () => false;
  constructor(kit: Kit, ship: Ship) { this.kit = kit; this.ship = ship; }
  floor(x: number, z: number, y: number): { y: number; zone: Zone } | null {
    for (const q of this.ship.zones) if (x >= q.x0 && x <= q.x1 && z >= q.z0 && z <= q.z1) { const f = q.y(z); if (Math.abs(f - y) < 0.55) return { y: f, zone: q }; }
    return null;
  }
  private hit(x: number, y: number, z: number, r: number): boolean {
    const a = y + 0.35, b = y + 1.6;
    const t = (w: Box): boolean => { if (w.y0 >= b || w.y1 <= a) return false; const dx = x - Math.max(w.x0, Math.min(x, w.x1)), dz = z - Math.max(w.z0, Math.min(z, w.z1)); return dx * dx + dz * dz < r * r; };
    return this.kit.walls.some(t) || Object.values(this.doors).some((w) => w !== null && t(w));
  }
  /** 壁に沿って滑りながら動く */
  slide(p: Vector3, dx: number, dz: number, r: number): void {
    const n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.12));
    for (let i = 0; i < n; i++) for (const [ax, az] of [[dx / n, 0], [0, dz / n]]) {
      const x = p.x + ax, z = p.z + az, f = this.floor(x, z, p.y);
      if (f && !this.hit(x, f.y, z, r)) { p.x = x; p.z = z; p.y = f.y; }
    }
  }
  wallBetween(a: Vector3, b: Vector3): boolean { return this.kit.blocked([a.x, a.y + 0.6, a.z], [b.x, b.y + 0.6, b.z]); }
  sightBlocked(a: Vector3, b: Vector3): boolean { return this.kit.blocked([a.x, a.y + 1.6, a.z], [b.x, b.y + 1.45, b.z]); }
  safe(p: Vector3): boolean { return this.safeAt(p); }
}
