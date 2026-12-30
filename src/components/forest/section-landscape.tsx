import { ForestImage } from "./forest-image";

export function SectionLandscape({ name }: { name: "rainforest" | "arches" }) {
  return (
    <div className="forest-section-landscape" data-scene={name}>
      <ForestImage name={name} className="forest-section-photo" sizes="100vw" />
    </div>
  );
}
