# Custom forest images

Place optional replacement images in this directory, then run `bun run dev` or `bun run build`.

- `rainforest.webp`: opening rainforest. A 16:9 image, up to 3840 × 2160, works best.
- `arches.webp`: AI Safety and Projects landscape. Use a 16:9 image.
- `night.webp`: optional replacement for the dark forest night opening. A custom `rainforest.webp` is also used for the night opening when `night.webp` is absent.
- `rainforest-day.webp`: opening rainforest for the daytime rain theme.
- `arches-day.webp`: AI Safety and Projects landscape for the daytime rain theme.
- `foliage-left.webp`, `foliage-right.webp`, `canopy.webp`: optional transparent foliage layers.

WebP, AVIF, JPG, JPEG, and PNG are supported. The build automatically creates responsive WebP and AVIF versions. If no custom image is present, the site uses the included forest images.

All landscapes use centered cover cropping. Replacement landscapes receive the same green color grading, mist, light, and foliage movement. Water-specific animation is enabled only for the original rainforest image, whose waterfall positions are known.

Commit the generated files and `src/lib/forest-assets.json` after adding or removing custom images.
