import { ForestImage } from "./forest-image";

export function ForestDivider({ flip = false }: { flip?: boolean }) {
  return (
    <div aria-hidden="true" className={`forest-divider ${flip ? "is-flipped" : ""}`}>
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
      <div className="forest-divider-center">
        <span className="forest-divider-line" />
        <svg viewBox="0 0 32 32" className="h-6 w-6">
          <path d="M6 26C6 12 15 5 27 5c0 14-7 22-21 21Z" fill="#123d25" stroke="#34d399" strokeWidth="1" />
          <path d="M6 26 22 10M13 19l-1-7m1 7 7 1" stroke="#34d399" strokeWidth="1" />
        </svg>
        <span className="forest-divider-line" />
      </div>
    </div>
  );
}

export function ForestEdges({ variant = "default" }: { variant?: "default" | "canopy" }) {
  return (
    <div aria-hidden="true" className={`forest-edges forest-edges-${variant}`}>
      <div className="forest-section-landscape">
        <ForestImage name={variant === "canopy" ? "arches" : "rainforest"} className="forest-section-photo" />
      </div>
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
