import { Engine } from '@babylonjs/core/Engines/engine';
import { Scene } from '@babylonjs/core/scene';
import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Color4 } from '@babylonjs/core/Maths/math.color';
import { DefaultRenderingPipeline } from '@babylonjs/core/PostProcesses/RenderPipeline/Pipelines/defaultRenderingPipeline';
import { ImageProcessingConfiguration } from '@babylonjs/core/Materials/imageProcessingConfiguration';
import { PostProcess } from '@babylonjs/core/PostProcesses/postProcess';
import { ShaderStore } from '@babylonjs/core/Engines/shaderStore';
import { Kit } from './world/kit.ts';
import { makeTextures } from './world/textures.ts';
import { buildShip } from './world/ship.ts';
import { Sea } from './world/sea.ts';
import { Ui } from './ui.ts';
import { Sound } from './audio.ts';
import { World } from './game/world.ts';
import { Passenger, buildPassenger } from './game/passenger.ts';
import { Game, buildItems } from './game/game.ts';

ShaderStore.ShadersStore['finFragmentShader'] = `precision highp float; varying vec2 vUV; uniform sampler2D textureSampler; uniform float uT; uniform float uHush; uniform float uFear;
float h(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
void main(){ vec2 q=vUV-.5; float r=dot(q,q); float ab=.0012+uHush*.003+uFear*.012; vec3 c=vec3(texture2D(textureSampler,vUV-q*ab).r,texture2D(textureSampler,vUV).g,texture2D(textureSampler,vUV+q*ab).b);
  float l=dot(c,vec3(.3,.59,.11)); c=mix(c,vec3(l)*vec3(.92,1.,1.04),uHush*.55);
  c*=1.-r*(.55+uHush*1.1+uFear); c+=(h(vUV+fract(uT))-.5)*(.026+uHush*.035); gl_FragColor=vec4(c,1.); }`;

const canvas = document.getElementById('view') as HTMLCanvasElement;
const engine = new Engine(canvas, false, { stencil: false, powerPreference: 'high-performance' });
if (window.devicePixelRatio > 1) engine.setHardwareScalingLevel(1 / Math.min(window.devicePixelRatio, 1.5));
const scene = new Scene(engine);
scene.clearColor = new Color4(0, 0, 0, 1); scene.skipPointerMovePicking = true; scene.autoClear = true;
const cam = new FreeCamera('eye', new Vector3(0, 1.6, 0), scene);
cam.minZ = 0.035; cam.maxZ = 1200; cam.fov = 1.12; cam.inputs.clear();

const kit = new Kit(scene);
makeTextures(kit, scene);
const ship = buildShip(kit);
const items = buildItems(kit, ship);
const pax = buildPassenger(kit);
kit.bake({ cabin: [0.085, 0.085, 0.09], engine: [0.11, 0.09, 0.065], lobby: [0.36, 0.38, 0.36], dining: [0.24, 0.23, 0.2], deck: [0.014, 0.018, 0.024], bridge: [0.03, 0.032, 0.04] });
const sea = new Sea(scene);

const pipe = new DefaultRenderingPipeline('pipe', true, scene, [cam]);
pipe.samples = 4; pipe.fxaaEnabled = true; pipe.bloomEnabled = true; pipe.bloomThreshold = 0.85; pipe.bloomWeight = 0.35; pipe.bloomKernel = 72; pipe.bloomScale = 0.5;
pipe.imageProcessing.toneMappingEnabled = true; pipe.imageProcessing.toneMappingType = ImageProcessingConfiguration.TONEMAPPING_ACES; pipe.imageProcessing.exposure = 1.25; pipe.imageProcessing.contrast = 1.12;
const fin = new PostProcess('fin', 'fin', ['uT', 'uHush', 'uFear'], null, 1, cam);

const ui = new Ui();
const world = new World(kit, ship);
const game = new Game({ engine, scene, cam, kit, ship, items, world, ui, sea, sound: new Sound(), pax: new Passenger(world, ship, pax), canvas });
fin.onApply = (e) => { e.setFloat('uT', game.time % 10); e.setFloat('uHush', game.hush); e.setFloat('uFear', game.fear); };
scene.onBeforeRenderObservable.add(() => { game.frame(Math.min(0.05, engine.getDeltaTime() / 1000)); pipe.imageProcessing.exposure = 1.25 * ui.settings.bright; });
engine.runRenderLoop(() => scene.render());
window.addEventListener('resize', () => engine.resize());
if (import.meta.env.DEV) (window as unknown as { game: Game }).game = game;
game.title();
