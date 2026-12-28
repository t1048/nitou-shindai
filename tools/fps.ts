/** 画面 1 枚だけで描く速さを測る: node tools/fps.ts */
import { chromium } from 'playwright-core';
const b = await chromium.launch({ channel: 'msedge', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1920, height: 1080 } }); await p.goto('http://localhost:5184/'); await p.waitForFunction(() => !!(window as any).game, null, { timeout: 60000 });
for (const [n, x, y, z, yaw] of [['ロビー', -0.4, 3.2, 14.6, 3], ['甲板', 1, 3.2, 17, 0], ['寝台', 0, 0, -9, 0]] as const) {
  await p.evaluate(([x, y, z, yaw]) => { const g = (window as any).game; g.d.ui.close(); if (!g.playing) g.begin(); g.timers = []; g.d.ui.fade(0, 0); g.hide = null; g.pos.set(x, y, z); g.yaw = yaw; g.pitch = 0; }, [x, y, z, yaw]);
  await p.waitForTimeout(2500); console.log(n, await p.evaluate(() => (window as any).game.d.engine.getFps().toFixed(0)), 'fps（1920x1080）');
}
await b.close();
