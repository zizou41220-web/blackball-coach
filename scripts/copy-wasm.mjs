import fs from 'node:fs';
import path from 'node:path';

const srcDir = path.resolve(process.cwd(), 'node_modules', '@mediapipe', 'tasks-vision', 'wasm');
const destDir = path.resolve(process.cwd(), 'public', 'mediapipe', 'wasm');

if (!fs.existsSync(srcDir)) {
  console.warn(`[copy-wasm] Source directory not found: ${srcDir}`);
  process.exit(0);
}

fs.mkdirSync(destDir, { recursive: true });
const files = fs.readdirSync(srcDir);
for (const file of files) {
  const srcFile = path.join(srcDir, file);
  const destFile = path.join(destDir, file);
  if (fs.statSync(srcFile).isFile()) {
    fs.copyFileSync(srcFile, destFile);
  }
}
console.log(`[copy-wasm] Copied ${files.length} MediaPipe WASM file(s) to public/mediapipe/wasm`);
