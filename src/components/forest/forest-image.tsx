import assets from "@/lib/forest-assets.json";

export type ForestAssetName = keyof typeof assets;

export function forestAsset(name: ForestAssetName) {
  return assets[name];
}

export function nightAsset(name: ForestAssetName): ForestAssetName {
  if (name === "rainforest") {
    return assets.rainforest.custom && !assets.night.custom ? "rainforest" : "night";
  }
  return name;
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
  const resolved = nightAsset(name);
  const asset = assets[resolved];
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
        data-forest-image={resolved}
      />
    </picture>
  );
}
