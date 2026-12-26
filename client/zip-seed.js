import fs from 'fs';
import path from 'path';
import { ZipArchive } from 'archiver';
import { fileURLToPath } from 'url';

// Seed bundle: the zip embedded inside the APK. Must stay stable and complete,
// because the device uses it to bootstrap files/ on first launch / reinstall.
// Unlike the OTA update zip it INCLUDES bin/voiceprint.onnx so the voiceprint
// model lands on-device with the base install.
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const distDir = path.join(__dirname, 'dist');
if (!fs.existsSync(distDir)) {
  fs.mkdirSync(distDir, { recursive: true });
}

const outputPath = path.join(distDir, 'cell_assets.zip');
const output = fs.createWriteStream(outputPath);
const archive = new ZipArchive({
  zlib: { level: 9 }
});

output.on('close', function() {
  console.log(`[zip-seed] Packed ${archive.pointer()} total bytes to ${outputPath}`);
});

archive.on('error', function(err) {
  console.error('[zip-seed] Error during archiving:', err);
  process.exit(1);
});

archive.pipe(output);

// CRITICAL: `data/` MUST stay in this list as an empty directory entry.
// The app resolves its SQLite DB as `<filesDir>/data/p2p_data.db` (CWD=filesDir/bin).
// Native unzip (CapacitorPluginPlugin.kt) only creates directories present in the zip.
// If `data/` is missing from the seed zip, fresh installs (uninstall+install) fail
// with "SQLite Error: Failed to open DB .../data/p2p_data.db" and Storage.InitDB.Result.success=false.
// DO NOT remove it when slimming the APK. (Dropped once in 97929f2 — caused the bug.)
const folders = ['app', 'lib', 'bin', 'data'];

folders.forEach(folder => {
  let folderPath = path.join(__dirname, folder);

  if (folder === 'app') {
    folderPath = path.join(__dirname, '../app');
    archive.glob('**/*', {
      cwd: folderPath,
      ignore: ['**/run', '**/run.bat', '**/run.ps1', '**/Private_Const.json']
    }, { prefix: folder });
    console.log(`[zip-seed] Added directory to zip: ${folder} (from ${folderPath})`);
  } else if (folder === 'lib') {
    folderPath = path.join(__dirname, '../lib');
    archive.glob('**/*', {
      cwd: folderPath,
      ignore: ['**/run', '**/run.bat', '**/run.ps1', '**/Private_Const.json']
    }, { prefix: folder });
    console.log(`[zip-seed] Added directory to zip: ${folder} (from ${folderPath})`);
  } else if (folder === 'bin') {
    // Keep the bin/ directory (a missing bin/ broke CWD resolution on device),
    // but do NOT ship voiceprint.onnx in the seed: the registration flow
    // downloads it on demand from the official server.
    archive.append('', { name: 'bin/' });
    console.log(`[zip-seed] Added empty directory to zip: bin/`);
  } else if (folder === 'data') {
    // Empty directory entry is REQUIRED: native unzip only creates dirs present in the zip.
    // See the CRITICAL comment above `folders`. Never remove this branch.
    archive.append('', { name: 'data/' });
    console.log(`[zip-seed] Added empty directory to zip: data/`);
  }
});

archive.finalize();