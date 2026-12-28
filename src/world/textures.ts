/** 絵はすべてその場で描く（外部の素材を使わない） */
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import type { Scene } from '@babylonjs/core/scene';
import type { Kit } from './kit.ts';

type Ctx = CanvasRenderingContext2D;
let seed = 7;
export const rnd = (): number => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const FONT = '"Yu Gothic UI","Yu Gothic","Meiryo",sans-serif';

function speck(c: Ctx, w: number, h: number, n: number, cols: string[], s0: number, s1: number, a = 0.5): void {
  for (let i = 0; i < n; i++) {
    c.globalAlpha = a * rnd(); c.fillStyle = cols[Math.floor(rnd() * cols.length)];
    const s = s0 + rnd() * (s1 - s0); c.fillRect(rnd() * w, rnd() * h, s, s * (0.5 + rnd()));
  }
  c.globalAlpha = 1;
}
function rust(c: Ctx, w: number, h: number, n: number): void {
  for (let i = 0; i < n; i++) {
    const x = rnd() * w, y = rnd() * h, l = 20 + rnd() * 110, t = 1 + rnd() * 5;
    const g = c.createLinearGradient(0, y, 0, y - l); // 上下が逆の絵なので、y の小さい方へ垂らす
    g.addColorStop(0, 'rgba(120,58,22,.55)'); g.addColorStop(1, 'rgba(120,58,22,0)');
    c.fillStyle = g; c.fillRect(x, y - l, t, l);
    c.fillStyle = 'rgba(92,42,18,.6)'; c.beginPath(); c.arc(x + t / 2, y, 1.5 + rnd() * 4, 0, 7); c.fill();
  }
}

export function makeTextures(kit: Kit, scene: Scene): void {
  const add = (name: string, w: number, h: number, o: { m?: number; emis?: number; gloss?: number; alpha?: number }, draw: (c: Ctx, w: number, h: number) => void): void => {
    const t = new DynamicTexture(name, { width: w, height: h }, scene, true);
    t.anisotropicFilteringLevel = 8; t.wrapU = t.wrapV = Texture.WRAP_ADDRESSMODE;
    const c = t.getContext() as unknown as Ctx;
    draw(c, w, h); t.update(true);
    kit.tex.set(name, { t, m: o.m ?? 1, emis: o.emis ?? 0, gloss: o.gloss ?? 0, alpha: o.alpha });
  };
  const fill = (c: Ctx, s: string): void => { c.fillStyle = s; c.fillRect(0, 0, 4096, 4096); };

  add('plain', 64, 64, {}, (c) => fill(c, '#ffffff'));
  add('lino', 512, 512, { m: 1.8, gloss: 1 }, (c, w, h) => {
    fill(c, '#a9ac9f'); speck(c, w, h, 9000, ['#7d8176', '#d2d3c8', '#8f9186', '#6c7a78'], 1, 4, 0.7);
    c.strokeStyle = 'rgba(50,55,50,.55)'; c.lineWidth = 1.5;
    for (const p of [0, 256]) { c.strokeRect(p, -9, 256, 600); c.strokeRect(-9, p, 600, 256); }
    c.strokeStyle = 'rgba(40,40,40,.16)'; for (let i = 0; i < 26; i++) { c.beginPath(); const x = rnd() * w, y = rnd() * h; c.moveTo(x, y); c.quadraticCurveTo(x + 30, y + 10, x + rnd() * 90 - 45, y + rnd() * 60); c.stroke(); }
  });
  add('carpet', 512, 512, { m: 1.6 }, (c, w, h) => {
    fill(c, '#26415a'); c.fillStyle = '#35587a';
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { c.save(); c.translate(x * 64 + (y % 2) * 32 + 16, y * 64 + 32); c.rotate(0.78); c.fillRect(-9, -9, 18, 18); c.fillStyle = '#8c7a4c'; c.fillRect(-3, -3, 6, 6); c.restore(); c.fillStyle = '#35587a'; }
    speck(c, w, h, 16000, ['#0f1f30', '#5d7d98', '#1a2f45'], 1, 2.5, 0.6);
  });
  add('redcarpet', 512, 512, { m: 1.6 }, (c, w, h) => { fill(c, '#6d2a2c'); speck(c, w, h, 18000, ['#3a1012', '#99484a', '#54191c'], 1, 2.5, 0.6); });
  add('wall', 512, 512, { m: 2.4 }, (c, w, h) => {
    fill(c, '#cfc8b2'); speck(c, w, h, 5000, ['#b8b098', '#ded8c6'], 1, 3, 0.35);
    c.fillStyle = 'rgba(90,80,60,.5)'; c.fillRect(0, 0, 2, h); c.fillRect(256, 0, 2, h);
    c.fillStyle = 'rgba(80,72,56,.8)'; for (const x of [10, 246, 266, 502]) for (let y = 20; y < h; y += 80) { c.beginPath(); c.arc(x, y, 2.4, 0, 7); c.fill(); }
  });
  add('wood', 512, 512, { m: 1.4 }, (c, w, h) => {
    fill(c, '#7a5230');
    for (let i = 0; i < 260; i++) { c.globalAlpha = 0.12 + rnd() * 0.2; c.strokeStyle = rnd() > 0.5 ? '#472a14' : '#a5764a'; c.lineWidth = 0.6 + rnd() * 2; const y = rnd() * h; c.beginPath(); c.moveTo(0, y); c.bezierCurveTo(170, y + rnd() * 16 - 8, 340, y + rnd() * 16 - 8, w, y); c.stroke(); }
    c.globalAlpha = 1;
  });
  add('ceil', 512, 512, { m: 1.8 }, (c, w, h) => { fill(c, '#c9c9c0'); speck(c, w, h, 5000, ['#8d8d84', '#e6e6de'], 1, 2.4, 0.5); c.strokeStyle = 'rgba(60,60,56,.6)'; c.lineWidth = 3; c.strokeRect(0, 0, w, h); });
  add('white', 512, 512, { m: 2.5 }, (c, w, h) => {
    fill(c, '#c4c8c4'); speck(c, w, h, 4000, ['#a2a8a4', '#dfe2de'], 1, 5, 0.3); rust(c, w, h, 8);
    c.strokeStyle = 'rgba(70,80,80,.4)'; c.lineWidth = 3; c.strokeRect(0, 0, w, h); c.beginPath(); c.moveTo(0, 256); c.lineTo(w, 256); c.stroke();
  });
  add('deck', 512, 512, { m: 2 }, (c, w, h) => { fill(c, '#2f5a48'); speck(c, w, h, 14000, ['#1c3a2e', '#4a7a64', '#6b4a30', '#8a5a36'], 1, 4, 0.6); rust(c, w, h, 12); });
  add('steel', 512, 512, { m: 1.2 }, (c, w, h) => { fill(c, '#7f8788'); speck(c, w, h, 9000, ['#4b5254', '#a9b0b0', '#6b4a34'], 1, 4, 0.45); rust(c, w, h, 14); });
  add('plate', 512, 512, { m: 0.8 }, (c, w, h) => {
    fill(c, '#5a5f60'); c.lineCap = 'round'; c.lineWidth = 9;
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { c.save(); c.translate(x * 64 + 32, y * 64 + 32); c.rotate((x + y) % 2 ? 0.78 : -0.78); c.strokeStyle = '#2c3031'; c.beginPath(); c.moveTo(-15, 3); c.lineTo(15, 3); c.stroke(); c.strokeStyle = '#90989a'; c.beginPath(); c.moveTo(-15, 0); c.lineTo(15, 0); c.stroke(); c.restore(); }
    speck(c, w, h, 5000, ['#1f2324', '#6b4a34'], 1, 5, 0.5);
  });
  add('machine', 512, 512, { m: 1.4 }, (c, w, h) => { fill(c, '#6f8f80'); speck(c, w, h, 6000, ['#3c5448', '#8fb0a0', '#2a2a22'], 1, 5, 0.4); for (let i = 0; i < 16; i++) { c.globalAlpha = 0.1; c.fillStyle = '#15120c'; c.beginPath(); c.ellipse(rnd() * w, rnd() * h, 6 + rnd() * 34, 4 + rnd() * 12, 0, 0, 7); c.fill(); } c.globalAlpha = 1; });
  add('curtain', 256, 256, { m: 1 }, (c, w, h) => { fill(c, '#b08a4a'); for (let x = 0; x < w; x += 2) { c.fillStyle = `rgba(60,34,10,${0.05 + rnd() * 0.16})`; c.fillRect(x, 0, 1, h); } for (let y = 0; y < h; y += 2) { c.fillStyle = `rgba(255,230,170,${rnd() * 0.12})`; c.fillRect(0, y, w, 1); } });
  add('sheet', 256, 256, { m: 1 }, (c, w, h) => { fill(c, '#cfd0c8'); for (let i = 0; i < 60; i++) { c.strokeStyle = `rgba(90,95,100,${rnd() * 0.25})`; c.lineWidth = 1 + rnd() * 4; c.beginPath(); c.moveTo(rnd() * w, rnd() * h); c.lineTo(rnd() * w, rnd() * h); c.stroke(); } });
  add('blanket', 256, 256, { m: 0.6 }, (c, w, h) => { fill(c, '#7b3d2c'); for (let i = 0; i < w; i += 32) { c.fillStyle = 'rgba(30,12,8,.35)'; c.fillRect(i, 0, 12, h); c.fillRect(0, i, w, 12); } speck(c, w, h, 5000, ['#a9604a', '#401a10'], 1, 2, 0.5); });
  add('clean', 256, 256, { m: 1.5 }, (c, w, h) => { fill(c, '#c9ccc8'); speck(c, w, h, 900, ['#a8aeaa', '#e2e4e0'], 1, 3, 0.25); });
  add('vinyl', 256, 256, { m: 1 }, (c, w, h) => { fill(c, '#ffffff'); speck(c, w, h, 2600, ['#a0a0a0', '#dddddd'], 1, 2, 0.4); });
  add('rope', 128, 128, { m: 0.3 }, (c, w, h) => { fill(c, '#a89468'); c.lineWidth = 7; for (let i = -128; i < 256; i += 18) { c.strokeStyle = '#6e5c38'; c.beginPath(); c.moveTo(i, 0); c.lineTo(i + 60, h); c.stroke(); } speck(c, w, h, 600, ['#d8c69a', '#4a3c20'], 1, 2, 0.5); });
  add('cloth', 256, 256, { m: 0.5 }, (c, w, h) => { fill(c, '#ffffff'); for (let y = 0; y < h; y += 3) { c.fillStyle = `rgba(0,0,0,${0.12 + rnd() * 0.3})`; c.fillRect(0, y, w, 1); } speck(c, w, h, 3000, ['#777777', '#cccccc'], 1, 3, 0.4); });
  add('glass', 32, 32, { alpha: 0.32 }, (c) => fill(c, '#223038'));
  add('wet', 128, 128, { alpha: 0.5 }, (c, w, h) => { c.clearRect(0, 0, w, h); c.fillStyle = '#10181a'; c.beginPath(); c.ellipse(64, 78, 22, 32, 0, 0, 7); c.ellipse(64, 26, 15, 18, 0, 0, 7); c.fill(); });
  add('lamp', 32, 32, { emis: 2.6 }, (c) => fill(c, '#f2fbf6'));
  add('warm', 32, 32, { emis: 3 }, (c) => fill(c, '#ffcf8a'));
  add('sodium', 32, 32, { emis: 4 }, (c) => fill(c, '#ffb050'));
  add('red', 32, 32, { emis: 2.4 }, (c) => fill(c, '#ff3a20'));
  add('green', 32, 32, { emis: 1.6 }, (c) => fill(c, '#48e07a'));
  add('dark', 32, 32, {}, (c) => fill(c, '#121617'));

  // 看板・画面
  const sign = (name: string, w: number, h: number, bg: string, fg: string, lines: string[], size: number, emis = 0): void => add(name, w, h, { emis }, (c) => {
    fill(c, bg); c.strokeStyle = fg; c.lineWidth = 4; c.strokeRect(8, 8, w - 16, h - 16); c.fillStyle = fg; c.textAlign = 'center'; c.textBaseline = 'middle';
    lines.forEach((t, i) => { c.font = `bold ${size * (i ? 0.55 : 1)}px ${FONT}`; c.fillText(t, w / 2, h / 2 + (i - (lines.length - 1) / 2) * size * 1.05, w - 40); });
  });
  sign('s-lobby', 512, 160, '#0d5a3c', '#eafff2', ['↑ 4階 ロビー', '案内所・売店・食堂'], 60, 1.3);
  sign('s-cabin', 512, 160, '#123c66', '#eaf4ff', ['↓ 3階 二等寝台', '1番 〜 48番'], 58, 1.3);
  sign('s-deck', 512, 160, '#1c1c1c', '#ffd94a', ['前部甲板', '夜間は出ないでください'], 58, 0);
  sign('s-dining', 512, 128, '#7a2a1c', '#fff0d8', ['オートレストラン'], 58, 1.2);
  sign('s-info', 512, 128, '#123c66', '#ffffff', ['案 内 所'], 70, 1.3);
  sign('s-crew', 512, 200, '#e6e2d4', '#b01c14', ['関係者以外', '立入禁止'], 74, 0);
  sign('s-silent', 512, 240, '#e6e2d4', '#22303a', ['お静かに', '寝台では、ほかのお客様が', 'お休みです'], 60, 0);
  sign('s-shop', 512, 128, '#d8a018', '#3a1a08', ['売店  本日は終了しました'], 40, 0);
  sign('s-bridge', 512, 128, '#1c1c1c', '#ffffff', ['船橋 ↑'], 64, 0);
  sign('s-booth', 512, 200, '#1a5ab0', '#ffffff', ['証明写真', '3分仕上げ'], 80, 1.5);
  sign('s-game', 512, 128, '#2a1450', '#ff8af0', ['ゲームコーナー'], 58, 1.4);
  sign('s-comp', 512, 200, '#e0b020', '#201808', ['空気圧縮機', '汽笛・始動用'], 70, 0);
  sign('s-aux', 512, 200, '#e0b020', '#201808', ['2号補機', '始動盤'], 74, 0);
  sign('s-name', 1024, 160, '#c4c8c4', '#16283a', ['第八しらなみ丸'], 110, 0);
  for (let i = 1; i <= 48; i++) add(`n${i}`, 96, 64, {}, (c, w, h) => { fill(c, '#e8e4d4'); c.fillStyle = '#1a2c40'; c.font = `bold 46px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(String(i), w / 2, h / 2 + 3); });
  const vend = (name: string, bg: string, title: string, cols: string[]): void => add(name, 384, 720, { emis: 1.7 }, (c, w) => {
    fill(c, bg); c.fillStyle = '#f4f8f4'; c.fillRect(24, 70, w - 48, 390);
    c.fillStyle = '#fff'; c.font = `bold 40px ${FONT}`; c.textAlign = 'center'; c.fillText(title, w / 2, 50);
    for (let r = 0; r < 3; r++) for (let i = 0; i < 6; i++) {
      const x = 40 + i * 52, y = 84 + r * 126; c.fillStyle = cols[Math.floor(rnd() * cols.length)];
      c.beginPath(); c.roundRect(x, y + 8, 38, 78, 8); c.fill(); c.fillStyle = 'rgba(255,255,255,.75)'; c.fillRect(x + 6, y + 34, 26, 22);
      c.fillStyle = '#c22'; c.fillRect(x, y + 94, 38, 11);
    }
    c.fillStyle = '#20262a'; c.fillRect(24, 480, w - 48, 60); c.fillStyle = '#ff5a3a'; c.font = '30px monospace'; c.fillText('100', w - 90, 520);
    c.fillStyle = '#101416'; c.fillRect(40, 590, w - 80, 86);
  });
  vend('v-tea', '#1f7a4a', 'お茶・水', ['#2f8a4a', '#d8c070', '#7ab8e0', '#8a5a2a']);
  vend('v-cola', '#b01c20', 'つめた〜い', ['#c02020', '#20262a', '#e0a020', '#3070c0']);
  vend('v-beer', '#22409a', '酒類 23時まで', ['#d8b040', '#d0d4d8', '#22409a']);
  vend('v-noodle', '#c8641c', 'カップめん', ['#d82a1c', '#f0d070', '#e8e4da', '#2a7a4a']);
  const cab = (name: string, bg: string, draw: (c: Ctx) => void): void => add(name, 256, 200, { emis: 1.8 }, (c) => { fill(c, bg); draw(c); });
  cab('g-ship', '#04061a', (c) => { c.fillStyle = '#fff'; for (let i = 0; i < 50; i++) c.fillRect(rnd() * 256, rnd() * 200, 2, 2); c.fillStyle = '#4af08a'; for (let i = 0; i < 6; i++) c.fillRect(30 + i * 34, 40, 20, 12); c.fillStyle = '#ffd040'; c.fillRect(120, 168, 18, 14); c.font = 'bold 26px monospace'; c.textAlign = 'center'; c.fillText('INSERT COIN', 128, 115); });
  cab('g-road', '#30105a', (c) => { c.fillStyle = '#ff6a3a'; c.beginPath(); c.arc(128, 90, 40, 0, 7); c.fill(); c.fillStyle = '#181030'; c.beginPath(); c.moveTo(110, 95); c.lineTo(146, 95); c.lineTo(230, 200); c.lineTo(26, 200); c.fill(); c.fillStyle = '#fff'; c.font = 'bold 24px monospace'; c.textAlign = 'center'; c.fillText('GAME OVER', 128, 40); });
  cab('g-puz', '#08302a', (c) => { const k = ['#f04040', '#40a0f0', '#f0d040', '#60d060']; for (let y = 0; y < 8; y++) for (let x = 0; x < 6; x++) if (y > 2 + rnd() * 3) { c.fillStyle = k[Math.floor(rnd() * 4)]; c.fillRect(56 + x * 24, 4 + y * 24, 22, 22); } });
  add('tv', 256, 160, { emis: 1.5 }, (c, w, h) => { for (let y = 0; y < h; y += 2) for (let x = 0; x < w; x += 2) { const v = Math.floor(rnd() * 200); c.fillStyle = `rgb(${v},${v},${v + 20})`; c.fillRect(x, y, 2, 2); } });
  add('radar', 256, 256, { emis: 1.3 }, (c) => { fill(c, '#021008'); c.strokeStyle = '#1f8a4a'; for (const r of [30, 60, 90, 120]) { c.beginPath(); c.arc(128, 128, r, 0, 7); c.stroke(); } c.fillStyle = '#6affa0'; c.fillRect(126, 126, 5, 5); c.fillStyle = 'rgba(80,255,140,.25)'; c.beginPath(); c.moveTo(128, 128); c.arc(128, 128, 120, -1.2, -0.6); c.fill(); });
  add('gauge', 256, 256, { emis: 0.5 }, (c) => { fill(c, '#2a3230'); c.fillStyle = '#f0ead8'; c.beginPath(); c.arc(128, 128, 112, 0, 7); c.fill(); c.strokeStyle = '#222'; c.lineWidth = 4; for (let i = 0; i < 11; i++) { const a = 2.4 + i * 0.45; c.beginPath(); c.moveTo(128 + Math.cos(a) * 92, 128 + Math.sin(a) * 92); c.lineTo(128 + Math.cos(a) * 106, 128 + Math.sin(a) * 106); c.stroke(); } c.strokeStyle = '#c01818'; c.lineWidth = 7; c.beginPath(); c.moveTo(128, 128); c.lineTo(84, 186); c.stroke(); });
  add('map', 512, 256, {}, (c) => { fill(c, '#e4dcc0'); c.strokeStyle = '#2a4a6a'; c.lineWidth = 3; for (let i = 0; i < 3; i++) { const y = 40 + i * 72; c.beginPath(); c.moveTo(30, y); c.lineTo(410, y); c.lineTo(480, y + 24); c.lineTo(410, y + 48); c.lineTo(30, y + 48); c.closePath(); c.stroke(); for (let x = 60; x < 400; x += 34) c.strokeRect(x, y + 6, 24, 12); } c.fillStyle = '#c02818'; c.beginPath(); c.arc(250, 184, 7, 0, 7); c.fill(); c.font = `bold 20px ${FONT}`; c.fillText('船内案内図', 30, 26); });
  add('clock', 256, 256, { emis: 0.35 }, (c) => { fill(c, '#3a3a36'); c.fillStyle = '#f2eee0'; c.beginPath(); c.arc(128, 128, 116, 0, 7); c.fill(); c.strokeStyle = '#111'; for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; c.lineWidth = i % 3 ? 4 : 10; c.beginPath(); c.moveTo(128 + Math.cos(a) * 94, 128 + Math.sin(a) * 94); c.lineTo(128 + Math.cos(a) * 108, 128 + Math.sin(a) * 108); c.stroke(); } const hand = (deg: number, l: number, w: number): void => { const a = (deg - 90) * Math.PI / 180; c.lineWidth = w; c.beginPath(); c.moveTo(128, 128); c.lineTo(128 + Math.cos(a) * l, 128 + Math.sin(a) * l); c.stroke(); }; hand(68, 56, 11); hand(102, 88, 7); });
  add('photo', 128, 96, {}, (c) => { fill(c, '#e8e0cc'); c.fillStyle = '#7a8a8c'; c.fillRect(8, 8, 112, 70); c.fillStyle = '#2a2420'; c.fillRect(44, 34, 14, 44); c.fillRect(66, 48, 10, 30); c.beginPath(); c.arc(51, 28, 8, 0, 7); c.arc(71, 42, 6, 0, 7); c.fill(); });
}
