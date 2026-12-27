// Generates responsive forest images. Drop replacement images into
// public/images/forest/custom/ using the names documented in its README.
import fs from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { createHash } from "node:crypto";

const root = process.cwd();
const out = path.join(root, "public/images/forest");
const custom = path.join(out, "custom");

async function exists(p) {
  try { await fs.access(p); return true; } catch { return false; }
}

const manifest = {};
const manifestPath = path.join(root, "src/lib/forest-assets.json");
let previous = {};
try { previous = JSON.parse(await fs.readFile(manifestPath, "utf8")); } catch {}
for (const name of ["rainforest", "arches", "night", "rainforest-day", "arches-day", "foliage-left", "foliage-right", "canopy"]) {
  let source = null;
  let isCustom = false;
  for (const ext of ["webp", "avif", "jpg", "jpeg", "png"]) {
    const candidate = path.join(custom, `${name}.${ext}`);
    if (await exists(candidate)) {
      source = candidate;
      isCustom = true;
      break;
    }
  }
  const foliage = ["foliage-left", "foliage-right", "canopy"].includes(name);
  if (!source) source = foliage ? path.join(root, "assets/forest", `${name}.webp`) : path.join(root, "assets/forest", `${name}.jpg`);
  const hash = createHash("sha256").update(await fs.readFile(source)).update("v2").digest("hex");
  const old = previous[name];
  if (old && old.hash === hash) {
    const files = [...old.webp, ...old.avif];
    const present = await Promise.all(files.map(f => exists(path.join(root, "public", f.src))));
    if (present.every(Boolean)) {
      manifest[name] = { ...old, custom: isCustom };
      continue;
    }
  }
  const meta = await sharp(source).metadata();
  const max = Math.min(meta.width, 3840);
  const widths = [...new Set([640, 1024, 1920, 2560, 3840].filter(w => w < max).concat(max))];
  const entry = { hash, width: meta.width, height: meta.height, custom: isCustom, webp: [], avif: [] };
  for (const width of widths) {
    for (const format of foliage ? ["webp"] : ["webp", "avif"]) {
      const file = `${name}-${width}.${format}`;
      const dest = path.join(out, file);
      const pipeline = sharp(source).rotate().resize({ width, withoutEnlargement: true });
      if (format === "webp") await pipeline.webp({ quality: 84 }).toFile(dest);
      else await pipeline.avif({ quality: 58, effort: 3 }).toFile(dest);
      entry[format].push({ width, src: `/images/forest/${file}` });
    }
  }
  manifest[name] = entry;
}
for (const name of Object.keys(previous)) {
  const keep = new Set([...(manifest[name]?.webp ?? []), ...(manifest[name]?.avif ?? [])].map(f => f.src));
  for (const f of [...previous[name].webp, ...previous[name].avif]) {
    if (!keep.has(f.src)) await fs.rm(path.join(root, "public", f.src), { force: true });
  }
}
const json = JSON.stringify(manifest, null, 2) + "\n";
let current = "";
try { current = await fs.readFile(manifestPath, "utf8"); } catch {}
if (current !== json) await fs.writeFile(manifestPath, json);
