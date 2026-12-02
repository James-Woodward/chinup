// Copies MediaPipe's WebAssembly runtime into public/ so the app serves it itself
// (no third-party CDN for code). Runs automatically before `dev` and `build`.
import { cpSync, existsSync, mkdirSync } from 'node:fs';

const from = 'node_modules/@mediapipe/tasks-vision/wasm';
const to = 'public/mediapipe-wasm';

if (!existsSync(from)) {
  console.error(`Missing ${from}. Run npm install first.`);
  process.exit(1);
}
mkdirSync(to, { recursive: true });
cpSync(from, to, { recursive: true });
console.log(`Copied MediaPipe WASM runtime → ${to}`);
