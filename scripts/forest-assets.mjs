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
  const dayPhoto = name.endsWith("-day");
  const hash = createHash("sha256").update(await fs.readFile(source)).update(dayPhoto ? "v4-day-detail" : "v3-cinema").digest("hex");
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
  // Photographic scenes are presented up to 4K. Sources below that are
  // reconstructed with a detail-preserving upscale, not left soft on retina screens.
  const photo = !foliage && !isCustom;
  const max = photo ? 3840 : Math.min(meta.width, 3840);
  const widths = [...new Set([640, 1024, 1920, 2560, 3840].filter(w => w < max).concat(max))];
  const entry = {
    hash,
    width: meta.width,
    height: meta.height,
    custom: isCustom,
    webp: [],
    avif: [],
  };
  for (const width of widths) {
    for (const format of foliage ? ["webp"] : ["webp", "avif"]) {
      const file = `${name}-${width}.${format}`;
      const dest = path.join(out, file);
      let pipeline = sharp(source).rotate();
      if (width > meta.width) {
        pipeline = pipeline.resize({ width, kernel: "lanczos3" });
        pipeline = dayPhoto
          ? pipeline.modulate({ saturation: 1.08 }).linear(1.14, -12).sharpen({ sigma: 1.2, m1: 0.95, m2: 2.5 })
          : pipeline.sharpen({ sigma: 0.7, m1: 0.5, m2: 1.8 });
      } else {
        pipeline = pipeline.resize({ width, withoutEnlargement: true });
        if (dayPhoto) pipeline = pipeline.sharpen({ sigma: 0.65, m1: 0.45, m2: 1.5 });
      }
      if (format === "webp") await pipeline.webp({ quality: width >= 2560 ? 80 : 84, effort: 4 }).toFile(dest);
      else await pipeline.avif({ quality: width >= 2560 ? 52 : 58, effort: 3 }).toFile(dest);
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
