/** 形をためて、灯りを頂点に焼き込み、まとめてメッシュにする道具。
 *  焼き込みなので灯りの数に制限がなく、影も落ちる。動く物は「組（group）」ごとに明るさを変える。 */
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial';
import { ShaderStore } from '@babylonjs/core/Engines/shaderStore';
import { Vector3, Vector4 } from '@babylonjs/core/Maths/math.vector';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import type { Scene } from '@babylonjs/core/scene';
import type { BaseTexture } from '@babylonjs/core/Materials/Textures/baseTexture';

export type V3 = [number, number, number];
export type Area = 'cabin' | 'engine' | 'lobby' | 'dining' | 'deck' | 'bridge';
export interface Box { x0: number; x1: number; y0: number; y1: number; z0: number; z1: number }
export interface Lamp { p: V3; c: V3; i: number; r: number; area: Area }
/** m: 1 枚が何メートルか。emis: 自分で光る強さ。gloss: 照り返し */
export interface Tex { t: BaseTexture; m: number; emis: number; gloss: number; alpha?: number }
interface Batch { pos: number[]; nor: number[]; uv: number[]; tint: number[]; idx: number[] }
export interface Group { name: string; area: Area; node: TransformNode; light: Color3; mats: ShaderMaterial[]; mover: boolean; meshes: Mesh[] }
export interface Opt { tint?: V3; solid?: boolean; occ?: boolean; rx?: number; rz?: number; cell?: number }

ShaderStore.ShadersStore['shipVertexShader'] = `
precision highp float;
attribute vec3 position; attribute vec3 normal; attribute vec2 uv; attribute vec4 color; attribute vec3 tint;
uniform mat4 world; uniform mat4 viewProjection;
varying vec3 vP; varying vec3 vN; varying vec2 vUV; varying vec3 vB; varying vec3 vT;
void main(){ vec4 w=world*vec4(position,1.); vP=w.xyz; vN=mat3(world)*normal; vUV=uv; vB=color.rgb; vT=tint; gl_Position=viewProjection*w; }`;
ShaderStore.ShadersStore['shipFragmentShader'] = `
precision highp float;
varying vec3 vP; varying vec3 vN; varying vec2 vUV; varying vec3 vB; varying vec3 vT;
uniform sampler2D tex; uniform vec3 uLight; uniform vec3 uAmb; uniform vec3 uEye;
uniform vec3 uFlashP; uniform vec3 uFlashD; uniform float uFlash;
uniform vec3 uLampP; uniform vec3 uLampC; uniform vec2 uSurf; uniform float uAlpha;
uniform vec4 uGrid; uniform vec4 uGridB; uniform float uCeil; uniform vec4 uFog;
float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
float ns(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
void main(){
  vec4 tx=texture2D(tex,vUV);
  vec3 a=pow(tx.rgb,vec3(2.2))*vT;
  vec3 n=normalize(vN); vec3 v=normalize(uEye-vP);
  if(uSurf.x>0.){ gl_FragColor=vec4(a*uSurf.x*(uLight*.96+.04),uAlpha*tx.a); return; }
  vec2 q=abs(n.y)>.6?vP.xz:(abs(n.x)>.6?vP.zy:vP.xy);
  a*=.8+.32*ns(q*.8)*ns(q*2.7+7.)+.12*ns(q*9.);
  vec3 c=a*(vB*uLight+uAmb*(.55+.45*n.y));
  vec3 l=uFlashP-vP; float d=length(l); l/=d;
  float s=smoothstep(.80,.97,dot(-l,uFlashD))*uFlash/(1.+.35*d*d);
  float hl=pow(max(dot(n,normalize(l+v)),0.),40.)*(.1+uSurf.y);
  c+=(a*max(dot(n,l),0.)+hl*.5)*s*vec3(1.,.95,.84);
  l=uLampP-vP; d=length(l); l/=max(d,.01);
  c+=a*uLampC*(max(dot(n,l),0.)*.8+.2)/(1.+9.*d*d);
  if(uSurf.y>0. && n.y>.9){
    vec3 r=reflect(-v,n); float t=(uCeil-vP.y)/max(r.y,.02); vec2 p=vP.xz+r.xz*t;
    vec2 e=abs(mod(p-uGrid.xy+uGrid.zw*.5,uGrid.zw)-uGrid.zw*.5);
    float b=.10+.05*t;
    float m=smoothstep(uGridB.x+b,uGridB.x-b,e.x)*smoothstep(uGridB.y+b,uGridB.y-b,e.y);
    float f=.05+.75*pow(1.-max(dot(n,v),0.),3.);
    c+=uLight*vec3(.95,1.,.98)*m*f*uSurf.y*exp(-t*.07)*uGridB.z*(.7+.5*ns(q*5.));
  }
  float fg=1.-exp(-length(uEye-vP)*uFog.w);
  gl_FragColor=vec4(mix(c,uFog.rgb,fg),uAlpha*tx.a);
}`;

const UNI = ['world', 'viewProjection', 'uLight', 'uAmb', 'uEye', 'uFlashP', 'uFlashD', 'uFlash', 'uLampP', 'uLampC', 'uSurf', 'uAlpha', 'uGrid', 'uGridB', 'uCeil', 'uFog'];

function hits(b: Box, o: V3, d: V3, max: number): boolean {
  let a = 0, z = max;
  const lo = [b.x0, b.y0, b.z0], hi = [b.x1, b.y1, b.z1];
  for (let i = 0; i < 3; i++) {
    if (Math.abs(d[i]) < 1e-6) { if (o[i] < lo[i] || o[i] > hi[i]) return false; continue; }
    let t0 = (lo[i] - o[i]) / d[i], t1 = (hi[i] - o[i]) / d[i];
    if (t0 > t1) { const t = t0; t0 = t1; t1 = t; }
    if (t0 > a) a = t0;
    if (t1 < z) z = t1;
    if (a > z) return false;
  }
  return true;
}
const inside = (b: Box, p: V3): boolean => p[0] > b.x0 && p[0] < b.x1 && p[1] > b.y0 && p[1] < b.y1 && p[2] > b.z0 && p[2] < b.z1;

export class Kit {
  scene: Scene;
  tex = new Map<string, Tex>();
  groups = new Map<string, Group>();
  walls: Box[] = [];
  lamps: Lamp[] = [];
  grids: Partial<Record<Area, { ceil: number; g: [number, number, number, number]; h: [number, number, number] }>> = {};
  private occ: Box[] = [];
  private batches = new Map<string, Batch>();
  private g!: Group;
  private f = { x: 0, y: 0, z: 0, c: 1, s: 0, ry: 0 };
  constructor(scene: Scene) { this.scene = scene; }

  /** 以後の形を入れる組を選ぶ。mover は、置いた場所を原点にして動かせる */
  use(name: string, area?: Area, mover = false): Group {
    let g = this.groups.get(name);
    if (!g) {
      g = { name, area: area ?? (name as Area), node: new TransformNode(name, this.scene), light: new Color3(1, 1, 1), mats: [], mover, meshes: [] };
      this.groups.set(name, g);
    }
    return (this.g = g);
  }
  /** 部品を置く座標系。fn の中では原点が (x,y,z)、向きが ry になる */
  at(x: number, y: number, z: number, ry: number, fn: () => void): void {
    const o = this.f;
    const p = this.tp(x, y, z);
    const r = o.ry + ry;
    this.f = { x: p[0], y: p[1], z: p[2], c: Math.cos(r), s: Math.sin(r), ry: r };
    fn();
    this.f = o;
  }
  tp(x: number, y: number, z: number): V3 { const f = this.f; return [f.x + x * f.c + z * f.s, f.y + y, f.z - x * f.s + z * f.c]; }
  yaw(): number { return this.f.ry; }
  private tn(n: V3): V3 { const f = this.f; return [n[0] * f.c + n[2] * f.s, n[1], -n[0] * f.s + n[2] * f.c]; }

  grid(tex: string, nu: number, nv: number, fn: (u: number, v: number) => { p: V3; n: V3; t: [number, number] }, tint: V3 = [1, 1, 1]): void {
    const k = `${this.g.name}|${tex}`;
    let b = this.batches.get(k);
    if (!b) this.batches.set(k, (b = { pos: [], nor: [], uv: [], tint: [], idx: [] }));
    const base = b.pos.length / 3;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const q = fn(i / nu, j / nv);
      b.pos.push(...this.tp(...q.p)); b.nor.push(...this.tn(q.n)); b.uv.push(...q.t); b.tint.push(...tint);
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const a = base + j * (nu + 1) + i, c = a + nu + 1;
      b.idx.push(a, a + 1, c, a + 1, c + 1, c);
    }
  }
  /** 中心と大きさで箱を置く */
  box(tex: string, x: number, y: number, z: number, sx: number, sy: number, sz: number, o: Opt = {}): void {
    const m = this.tex.get(tex)?.m ?? 1, cell = o.cell ?? 0.5;
    const h: V3 = [sx / 2, sy / 2, sz / 2];
    const cx = Math.cos(o.rx ?? 0), snx = Math.sin(o.rx ?? 0), cz = Math.cos(o.rz ?? 0), snz = Math.sin(o.rz ?? 0);
    const rot = (p: V3): V3 => {
      const a: V3 = [p[0] * cz - p[1] * snz, p[0] * snz + p[1] * cz, p[2]];
      return [a[0], a[1] * cx - a[2] * snx, a[1] * snx + a[2] * cx];
    };
    for (const [ax, sg] of [[0, 1], [0, -1], [1, 1], [1, -1], [2, 1], [2, -1]] as const) {
      const ua = ax === 0 ? 2 : 0, va = ax === 1 ? 2 : 1;
      const nl: V3 = [0, 0, 0]; nl[ax] = sg;
      const n = rot(nl);
      const nu = Math.max(1, Math.min(60, Math.ceil((2 * h[ua]) / cell))), nv = Math.max(1, Math.min(60, Math.ceil((2 * h[va]) / cell)));
      this.grid(tex, nu, nv, (u, v) => {
        const p: V3 = [0, 0, 0]; p[ax] = sg * h[ax]; p[ua] = (u * 2 - 1) * h[ua]; p[va] = (v * 2 - 1) * h[va];
        const r = rot(p);
        return { p: [r[0] + x, r[1] + y, r[2] + z], n, t: [(p[ua] + (ua === 0 ? x : z)) / m, (p[va] + (va === 1 ? y : z)) / m] };
      }, o.tint);
    }
    const big = [sx, sy, sz].filter((v) => v > 0.35).length >= 2;
    if (o.solid || (o.occ ?? big)) {
      const c = [this.tp(x - h[0], y - h[1], z - h[2]), this.tp(x + h[0], y + h[1], z + h[2]), this.tp(x - h[0], y, z + h[2]), this.tp(x + h[0], y, z - h[2])];
      const xs = c.map((p) => p[0]), ys = c.map((p) => p[1]), zs = c.map((p) => p[2]);
      const b: Box = { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys), z0: Math.min(...zs), z1: Math.max(...zs) };
      if (o.solid) this.walls.push(b);
      if ((o.occ ?? big) && !this.g.mover && !o.rx && !o.rz) this.occ.push(b);
    }
  }
  /** 両端の座標で箱を置く（床・壁用） */
  span(tex: string, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, o: Opt = {}): void {
    this.box(tex, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, x1 - x0, y1 - y0, z1 - z0, o);
  }
  block(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number): void { this.walls.push({ x0, x1, y0, y1, z0, z1 }); }
  /** 円柱・円すい。axis の向きに長さ len */
  cyl(tex: string, x: number, y: number, z: number, r0: number, r1: number, len: number, axis: 'x' | 'y' | 'z' = 'y', o: { tint?: V3; seg?: number; caps?: boolean; sq?: number } = {}): void {
    const seg = o.seg ?? 14, m = this.tex.get(tex)?.m ?? 1, sq = o.sq ?? 1;
    const map = (a: number, b: number, h: number): V3 => (axis === 'y' ? [a, h, b * sq] : axis === 'x' ? [h, a, b] : [a, b, h]);
    const add = (p: V3): V3 => [p[0] + x, p[1] + y, p[2] + z];
    this.grid(tex, seg, Math.max(1, Math.min(24, Math.ceil(len / 0.6))), (u, v) => {
      const a = u * Math.PI * 2, r = r0 + (r1 - r0) * v;
      return { p: add(map(Math.cos(a) * r, Math.sin(a) * r, (v - 0.5) * len)), n: map(Math.cos(a), Math.sin(a), 0), t: [(u * Math.PI * 2 * Math.max(r0, r1)) / m, (v * len) / m] };
    }, o.tint);
    if (o.caps !== false) for (const s of [-1, 1]) {
      const r = s < 0 ? r0 : r1;
      if (r < 0.01) continue;
      this.grid(tex, seg, 1, (u, v) => {
        const a = u * Math.PI * 2;
        return { p: add(map(Math.cos(a) * r * v, Math.sin(a) * r * v, (s * len) / 2)), n: map(0, 0, s), t: [(Math.cos(a) * r * v) / m, (Math.sin(a) * r * v) / m] };
      }, o.tint);
    }
  }
  /** 2 点を結ぶ細い棒（手すり・ロープ・配管） */
  rod(tex: string, a: V3, b: V3, r: number, tint?: V3, seg = 6): void {
    const d = Vector3.FromArray(b).subtract(Vector3.FromArray(a)); const len = d.length(); d.normalize();
    const s = Vector3.Cross(d, Math.abs(d.y) > 0.9 ? Vector3.Right() : Vector3.Up()).normalize(), t = Vector3.Cross(d, s);
    this.grid(tex, seg, Math.max(1, Math.ceil(len / 0.8)), (u, v) => {
      const w = u * Math.PI * 2, c = Math.cos(w), e = Math.sin(w);
      const n: V3 = [s.x * c + t.x * e, s.y * c + t.y * e, s.z * c + t.z * e];
      return { p: [a[0] + d.x * len * v + n[0] * r, a[1] + d.y * len * v + n[1] * r, a[2] + d.z * len * v + n[2] * r], n, t: [u, v * len] };
    }, tint);
  }
  /** 球（つぶせる） */
  ball(tex: string, x: number, y: number, z: number, rx: number, ry: number, rz: number, tint?: V3, seg = 12): void {
    this.grid(tex, seg, 8, (u, v) => {
      const a = u * Math.PI * 2, b = (v - 0.5) * Math.PI;
      const n: V3 = [Math.cos(a) * Math.cos(b), Math.sin(b), Math.sin(a) * Math.cos(b)];
      return { p: [x + n[0] * rx, y + n[1] * ry, z + n[2] * rz], n, t: [u, v] };
    }, tint);
  }
  /** 絵を貼った板。ry の向き（0 = +z）を向く */
  panel(tex: string, x: number, y: number, z: number, w: number, h: number, ry: number, tint?: V3): void {
    const n: V3 = [Math.sin(ry), 0, Math.cos(ry)];
    this.grid(tex, Math.ceil(w / 0.5), Math.ceil(h / 0.5), (u, v) => ({ p: [x - n[2] * (u - 0.5) * w, y + (v - 0.5) * h, z + n[0] * (u - 0.5) * w], n, t: [u, v] }), tint);
  }
  /** ひだのある布。x 方向に広がり、+z を向く */
  cloth(tex: string, x0: number, x1: number, y0: number, y1: number, z: number, folds: number, tint?: V3): void {
    const w = x1 - x0;
    this.grid(tex, folds * 8, 5, (u, v) => {
      const a = u * folds * Math.PI * 2, d = 0.028 * (1.25 - v * 0.5);
      const g = Math.cos(a) * d * folds * Math.PI * 2 / Math.max(w, 0.4);
      const l = Math.hypot(1, g);
      return { p: [x0 + u * w, y0 + v * (y1 - y0), z + Math.sin(a) * d + Math.sin(u * 5 + 1) * 0.012], n: [-g / l, 0, 1 / l], t: [u * 2.4, v * 1.2] };
    }, tint);
  }
  lamp(x: number, y: number, z: number, c: V3, i: number, r: number): void { this.lamps.push({ p: this.tp(x, y, z), c, i, r, area: this.g.area }); }

  /** その場所の明るさ（動く物用） */
  lightAt(p: Vector3): Color3 {
    const c = new Color3(0.02, 0.022, 0.026);
    for (const l of this.lamps) {
      const d = Math.hypot(l.p[0] - p.x, l.p[1] - p.y, l.p[2] - p.z);
      if (d > l.r || Math.abs(l.p[1] - p.y) > 4) continue;
      const k = (l.i * 0.62 / (1 + d * d)) * (1 - (d / l.r) ** 2) ** 2;
      c.r += l.c[0] * k; c.g += l.c[1] * k; c.b += l.c[2] * k;
    }
    return c;
  }
  /** 光線が壁に当たるか */
  blocked(a: V3, b: V3): boolean {
    const d: V3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    return this.occ.some((o) => hits(o, a, d, 1));
  }

  bake(amb: Record<Area, V3>): void {
    const near = this.lamps.map((l) => this.occ.filter((b) => {
      const dx = Math.max(b.x0 - l.p[0], 0, l.p[0] - b.x1), dy = Math.max(b.y0 - l.p[1], 0, l.p[1] - b.y1), dz = Math.max(b.z0 - l.p[2], 0, l.p[2] - b.z1);
      return dx * dx + dy * dy + dz * dz < l.r * l.r && !inside(b, l.p);
    }));
    const cells = new Map<number, Box[]>();
    const key = (x: number, y: number, z: number): number => (Math.floor(x / 2) + 50) * 40000 + (Math.floor(y / 2) + 50) * 200 + Math.floor(z / 2) + 100;
    for (const b of this.occ) for (let x = Math.floor((b.x0 - 1) / 2) * 2; x <= b.x1 + 1; x += 2) for (let y = Math.floor((b.y0 - 1) / 2) * 2; y <= b.y1 + 1; y += 2) for (let z = Math.floor((b.z0 - 1) / 2) * 2; z <= b.z1 + 1; z += 2) {
      const k = key(x, y, z); const c = cells.get(k); if (c) c.push(b); else cells.set(k, [b]);
    }
    const rays: V3[] = [[0, 0.8, 0], [0.75, 0.3, 0], [-0.75, 0.3, 0], [0, 0.3, 0.75], [0, 0.3, -0.75], [0, -0.8, 0]];
    for (const [k, b] of this.batches) {
      const [gn, tn] = k.split('|'); const g = this.groups.get(gn)!; const tex = this.tex.get(tn);
      if (!tex) throw new Error(`テクスチャがない: ${tn}`);
      const n = b.pos.length / 3, col = new Float32Array(n * 4);
      for (let i = 0; i < n; i++) {
        const nx = b.nor[i * 3], ny = b.nor[i * 3 + 1], nz = b.nor[i * 3 + 2];
        let r: number, gr: number, bl: number;
        if (g.mover) r = gr = bl = 0.62 + 0.38 * ny + 0.12 * nx;
        else if (tex.emis > 0) r = gr = bl = 1;
        else {
          const p: V3 = [b.pos[i * 3] + nx * 0.05, b.pos[i * 3 + 1] + ny * 0.05, b.pos[i * 3 + 2] + nz * 0.05];
          const c = cells.get(key(...p)) ?? [];
          let open = 0, cnt = 0;
          for (const a of rays) {
            if (a[0] * nx + a[1] * ny + a[2] * nz < -0.05) continue;
            cnt++;
            if (!c.some((o) => hits(o, p, a, 1))) open++;
          }
          const ao = 0.35 + 0.65 * (cnt ? open / cnt : 1), am = amb[g.area].map((v) => v * (ny < -0.5 ? 1.7 : 1));
          r = am[0] * ao; gr = am[1] * ao; bl = am[2] * ao;
          for (let j = 0; j < this.lamps.length; j++) {
            const l = this.lamps[j];
            const dx = l.p[0] - p[0], dy = l.p[1] - p[1], dz = l.p[2] - p[2], d2 = dx * dx + dy * dy + dz * dz;
            if (d2 > l.r * l.r) continue;
            const d = Math.sqrt(d2), nl = (dx * nx + dy * ny + dz * nz) / d;
            if (nl <= 0) continue;
            const v: V3 = [dx, dy, dz];
            if (near[j].some((o) => !inside(o, p) && hits(o, p, v, 0.985))) continue;
            const e = (l.i * nl / (1 + d2)) * (1 - d2 / (l.r * l.r)) ** 2;
            r += l.c[0] * e; gr += l.c[1] * e; bl += l.c[2] * e;
          }
        }
        col[i * 4] = r; col[i * 4 + 1] = gr; col[i * 4 + 2] = bl; col[i * 4 + 3] = 1;
      }
      const vd = new VertexData(); vd.positions = b.pos; vd.normals = b.nor; vd.uvs = b.uv; vd.indices = b.idx; vd.colors = col;
      const mesh = new Mesh(k, this.scene); vd.applyToMesh(mesh); mesh.setVerticesData('tint', b.tint, false, 3);
      mesh.hasVertexAlpha = false; mesh.isPickable = false; mesh.parent = g.node;
      const mat = new ShaderMaterial(k, this.scene, 'ship', { attributes: ['position', 'normal', 'uv', 'color', 'tint'], uniforms: UNI, samplers: ['tex'], needAlphaBlending: tex.alpha !== undefined });
      mat.backFaceCulling = false;
      mat.setTexture('tex', tex.t);
      const gd = this.grids[g.area];
      mat.setVector2('uSurf', { x: tex.emis, y: gd ? tex.gloss : 0 } as never);
      mat.setFloat('uAlpha', tex.alpha ?? 1);
      mat.setFloat('uCeil', gd?.ceil ?? 0);
      mat.setVector4('uGrid', gd ? new Vector4(...gd.g) : new Vector4(0, 0, 1, 1));
      mat.setVector4('uGridB', gd ? new Vector4(...gd.h, 0) : new Vector4(0, 0, 0, 0));
      mesh.material = mat; g.mats.push(mat); g.meshes.push(mesh);
      if (!g.mover) mesh.freezeWorldMatrix();
    }
    this.batches.clear();
  }
}
