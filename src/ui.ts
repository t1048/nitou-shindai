/** 画面の文字と、読み物・地図・設定 */
import type { Ship } from './world/ship.ts';
import type { Vector3 } from '@babylonjs/core/Maths/math.vector';

export interface Settings { volume: number; sens: number; sway: number; bright: number; invert: boolean }
const KEY = 'nitou-shindai-settings';
export function loadSettings(): Settings { const d: Settings = { volume: 0.6, sens: 1, sway: 1, bright: 1, invert: false }; try { return { ...d, ...(JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Settings>) }; } catch { return d; } }

const el = (tag: string, cls: string, html = ''): HTMLElement => { const e = document.createElement(tag); e.className = cls; e.innerHTML = html; return e; };

export class Ui {
  root = document.getElementById('ui')!; settings = loadSettings(); modal: HTMLElement | null = null; pad = false; onClose: (() => void) | null = null;
  private obj = el('div', 'obj'); private prompt = el('div', 'prompt'); private sub = el('div', 'sub'); private toastEl = el('div', 'toast'); private dot = el('div', 'dot'); private black = el('div', 'black'); private bar = el('div', 'bar', '<i></i><span></span>'); private cards = el('div', 'cards');
  private subT = 0; private toastT = 0; private queue: [string, number][] = [];
  constructor() { this.root.append(this.obj, this.prompt, this.sub, this.toastEl, this.dot, this.bar, this.black, this.cards); }
  hud(on: boolean): void { this.root.classList.toggle('nohud', !on); }
  objective(t: string): void { if (this.obj.textContent === t) return; this.obj.textContent = t; this.obj.classList.remove('new'); void this.obj.offsetWidth; this.obj.classList.add('new'); }
  setPrompt(t: string): void { if (this.pad) t = t.replace(/<kbd>(E|Q|R|Space)<\/kbd>/g, (_, k: string) => `<kbd>${{ E: 'A', Q: 'L1', R: 'Y', Space: 'R1' }[k]}</kbd>`); if (this.prompt.innerHTML !== t) this.prompt.innerHTML = t; this.prompt.classList.toggle('on', !!t); this.dot.classList.toggle('on', !!t); }
  say(...lines: string[]): void { for (const l of lines) this.queue.push([l, 1.6 + l.length * 0.085]); }
  clearSay(): void { this.queue = []; this.subT = 0; this.sub.classList.remove('on'); }
  toast(t: string): void { this.toastEl.textContent = t; this.toastT = 3.2; this.toastEl.classList.add('on'); }
  setBar(v: number | null, label = ''): void { this.bar.classList.toggle('on', v !== null); if (v !== null) { (this.bar.firstChild as HTMLElement).style.transform = `scaleX(${Math.max(0, v)})`; this.bar.lastChild!.textContent = label; } }
  fade(a: number, sec: number): void { this.black.style.transition = `opacity ${sec}s`; this.black.style.opacity = String(a); }
  card(html: string): void { this.cards.innerHTML = html; this.cards.classList.toggle('on', !!html); }
  update(dt: number): void {
    this.subT -= dt; if (this.subT <= 0) { const n = this.queue.shift(); if (n) { this.sub.textContent = n[0]; this.sub.classList.add('on'); this.subT = n[1]; } else this.sub.classList.remove('on'); }
    this.toastT -= dt; if (this.toastT <= 0) this.toastEl.classList.remove('on');
  }
  open(cls: string, html: string, onClose?: () => void): HTMLElement { this.close(); const m = el('div', `modal ${cls}`, `<div class="sheet">${html}</div>`); this.root.append(m); this.modal = m; this.onClose = onClose ?? null; document.exitPointerLock?.(); return m; }
  close(): void { if (!this.modal) return; this.modal.remove(); this.modal = null; const f = this.onClose; this.onClose = null; f?.(); }
  read(title: string, body: string, onClose?: () => void): void { const m = this.open('paper', `<h2>${title}</h2><div class="body">${body}</div><button data-x>閉じる</button>`, onClose); this.button(m, '[data-x]', () => this.close()); }
  /** コントローラーで項目を移る。dy: 上下、dx: つまみの左右 */
  nav(dy: number, dx: number): void {
    const all = [...document.querySelectorAll<HTMLElement>('.modal button,.modal input,.cards button')]; if (!all.length) return; const f = document.activeElement as HTMLElement, i = all.indexOf(f);
    if (dy) all[i < 0 ? 0 : (i + dy + all.length) % all.length].focus();
    if (dx && f instanceof HTMLInputElement && f.type === 'range') { f.value = String(Number(f.value) + dx * 0.05); f.dispatchEvent(new Event('input')); } else if (dx && i >= 0) all[(i + dx + all.length) % all.length].focus();
  }
  button(m: HTMLElement, sel: string, f: () => void): void { const b = m.querySelector<HTMLButtonElement>(sel); if (!b) return; b.onclick = f; if (sel === '[data-x]' || b.hasAttribute('data-first')) b.focus(); }
  settingsHtml(): string { const s = this.settings, r = (k: keyof Settings, n: string, a: number, b: number): string => `<label>${n}<input type="range" data-k="${k}" min="${a}" max="${b}" step="0.05" value="${s[k]}"></label>`; return `<div class="set">${r('volume', '音量', 0, 1)}${r('sens', '視点の速さ', 0.3, 2.5)}${r('sway', '船の揺れ', 0, 1.5)}${r('bright', '明るさ', 0.6, 1.8)}<label>上下を逆にする<input type="checkbox" data-k="invert" ${s.invert ? 'checked' : ''}></label></div>`; }
  bindSettings(m: HTMLElement): void { m.querySelectorAll<HTMLInputElement>('[data-k]').forEach((i) => { i.oninput = () => { const k = i.dataset.k as keyof Settings; if (k === 'invert') this.settings.invert = i.checked; else this.settings[k] = Number(i.value); try { localStorage.setItem(KEY, JSON.stringify(this.settings)); } catch { /* 保存できない環境では、この回だけ有効 */ } }; }); }
  map(ship: Ship, me: Vector3): void {
    const m = this.open('paper map', '<h2>船内案内図</h2><canvas width="980" height="640"></canvas><button data-x>閉じる</button>'); this.button(m, '[data-x]', () => this.close());
    const c = m.querySelector('canvas')!.getContext('2d')!; const F = [['五階　船橋', 6.4], ['四階　ロビー・食堂・個室・甲板', 3.2], ['三階　二等寝台', 0], ['機関室', -4.2]] as const; const S = 11.2;
    const ys = [66, 226, 410, 568]; c.font = '15px "Yu Gothic UI",sans-serif';
    F.forEach(([n, y], i) => { const X = (z: number): number => 440 + z * S, Yp = (x: number): number => ys[i] + x * (i === 1 ? 8.6 : 8); c.fillStyle = '#4a3f2c'; c.textAlign = 'left'; c.font = 'bold 15px "Yu Gothic UI",sans-serif'; c.fillText(n, 14, ys[i] - (i === 1 ? 86 : i === 3 ? 62 : 44));
      for (const q of ship.zones) { const a = q.y(q.z0), b = q.y(q.z1); if (Math.abs(a - y) > 0.3 && Math.abs(b - y) > 0.3) continue; const st = Math.abs(a - b) > 1; c.fillStyle = st ? '#c9a23a' : { cabin: '#8fb0c8', engine: '#c0a08a', lobby: '#b9d0b0', dining: '#e0c79a', deck: '#c4ccc8', bridge: '#d0b0b0' }[q.area]; c.fillRect(X(q.z0), Yp(q.x0), (q.z1 - q.z0) * S, (q.x1 - q.x0) * (i === 1 ? 8.6 : 8)); }
      c.textAlign = 'center'; c.fillStyle = '#2a241a'; c.font = '13px "Yu Gothic UI",sans-serif'; const T: [string, number, number][] = i === 0 ? [['船橋', 0, 12], ['外階段', 7, 10.6], ['外階段', -7, 10.6]] : i === 1 ? [['ロビー', 2, 5], ['案内所', -5.6, 4.2], ['自販機', 6, 4.6], ['ゲーム', -5.5, 12], ['食堂', 3.8, -10], ['個室', -4, -15.5], ['個室', -4, -10.5], ['個室', -4, -5.5], ['前部甲板', 0, 23], ['後部甲板', 0, -23.5], ['はしご', -5, -26.4], ['圧縮機', -6.6, 18.6], ['階段', -2.7, 11.7]] : i === 2 ? [['寝台', -2.6, -1], ['寝台', 2.6, -5], ['階段', -2.7, 11.7], ['洗面所', 2.7, 12]] : [['主機', 2.7, -27.5], ['主機', -2.7, -27.5], ['補機', 0, -35], ['はしご', -5.2, -27.6]];
      for (const [t, x, z] of T) c.fillText(t, X(z), Yp(x) + 5); if (i === 2) { c.fillStyle = '#b0201a'; c.fillText('17番', X(-0.5), Yp(2.3) + 5); }
      for (const h of ship.hides) if (Math.abs(h.exit.y - y) < 0.5) { c.fillStyle = '#1f7a3a'; c.fillRect(X(h.cam.z) - 3.5, Yp(h.cam.x) - 3.5, 7, 7); }
      if (Math.abs(me.y - y) < 1.6) { c.fillStyle = '#d02018'; c.beginPath(); c.arc(X(me.z), Yp(me.x), 6, 0, 7); c.fill(); } });
    c.fillStyle = '#4a3f2c'; c.textAlign = 'right'; c.fillText('船首 →　　赤い点: 現在地　黄: 階段　緑: 身を隠せる所', 966, 20);
  }
}
