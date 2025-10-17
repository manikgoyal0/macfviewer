// server.js
/**
 * server.js - folder media viewer without external `file-type` dependency
 *
 * This version uses the system `file` command (available on macOS / most UNIX)
 * to detect mime types when extension lookup fails. If `file` is not available,
 * it falls back to extension-based guesses.
 *
 * Usage:
 *   node server.js --folder "/absolute/path/to/folder"
 *   OR
 *   FOLDER="/absolute/path/to/folder" node server.js
 *
 * Notes:
 * - No `file-type` npm package required.
 * - Ensure `file` is present on your Mac (it usually is).
 * - Install other deps if missing: `npm install express mime-types`
 */

const express = require('express');
const fs = require('fs').promises; // promise-based fs for reads
const fssync = require('fs');      // sync fs used only where convenient
const path = require('path');
const mime = require('mime-types');
const { execFileSync } = require('child_process');

const app = express();
const PORT = process.env.PORT || 3000;

// 👇 Change this to your media folder path
const folder = path.resolve("/Users/saibaba/Downloads/hannah");

// Validate folder
if (!fssync.existsSync(folder)) {
  console.error('❌ Error: Folder does not exist:', folder);
  process.exit(1);
}

// Normalize and resolve the folder path

if (!fssync.existsSync(folder)) {
  console.error('Error: Folder does not exist:', folder);
  process.exit(1);
}

// Serve frontend
app.use(express.static(path.join(__dirname, 'public')));

// Serve media files at /media/* (mapped from the specified folder)
app.use('/media', express.static(folder, { index: false }));

// Known extension maps (used as fallbacks, case-insensitive)
const videoExts = new Set([
  '.mp4', '.mov', '.m4v', '.webm', '.ogg', '.ogv', '.mkv', '.flv', '.avi', '.wmv', '.ts', '.3gp', '.3g2'
]);
const imageExts = new Set([
  '.jpg', '.jpeg', '.png', '.gif', '.bmp', '.webp', '.tiff', '.tif', '.heic', '.heif', '.svg'
]);

// Probe mime type using system 'file' command, return mime string or null
async function probeMimeByContent(fullPath) {
  try {
    // Try system 'file --mime-type -b <file>'
    // execFileSync throws if the command fails; we catch and fallback.
    const out = execFileSync('file', ['--mime-type', '-b', fullPath], { encoding: 'utf8', timeout: 2000 });
    if (out) return out.trim();
  } catch (e) {
    // ignore and fallback to null
  }
  return null;
}

// API: list files in folder (non-recursive) with improved mime detection
app.get('/api/list', async (req, res) => {
  try {
    const files = await fs.readdir(folder);
    const out = [];
    for (const file of files) {
      try {
        const full = path.join(folder, file);
        const stat = await fs.stat(full);
        if (!stat.isFile()) continue;

        // 1) Try extension-based lookup first
        let mimeType = mime.lookup(full) || null;

        // 2) If extension lookup failed or returned generic, probe file contents via `file`
        if (!mimeType || mimeType === 'application/octet-stream' || mimeType.startsWith('application/')) {
          const probed = await probeMimeByContent(full);
          if (probed) mimeType = probed;
        }

        // 3) Final fallback: use curated extension lists (case-insensitive)
        if (!mimeType || mimeType === 'application/octet-stream') {
          const ext = path.extname(file).toLowerCase();
          if (videoExts.has(ext)) {
            const guessed = mime.lookup(ext) || 'video/mp4';
            mimeType = guessed;
          } else if (imageExts.has(ext)) {
            const guessed = mime.lookup(ext) || 'image/jpeg';
            mimeType = guessed;
          } else {
            mimeType = mimeType || 'application/octet-stream';
          }
        }

        const kind = mimeType.startsWith('image/') ? 'image' :
                     mimeType.startsWith('video/') ? 'video' : 'other';

        out.push({
          name: file,
          url: '/media/' + encodeURIComponent(file),
          size: stat.size,
          mtime: stat.mtimeMs,
          mtime_str: stat.mtime.toISOString(),
          mime: mimeType,
          kind,
        });
      } catch (e) {
        console.warn('Skipping file due to error:', file, e && e.message);
      }
    }

    // sort by mtime descending (newest first)
    out.sort((a, b) => b.mtime - a.mtime);
    res.json({ success: true, path: folder, items: out });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, error: err.message });
  }
});

app.listen(PORT, () => {
  console.log(`Server listening on http://localhost:${PORT}`);
  console.log(`Serving files from: ${folder}`);
});
