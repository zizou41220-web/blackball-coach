import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const isDryRun = process.argv.includes('--dry-run');
const rootDir = process.cwd();
const outDir = path.join(rootDir, 'out');
const outGitDir = path.join(outDir, '.git');

function getRemoteUrl() {
  try {
    return execFileSync('git', ['remote', 'get-url', 'origin'], {
      cwd: rootDir,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
  } catch {
    return '';
  }
}

function getRepoNameFromUrl(remoteUrl) {
  if (!remoteUrl) return 'blackball-coach';
  const cleaned = remoteUrl.replace(/\.git$/i, '').replace(/\/+$/, '');
  const parts = cleaned.split(/[/:]/);
  return parts[parts.length - 1] || 'blackball-coach';
}

function runOrThrow(command, args, options = {}) {
  const result = spawnSync(command, args, {
    stdio: 'inherit',
    ...options,
  });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    throw new Error(`Command failed (${result.status}): ${command} ${args.join(' ')}`);
  }
}

function cleanOutGit() {
  if (fs.existsSync(outGitDir)) {
    fs.rmSync(outGitDir, {
      recursive: true,
      force: true,
      maxRetries: 4,
      retryDelay: 250,
    });
  }
}

const remoteUrl = getRemoteUrl();
if (!remoteUrl && !isDryRun) {
  console.error('[deploy:pages] Aucun remote "origin" configure.');
  process.exit(1);
}

const repoName = getRepoNameFromUrl(remoteUrl);
const basePath =
  process.env.NEXT_PUBLIC_BASE_PATH !== undefined
    ? process.env.NEXT_PUBLIC_BASE_PATH
    : repoName.endsWith('.github.io')
      ? ''
      : `/${repoName}`;

console.log(`[deploy:pages] Repo: ${repoName} | NEXT_PUBLIC_BASE_PATH="${basePath}"`);

// 1. Clean any leftover out/.git before building
cleanOutGit();

// 2. Build static export
const npmCmd = process.platform === 'win32' ? 'npm.cmd' : 'npm';
runOrThrow(npmCmd, ['run', 'build'], {
  cwd: rootDir,
  shell: process.platform === 'win32',
  env: {
    ...process.env,
    NEXT_PUBLIC_BASE_PATH: basePath,
  },
});

// 3. Ensure required GitHub Pages files exist
const indexPath = path.join(outDir, 'index.html');
if (!fs.existsSync(indexPath)) {
  throw new Error(`[deploy:pages] Fichier manquant apres build: ${indexPath}`);
}
const noJekyllPath = path.join(outDir, '.nojekyll');
if (!fs.existsSync(noJekyllPath)) {
  fs.writeFileSync(noJekyllPath, '');
}

// 4. Create temporary gh-pages git commit in out/ and optionally push
try {
  runOrThrow('git', ['init', '-b', 'gh-pages'], { cwd: outDir });
  runOrThrow('git', ['add', '-A'], { cwd: outDir });
  runOrThrow('git', ['commit', '-m', 'Deploy Blackball Coach to GitHub Pages'], {
    cwd: outDir,
  });

  const committedFiles = execFileSync('git', ['ls-files'], {
    cwd: outDir,
    encoding: 'utf8',
  })
    .split(/\r?\n/)
    .filter(Boolean);

  console.log(`[deploy:pages] Commit gh-pages pret (${committedFiles.length} fichier(s)).`);

  if (isDryRun) {
    const requiredChecks = [
      '.nojekyll',
      'index.html',
      'manifest.webmanifest',
      'sw.js',
      'icons/icon-192.png',
      'mediapipe/wasm/vision_wasm_internal.wasm',
    ];
    for (const req of requiredChecks) {
      const ok = committedFiles.includes(req);
      console.log(`[deploy:pages] check ${req}: ${ok ? 'OK' : 'MANQUANT'}`);
      if (!ok) {
        throw new Error(`Fichier requis absent du commit gh-pages: ${req}`);
      }
    }
    const hasNextStatic = committedFiles.some((f) => f.startsWith('_next/'));
    console.log(`[deploy:pages] check _next/: ${hasNextStatic ? 'OK' : 'MANQUANT'}`);
    if (!hasNextStatic) {
      throw new Error('Dossier _next/ absent du commit gh-pages');
    }
    console.log('[deploy:pages] Dry-run reussi (aucun push effectue).');
  } else {
    console.log(`[deploy:pages] Envoi vers ${remoteUrl} (branche gh-pages)...`);
    runOrThrow('git', ['push', '--force', remoteUrl, 'gh-pages'], { cwd: outDir });
    console.log('[deploy:pages] Deploiement gh-pages termine !');
  }
} finally {
  cleanOutGit();
}
