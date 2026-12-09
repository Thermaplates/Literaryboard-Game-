import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const sharp = require('sharp');

const DATA_DIR = path.resolve('apps/server/data');
const UPLOADS_DIR = path.join(DATA_DIR, 'uploads');

const IMAGE_EXTS = new Set(['.png', '.jpg', '.jpeg']);
const JSON_FILES = [
  'factions.json',
  'ui_settings.json',
  'conquest_settings.json',
  'campaign_config.json',
  'audio_settings.json',
  'balance_history.json',
];

function walkFiles(dir) {
  const results = [];
  if (!fs.existsSync(dir)) return results;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkFiles(full));
    } else if (entry.isFile()) {
      results.push(full);
    }
  }
  return results;
}

function hasFfmpeg() {
  try {
    execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

async function main() {
  const allFiles = walkFiles(UPLOADS_DIR);
  const totalBeforeBytes = allFiles.reduce((sum, f) => sum + fs.statSync(f).size, 0);

  let imagesConverted = 0;
  let imagesSkipped = 0;
  let imagesFailed = 0;
  let imageBytesSaved = 0;
  const urlReplacements = new Map();

  // 1. Optimize PNG/JPG/JPEG -> WebP
  for (const filePath of allFiles) {
    const ext = path.extname(filePath).toLowerCase();
    if (!IMAGE_EXTS.has(ext)) continue;

    const relFromUploads = path.relative(UPLOADS_DIR, filePath).replace(/\\/g, '/');
    const isMap = relFromUploads.startsWith('maps/');
    const maxDim = isMap ? 2048 : 1600;
    const webpPath = `${filePath.slice(0, -ext.length)}.webp`;
    const relWebp = `${relFromUploads.slice(0, -ext.length)}.webp`;

    // Skip if target .webp already exists separately to avoid overwriting a different file
    if (fs.existsSync(webpPath)) {
      imagesSkipped += 1;
      continue;
    }

    const origSize = fs.statSync(filePath).size;
    try {
      await sharp(filePath)
        .rotate()
        .resize({
          width: maxDim,
          height: maxDim,
          fit: 'inside',
          withoutEnlargement: true,
        })
        .webp({ quality: 84, effort: 4 })
        .toFile(webpPath);

      const webpSize = fs.statSync(webpPath).size;
      if (webpSize > 0 && webpSize < origSize) {
        fs.unlinkSync(filePath);
        urlReplacements.set(`/uploads/${relFromUploads}`, `/uploads/${relWebp}`);
        imagesConverted += 1;
        imageBytesSaved += origSize - webpSize;
      } else {
        fs.unlinkSync(webpPath);
        imagesSkipped += 1;
      }
    } catch (err) {
      imagesFailed += 1;
      try {
        if (fs.existsSync(webpPath)) fs.unlinkSync(webpPath);
      } catch {
        // ignore
      }
    }
  }

  // 2. Rewrite URL references in apps/server/data/*.json safely
  let jsonFilesUpdated = 0;
  let totalUrlRewrites = 0;
  if (urlReplacements.size > 0) {
    // Sort longest keys first to prevent partial prefix collisions
    const entries = [...urlReplacements.entries()].sort((a, b) => b[0].length - a[0].length);
    for (const name of JSON_FILES) {
      const jsonPath = path.join(DATA_DIR, name);
      if (!fs.existsSync(jsonPath)) continue;
      const original = fs.readFileSync(jsonPath, 'utf8');
      let updated = original;
      let count = 0;
      for (const [oldUrl, newUrl] of entries) {
        if (updated.includes(oldUrl)) {
          const parts = updated.split(oldUrl);
          count += parts.length - 1;
          updated = parts.join(newUrl);
        }
      }
      if (count > 0 && updated !== original) {
        // Validate JSON before saving
        JSON.parse(updated);
        const tmp = `${jsonPath}.${process.pid}.tmp`;
        fs.writeFileSync(tmp, updated, 'utf8');
        fs.renameSync(tmp, jsonPath);
        jsonFilesUpdated += 1;
        totalUrlRewrites += count;
      }
    }
  }

  // 3. Optimize large MP3 files (> 1.5 MB) to 112 kbps via ffmpeg (same filename, zero broken links!)
  let mp3Compressed = 0;
  let mp3BytesSaved = 0;
  const ffmpegOk = hasFfmpeg();
  if (ffmpegOk) {
    const mp3Files = walkFiles(UPLOADS_DIR).filter(
      (f) => path.extname(f).toLowerCase() === '.mp3'
    );
    for (const mp3Path of mp3Files) {
      const origSize = fs.statSync(mp3Path).size;
      if (origSize < 1.5 * 1024 * 1024) continue;
      const tmpMp3 = `${mp3Path}.opt.mp3`;
      try {
        execFileSync(
          'ffmpeg',
          [
            '-y',
            '-v',
            'error',
            '-i',
            mp3Path,
            '-vn',
            '-codec:a',
            'libmp3lame',
            '-b:a',
            '112k',
            '-map_metadata',
            '-1',
            tmpMp3,
          ],
          { stdio: 'ignore' }
        );
        const newSize = fs.statSync(tmpMp3).size;
        if (newSize > 0 && newSize < origSize * 0.92) {
          fs.renameSync(tmpMp3, mp3Path);
          mp3Compressed += 1;
          mp3BytesSaved += origSize - newSize;
        } else {
          fs.unlinkSync(tmpMp3);
        }
      } catch {
        try {
          if (fs.existsSync(tmpMp3)) fs.unlinkSync(tmpMp3);
        } catch {
          // ignore
        }
      }
    }
  }

  const finalFiles = walkFiles(UPLOADS_DIR);
  const totalAfterBytes = finalFiles.reduce((sum, f) => sum + fs.statSync(f).size, 0);
  const mb = (b) => (b / (1024 * 1024)).toFixed(2);
  const pct = totalBeforeBytes > 0
    ? (((totalBeforeBytes - totalAfterBytes) / totalBeforeBytes) * 100).toFixed(1)
    : '0.0';

  console.log('=== Media Optimization Complete ===');
  console.log(`Images -> WebP : ${imagesConverted} converted, ${imagesSkipped} skipped, ${imagesFailed} failed (saved ${mb(imageBytesSaved)} MB)`);
  console.log(`JSON Rewrites  : ${totalUrlRewrites} URLs updated across ${jsonFilesUpdated} JSON files`);
  console.log(`Audio MP3      : ${ffmpegOk ? `${mp3Compressed} compressed (saved ${mb(mp3BytesSaved)} MB)` : 'ffmpeg not found (skipped)'}`);
  console.log(`Total Uploads  : ${mb(totalBeforeBytes)} MB -> ${mb(totalAfterBytes)} MB (-${pct}%)`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
