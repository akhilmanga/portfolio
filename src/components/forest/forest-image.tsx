import assets from "@/lib/forest-assets.json";

export type ForestAssetName = keyof typeof assets;

export function forestAsset(name: ForestAssetName) {
  return assets[name];
}

export function ForestImage({
  name,
  className = "",
  priority = false,
  sizes = "100vw",
}: {
  name: ForestAssetName;
  className?: string;
  priority?: boolean;
  sizes?: string;
}) {
  const asset = assets[name];
  const fallback = asset.webp[asset.webp.length - 1];
  return (
    <picture className="forest-picture">
      {asset.avif.length > 0 && (
        <source
          type="image/avif"
          srcSet={asset.avif.map((v) => `${v.src} ${v.width}w`).join(", ")}
          sizes={sizes}
        />
      )}
      <img
        src={fallback.src}
        srcSet={asset.webp.map((v) => `${v.src} ${v.width}w`).join(", ")}
        sizes={sizes}
        width={asset.width}
        height={asset.height}
        alt=""
        aria-hidden="true"
        loading={priority ? "eager" : "lazy"}
        fetchPriority={priority ? "high" : "auto"}
        decoding="async"
        className={className}
        style={name === "arches" ? { objectPosition: "50% 18%" } : undefined}
      />
    </picture>
  );
}
