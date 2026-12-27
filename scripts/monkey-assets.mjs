import fs from "node:fs/promises";
import sharp from "sharp";

// Poses are derived from assets/monkey/reference.jpg, supplied by the site owner.
// Anchor coordinates are normalized positions where the monkey meets the branch.
const poses = {
  neutral: [0.385, 0.49],
  bored: [0.375, 0.49],
  grin: [0.385, 0.49],
  scratch: [0.385, 0.49],
  think: [0.385, 0.49],
  "banana-hold": [0.355, 0.46],
  "banana-eat": [0.355, 0.50],
  "climb-a": [0.335, 0.48],
  "climb-b": [0.465, 0.48],
  "down-a": [0.385, 0.55],
  "down-b": [0.385, 0.50],
  "climb-c": [0.36, 0.48],
  "down-c": [0.45, 0.50],
  present: [0.385, 0.49],
  "walk-a": [0.60, 0.698],
  "walk-b": [0.58, 0.710],
  "walk-c": [0.56, 0.707],
  hang: [0.50, 0.10],
  "wave-a": [0.52, 0.855],
  "wave-b": [0.52, 0.855],
  leap: [0.51, 0.48],
  crouch: [0.55, 0.712],
  kick: [0.50, 0.48],
  tuck: [0.50, 0.50],
};

const clamp = (v) => Math.max(0, Math.min(1, v));
const manifest = {};
await fs.mkdir("public/images/monkey", { recursive: true });

for (const [name, anchor] of Object.entries(poses)) {
  const { data, info } = await sharp(`assets/monkey/${name}.jpg`)
    .removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width, height } = info;
  const bg = [data[0], data[1], data[2]];
  const bgKey = Math.min(bg[0], bg[2]) - bg[1];
  const out = Buffer.alloc(width * height * 4);
  let minX = width, minY = height, maxX = 0, maxY = 0;

  for (let i = 0; i < width * height; i++) {
    const r = data[i * 3], g = data[i * 3 + 1], b = data[i * 3 + 2];
    const key = Math.min(r, b) - g;
    const alpha = 1 - clamp((key - 35) / Math.max(1, bgKey - 75));
    let rgb = [r, g, b];
    if (alpha > 0 && alpha < 1) {
      rgb = rgb.map((v, c) => clamp((v - (1 - alpha) * bg[c]) / 255 / alpha) * 255);
    }
    // Remove residual magenta spill from fur edges.
    if (alpha > 0) {
      const spill = Math.min(rgb[0], rgb[2]) - rgb[1];
      if (spill > 12) {
        rgb[0] -= spill - 12;
        rgb[2] -= spill - 12;
      }
    }
    out[i * 4] = Math.round(rgb[0]);
    out[i * 4 + 1] = Math.round(rgb[1]);
    out[i * 4 + 2] = Math.round(rgb[2]);
    out[i * 4 + 3] = Math.round(alpha * 255);
    if (alpha > 0.15) {
      const x = i % width, y = Math.floor(i / width);
      minX = Math.min(minX, x); maxX = Math.max(maxX, x);
      minY = Math.min(minY, y); maxY = Math.max(maxY, y);
    }
  }

  minX = Math.max(0, minX - 4); minY = Math.max(0, minY - 4);
  maxX = Math.min(width - 1, maxX + 4); maxY = Math.min(height - 1, maxY + 4);
  const w = maxX - minX + 1, h = maxY - minY + 1;
  const cropped = await sharp(out, { raw: { width, height, channels: 4 } })
    .extract({ left: minX, top: minY, width: w, height: h }).png().toBuffer();

  // Preserve the common scale of the source images across animation frames.
  const scale = 1;
  const targetW = Math.max(1, Math.round(w * scale));
  const targetH = Math.max(1, Math.round(h * scale));
  await sharp(cropped).resize(targetW, targetH).webp({ quality: 90, alphaQuality: 100 })
    .toFile(`public/images/monkey/${name}.webp`);
  await sharp(cropped).resize(Math.round(targetW / 2), Math.round(targetH / 2)).webp({ quality: 88, alphaQuality: 100 })
    .toFile(`public/images/monkey/${name}-small.webp`);

  manifest[name] = {
    src: `/images/monkey/${name}.webp`,
    small: `/images/monkey/${name}-small.webp`,
    width: targetW,
    height: targetH,
    size: Number((w / width).toFixed(4)),
    anchorX: Number(((anchor[0] * width - minX) / w).toFixed(4)),
    anchorY: Number(((anchor[1] * height - minY) / h).toFixed(4)),
  };
}
// Extract the mossy spiral branch and make its vertical ends blend seamlessly.
{
  const { data, info } = await sharp("assets/monkey/branch.jpg")
    .removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width, height } = info;
  const bg = [data[0], data[1], data[2]];
  const bgKey = Math.min(bg[0], bg[2]) - bg[1];
  const left = Math.round(width * 0.34);
  const right = Math.round(width * 0.66);
  const w = right - left;
  const start = Math.round(height * 0.12);
  const overlap = Math.round(height * 0.10);
  const h = height - start - overlap;
  const rgba = Buffer.alloc(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    const r = data[i * 3], g = data[i * 3 + 1], b = data[i * 3 + 2];
    const key = Math.min(r, b) - g;
    const alpha = 1 - clamp((key - 35) / Math.max(1, bgKey - 75));
    let rgb = [r, g, b];
    if (alpha > 0 && alpha < 1) {
      rgb = rgb.map((v, c) => clamp((v - (1 - alpha) * bg[c]) / 255 / alpha) * 255);
    }
    if (alpha > 0) {
      const spill = Math.min(rgb[0], rgb[2]) - rgb[1];
      if (spill > 12) {
        rgb[0] -= spill - 12;
        rgb[2] -= spill - 12;
      }
    }
    rgba[i * 4] = Math.round(rgb[0]);
    rgba[i * 4 + 1] = Math.round(rgb[1]);
    rgba[i * 4 + 2] = Math.round(rgb[2]);
    rgba[i * 4 + 3] = Math.round(alpha * 255);
  }
  const out = Buffer.alloc(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = ((start + y) * width + left + x) * 4;
      const j = (y * w + x) * 4;
      if (y < overlap) {
        const k = ((start + h + y) * width + left + x) * 4;
        const t = y / overlap;
        const a1 = rgba[k + 3] / 255, a2 = rgba[i + 3] / 255;
        const alpha = a1 * (1 - t) + a2 * t;
        for (let c = 0; c < 3; c++) {
          out[j + c] = alpha > 0 ? Math.round((rgba[k + c] * a1 * (1 - t) + rgba[i + c] * a2 * t) / alpha) : 0;
        }
        out[j + 3] = Math.round(alpha * 255);
      } else {
        rgba.copy(out, j, i, i + 4);
      }
    }
  }
  await sharp(out, { raw: { width: w, height: h, channels: 4 } })
    .webp({ quality: 90, alphaQuality: 100 }).toFile("public/images/monkey/branch.webp");
}
// Horizontal branch: crop the empty area and blend the ends for seamless tiling.
{
  const { data, info } = await sharp("assets/monkey/horizontal-branch.jpg")
    .removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width, height } = info;
  const bg = [data[0], data[1], data[2]];
  const bgKey = Math.min(bg[0], bg[2]) - bg[1];
  const top = Math.round(height * 0.29);
  const h = Math.round(height * 0.38);
  const overlap = Math.round(width * 0.08);
  const w = width - overlap;
  const rgba = new Float32Array(width * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < width; x++) {
      const i = ((top + y) * width + x) * 3;
      const r = data[i], g = data[i + 1], b = data[i + 2];
      const key = Math.min(r, b) - g;
      const alpha = 1 - clamp((key - 35) / Math.max(1, bgKey - 75));
      let rgb = [r, g, b];
      if (alpha > 0 && alpha < 1) {
        rgb = rgb.map((v, c) => clamp((v - (1 - alpha) * bg[c]) / 255 / alpha) * 255);
      }
      const spill = Math.min(rgb[0], rgb[2]) - rgb[1];
      if (alpha > 0 && spill > 12) {
        rgb[0] -= spill - 12;
        rgb[2] -= spill - 12;
      }
      const j = (y * width + x) * 4;
      rgba[j] = rgb[0]; rgba[j + 1] = rgb[1]; rgba[j + 2] = rgb[2]; rgba[j + 3] = alpha;
    }
  }
  const out = Buffer.alloc(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * width + x) * 4;
      const j = (y * w + x) * 4;
      if (x < overlap) {
        const k = (y * width + w + x) * 4;
        const t = x / overlap;
        const a1 = rgba[k + 3] * (1 - t), a2 = rgba[i + 3] * t;
        const a = a1 + a2;
        for (let c = 0; c < 3; c++) out[j + c] = a > 0 ? Math.round((rgba[k + c] * a1 + rgba[i + c] * a2) / a) : 0;
        out[j + 3] = Math.round(a * 255);
      } else {
        for (let c = 0; c < 3; c++) out[j + c] = Math.round(rgba[i + c]);
        out[j + 3] = Math.round(rgba[i + 3] * 255);
      }
    }
  }
  await sharp(out, { raw: { width: w, height: h, channels: 4 } })
    .webp({ quality: 92, alphaQuality: 100 }).toFile("public/images/monkey/horizontal-branch.webp");
}
await fs.writeFile("src/lib/monkey-assets.json", JSON.stringify(manifest, null, 2) + "\n");

const names = Object.keys(manifest);
const composites = [];
for (let i = 0; i < names.length; i++) {
  const input = await sharp(`public/images/monkey/${names[i]}.webp`)
    .resize(220, 260, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer();
  composites.push({ input, left: (i % 4) * 240 + 10, top: Math.floor(i / 4) * 270 + 5 });
}
await sharp({ create: { width: 960, height: Math.ceil(names.length / 4) * 270, channels: 4, background: "#183b2b" } })
  .composite(composites).png().toFile("/tmp/monkey-contact.png");
