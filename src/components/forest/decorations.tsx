import { ForestImage } from "./forest-image";
import { SectionLandscape } from "./section-landscape";

export function ForestDivider({ flip = false }: { flip?: boolean }) {
  return (
    <div aria-hidden="true" className={`forest-divider ${flip ? "is-flipped" : ""}`}>
      <div className="forest-divider-scene">
        <ForestImage name="rainforest" className="forest-divider-photo" sizes="100vw" />
      </div>
      <div className="forest-divider-left" data-forest-parallax="18">
        <div className="forest-sway">
          <ForestImage name="foliage-left" sizes="(max-width: 767px) 55vw, 30vw" />
        </div>
      </div>
      <div className="forest-divider-right" data-forest-parallax="24">
        <div className="forest-sway forest-sway-delayed">
          <ForestImage name="foliage-right" sizes="(max-width: 767px) 55vw, 30vw" />
        </div>
      </div>
    </div>
  );
}

export function ForestEdges({ variant = "default" }: { variant?: "default" | "canopy" }) {
  return (
    <div aria-hidden="true" className={`forest-edges forest-edges-${variant}`}>
      <SectionLandscape name={variant === "canopy" ? "arches" : "rainforest"} />
      {variant === "canopy" && (
        <div className="forest-edge-canopy" data-forest-parallax="20">
          <ForestImage name="canopy" />
        </div>
      )}
      <div className="forest-edge forest-edge-left" data-forest-parallax="35">
        <div className="forest-sway">
          <ForestImage name="foliage-left" sizes="(max-width: 767px) 35vw, 22vw" />
        </div>
      </div>
      <div className="forest-edge forest-edge-right" data-forest-parallax="45">
        <div className="forest-sway forest-sway-delayed">
          <ForestImage name="foliage-right" sizes="(max-width: 767px) 35vw, 22vw" />
        </div>
      </div>
    </div>
  );
}
