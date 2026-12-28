/** 夜の海と空。船が揺れる代わりに、海と空の方を傾ける */
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { CreateGround } from '@babylonjs/core/Meshes/Builders/groundBuilder';
import { CreateSphere } from '@babylonjs/core/Meshes/Builders/sphereBuilder';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial';
import { ShaderStore } from '@babylonjs/core/Engines/shaderStore';
import type { Scene } from '@babylonjs/core/scene';
import type { Vector3 } from '@babylonjs/core/Maths/math.vector';

const NOISE = `
float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
float ns(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
vec3 sky(vec3 d,float dawn){ float y=max(d.y,0.);
  vec3 n=mix(vec3(.013,.017,.024),vec3(.002,.004,.009),pow(y,.45));
  vec3 m=mix(vec3(1.1,.55,.30),vec3(.16,.27,.46),pow(y,.42)); return mix(n,m,dawn); }`;
ShaderStore.ShadersStore['seaVertexShader'] = `precision highp float; attribute vec3 position; uniform mat4 world; uniform mat4 viewProjection; varying vec3 vP; varying vec3 vL; void main(){ vec4 w=world*vec4(position,1.); vP=w.xyz; vL=position; gl_Position=viewProjection*w; }`;
ShaderStore.ShadersStore['seaFragmentShader'] = `precision highp float; varying vec3 vP; varying vec3 vL; uniform vec3 uEye; uniform float uT; uniform float uDawn; uniform float uLit; ${NOISE}
float hg(vec2 p){ return ns(p*.12+vec2(0.,uT*.35))*1.7+ns(p*.4+vec2(uT*.2,uT*.6))*.6+ns(p*1.3+vec2(-uT*.4,uT))*.2; }
void main(){ vec2 p=vL.xz+vec2(0.,uT*7.5); float e=.25; float a=hg(p); vec3 n=normalize(vec3(a-hg(p+vec2(e,0.)),e*1.5,a-hg(p+vec2(0.,e))));
  vec3 v=normalize(uEye-vP); float d=length(uEye-vP); n=normalize(mix(n,vec3(0.,1.,0.),clamp(d/260.,0.,.85)));
  float f=.03+.97*pow(1.-max(dot(n,v),0.),5.);
  vec3 r=reflect(-v,n); r.y=abs(r.y);
  vec3 c=mix(vec3(.003,.008,.011),vec3(.03,.08,.10),uDawn)+sky(r,uDawn)*f;
  float hull=abs(vL.x)-9.6; if(vL.z>27.) hull=abs(vL.x)-9.6*(1.-(vL.z-27.)/11.);
  float w=smoothstep(6.,0.,hull)*step(-45.,vL.z)*step(vL.z,38.)+smoothstep(9.,0.,abs(vL.x)-3.)*step(vL.z,-40.)*.6;
  float foam=smoothstep(.52,.8,ns(p*vec2(1.6,.35))*.6+ns(p*3.1)*.4+w*.22)*w;
  c+=foam*(vec3(.16,.15,.12)*uLit+vec3(.5)*uDawn);
  c=mix(c,sky(normalize(-v*vec3(1.,0.,1.)),uDawn),1.-exp(-d*.006));
  gl_FragColor=vec4(c,1.); }`;
ShaderStore.ShadersStore['skyVertexShader'] = `precision highp float; attribute vec3 position; uniform mat4 world; uniform mat4 viewProjection; varying vec3 vD; void main(){ vD=position; gl_Position=viewProjection*world*vec4(position,1.); }`;
ShaderStore.ShadersStore['skyFragmentShader'] = `precision highp float; varying vec3 vD; uniform float uDawn; uniform float uT; ${NOISE}
void main(){ vec3 d=normalize(vD); vec3 c=sky(d,uDawn);
  vec2 q=vec2(atan(d.x,d.z)*90.,d.y*110.); vec2 i=floor(q); float s=h(i); float st=step(.988,s)*smoothstep(.35,.0,length(fract(q)-.5));
  c+=st*.45*(1.-uDawn)*smoothstep(.05,.4,d.y)*(.4+.6*ns(d.xz*3.+uT*.01));
  float a=atan(d.x,d.z)*140.+uT*.08; float g=h(vec2(floor(a),3.)); float sh=step(.86,g)*smoothstep(.4,.0,abs(fract(a)-.5))*smoothstep(.0035,.0,abs(d.y-.008-g*.004))*step(.3,ns(vec2(a*.03,1.)));
  c+=sh*vec3(1.,.7,.35)*.8*step(0.,d.x)*(1.-uDawn*.8);
  if(uDawn>.0){ float m=.035*ns(vec2(atan(d.x,d.z)*5.,2.))+.02*ns(vec2(atan(d.x,d.z)*19.,2.)); c=mix(c,vec3(.10,.11,.16),uDawn*step(d.y,m)*smoothstep(-.2,.4,d.z)); c+=uDawn*vec3(1.6,.8,.4)*pow(max(dot(d,normalize(vec3(.35,.09,1.))),0.),90.); }
  c+=(h(gl_FragCoord.xy)-.5)*.003; gl_FragColor=vec4(c,1.); }`;

export class Sea {
  root: TransformNode; private mats: ShaderMaterial[]; private meshes: Mesh[];
  constructor(scene: Scene) {
    this.root = new TransformNode('sea', scene);
    const g = CreateGround('seaPlane', { width: 1600, height: 1600, subdivisions: 2 }, scene); g.position.y = -5.5;
    const s = CreateSphere('sky', { diameter: 1500, segments: 24 }, scene);
    const mk = (n: string): ShaderMaterial => { const m = new ShaderMaterial(n, scene, n, { attributes: ['position'], uniforms: ['world', 'viewProjection', 'uEye', 'uT', 'uDawn', 'uLit'] }); m.backFaceCulling = false; return m; };
    this.mats = [mk('sea'), mk('sky')]; g.material = this.mats[0]; s.material = this.mats[1];
    g.parent = s.parent = this.root; g.isPickable = s.isPickable = false; this.meshes = [g, s];
  }
  update(eye: Vector3, t: number, dawn: number, roll: number, pitch: number, show: boolean): void {
    for (const m of this.meshes) m.setEnabled(show);
    this.root.rotation.set(pitch, 0, roll);
    for (const m of this.mats) { m.setVector3('uEye', eye); m.setFloat('uT', t); m.setFloat('uDawn', dawn); m.setFloat('uLit', 1); }
  }
}
