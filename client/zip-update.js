import fs from 'fs';
import path from 'path';
import { ZipArchive } from 'archiver';
import { fileURLToPath } from 'url';

// OTA update bundle: published to client/update/cell_assets.zip (NOT dist/),
// so it never overwrites the APK-embedded seed in client/dist/cell_assets.zip.
// Kept small: no PC-side bin/ blobs (voiceprint model ships with the seed)
// and no app/run* launcher scripts.
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const updateDir = path.join(__dirname, 'update');
if (!fs.existsSync(updateDir)) {
  fs.mkdirSync(updateDir, { recursive: true });
}

const outputPath = path.join(updateDir, 'cell_assets.zip');
const output = fs.createWriteStream(outputPath);
const archive = new ZipArchive({
  zlib: { level: 9 }
});

output.on('close', function() {
  console.log(`[zip-update] Packed ${archive.pointer()} total bytes to ${outputPath}`);
});

archive.on('error', function(err) {
  console.error('[zip-update] Error during archiving:', err);
  process.exit(1);
});

archive.pipe(output);

// CRITICAL: `data/` MUST stay in this list as an empty directory entry.
// The app resolves its SQLite DB as `<filesDir>/data/p2p_data.db`. Native unzip only
// creates directories present in the zip. If the OTA bundle drops `data/`, applying an
// OTA on a device without an existing data/ dir breaks SQLite open (Storage.InitDB.Result.success=false).
// DO NOT remove it when slimming bundles. Mirrors the same guard in zip-seed.js.
const folders = ['app', 'lib', 'data'];

folders.forEach(folder => {
  let folderPath = path.join(__dirname, folder);

  if (folder === 'app') {
    folderPath = path.join(__dirname, '../app');
  } else if (folder === 'lib') {
    folderPath = path.join(__dirname, '../lib');
  } else if (folder === 'data') {
    // Empty directory entry is REQUIRED: native unzip only creates dirs present in the zip.
    // See the CRITICAL comment above `folders`. Never remove this branch.
    archive.append('', { name: 'data/' });
    console.log(`[zip-update] Added empty directory to zip: data/`);
    return;
  }

  if (fs.existsSync(folderPath)) {
    // OTA safety: never ship the OTA updater itself (lib/Ota/OtaAssets.scxml) in an
    // OTA bundle - a self-overwriting updater can brick / be hijacked. It only
    // updates via store releases (seed zip still includes it).
    const ignoreList = ['**/run', '**/run.bat', '**/run.ps1', '**/Private_Const.json'];
    if (folder === 'lib') ignoreList.push('Ota/OtaAssets.scxml');
    archive.glob('**/*', {
      cwd: folderPath,
      ignore: ignoreList
    }, { prefix: folder });
    console.log(`[zip-update] Added directory to zip: ${folder} (from ${folderPath})`);
  } else {
    console.warn(`[zip-update] Directory not found, skipping: ${folderPath}`);
  }
});

archive.finalize();