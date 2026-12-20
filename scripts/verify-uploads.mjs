import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const ROOT = process.cwd();
const DATA_DIR = path.join(ROOT, 'apps', 'server', 'data');
const UPLOADS_DIR = path.join(DATA_DIR, 'uploads');

const DATA_FILES = [
  'vfx_library.json',
  'champions_config.json',
  'factions.json',
  'conquest_settings.json',
  'campaign_config.json',
];

const UPLOAD_REF_REGEX = /\/uploads\/[^\s"'`\\<>?]+/g;

function normalizeRel(p) {
  return p.split(path.sep).join('/');
}

function getTrackedUploads() {
  try {
    const out = execFileSync('git', ['ls-files', '--', 'apps/server/data/uploads'], {
      cwd: ROOT,
      encoding: 'utf8',
    });
    return new Set(
      out
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean)
    );
  } catch {
    return null;
  }
}

function collectFilesRecursively(dir) {
  const results = [];
  if (!fs.existsSync(dir)) return results;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectFilesRecursively(full));
    } else if (entry.isFile()) {
      results.push(full);
    }
  }
  return results;
}

const tracked = getTrackedUploads();
const missingOnDisk = [];
const untrackedRefs = [];
let totalRefs = 0;

for (const fileName of DATA_FILES) {
  const fullPath = path.join(DATA_DIR, fileName);
  if (!fs.existsSync(fullPath)) continue;
  const raw = fs.readFileSync(fullPath, 'utf8');
  const refs = new Set(raw.match(UPLOAD_REF_REGEX) ?? []);
  totalRefs += refs.size;

  for (const ref of refs) {
    const relFromUploads = decodeURIComponent(ref.slice('/uploads/'.length));
    const diskPath = path.join(UPLOADS_DIR, relFromUploads);
    if (!fs.existsSync(diskPath)) {
      missingOnDisk.push({ fileName, ref });
      continue;
    }
    if (tracked) {
      const gitRel = normalizeRel(path.relative(ROOT, diskPath));
      if (!tracked.has(gitRel)) {
        untrackedRefs.push({ fileName, ref, gitRel });
      }
    }
  }
}

const untrackedOnDisk = [];
if (tracked) {
  for (const full of collectFilesRecursively(UPLOADS_DIR)) {
    const gitRel = normalizeRel(path.relative(ROOT, full));
    if (!tracked.has(gitRel)) {
      untrackedOnDisk.push(gitRel);
    }
  }
}

console.log(`[check:uploads] Checked ${totalRefs} unique /uploads/ references across ${DATA_FILES.length} data files.`);

if (missingOnDisk.length > 0) {
  console.error(`\n[check:uploads] ERROR: ${missingOnDisk.length} referenced upload(s) are MISSING on disk:`);
  for (const item of missingOnDisk) {
    console.error(`  - ${item.fileName}: ${item.ref}`);
  }
}

if (untrackedRefs.length > 0) {
  console.error(`\n[check:uploads] ERROR: ${untrackedRefs.length} referenced upload(s) are NOT committed in git:`);
  for (const item of untrackedRefs) {
    console.error(`  - ${item.fileName}: ${item.ref} (${item.gitRel})`);
  }
}

if (untrackedOnDisk.length > 0) {
  console.warn(`\n[check:uploads] WARNING: ${untrackedOnDisk.length} upload file(s) exist on disk but are untracked in git:`);
  for (const item of untrackedOnDisk.slice(0, 20)) {
    console.warn(`  - ${item}`);
  }
  if (untrackedOnDisk.length > 20) {
    console.warn(`  ... and ${untrackedOnDisk.length - 20} more.`);
  }
}

if (missingOnDisk.length > 0 || untrackedRefs.length > 0) {
  process.exit(1);
}

console.log('[check:uploads] OK: All referenced upload assets exist on disk and are tracked in git.');
