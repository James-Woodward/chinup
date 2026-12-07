// Renders public/apple-touch-icon.png and public/og-image.png from the logo in
// src/app/logoShapes.ts, using the Microsoft Edge already on Windows (no npm
// dependency). Run after changing the logo:  node scripts/render-brand-images.mjs
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { LOGO, logoSvg } from '../src/app/logoShapes.ts';

const EDGE = [
  process.env.EDGE_PATH,
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
].find((p) => p && existsSync(p));
if (!EDGE) throw new Error('Microsoft Edge not found; set EDGE_PATH.');

const description = 'Webcam posture coach that nudges you when you slouch.';
const fine = 'Free · private · runs in your browser';

const page = (w, h, body) => `<!doctype html><meta charset="utf-8">
<style>html,body{margin:0;width:${w}px;height:${h}px;overflow:hidden}
body{font-family:Inter,'Segoe UI',system-ui,sans-serif}svg{display:block}</style>${body}`;

const touchIcon = page(
  180,
  180,
  logoSvg({ rounded: false }).replace('width="64" height="64"', 'width="180" height="180"'),
);

const ogImage = page(
  1200,
  630,
  `<div style="width:1200px;height:630px;background:#f6f7fb;display:flex;align-items:center;gap:64px;padding:0 96px;box-sizing:border-box">
  ${logoSvg().replace('width="64" height="64"', 'width="240" height="240"')}
  <div>
    <div style="font-size:120px;font-weight:700;letter-spacing:-2px;color:#111827;line-height:1">
      Ch<span style="position:relative">ı<span style="position:absolute;left:50%;top:16px;width:30px;height:30px;margin-left:-15px;border-radius:50%;background:#16a34a"></span></span>nUp
    </div>
    <div style="font-size:40px;color:#374151;margin-top:28px;max-width:720px;line-height:1.25">${description}</div>
    <div style="font-size:28px;color:${LOGO.indigo};margin-top:24px;font-weight:600">${fine}</div>
  </div>
</div>`,
);

function shoot(html, w, h, out) {
  const dir = mkdtempSync(join(tmpdir(), 'chinup-brand-'));
  try {
    const file = join(dir, 'page.html');
    writeFileSync(file, html);
    execFileSync(EDGE, [
      '--headless=new',
      '--disable-gpu',
      '--hide-scrollbars',
      '--force-device-scale-factor=1',
      `--user-data-dir=${join(dir, 'profile')}`,
      `--window-size=${w},${h}`,
      `--screenshot=${out}`,
      pathToFileURL(file).href,
    ]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
  const png = readFileSync(out);
  const size = `${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`;
  if (size !== `${w}x${h}`) throw new Error(`${out} is ${size}, expected ${w}x${h}`);
  console.log(`wrote ${out} (${size})`);
}

shoot(touchIcon, 180, 180, resolve('public/apple-touch-icon.png'));
shoot(ogImage, 1200, 630, resolve('public/og-image.png'));
