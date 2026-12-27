import { ForestImage } from "./forest-image";

// A continuous forest behind every section keeps the page visually connected.
export function ForestJungle() {
  return (
    <div className="forest-jungle" aria-hidden="true">
      <ForestImage name="rainforest" className="forest-jungle-photo" />
      <div className="forest-jungle-light" />
      <div className="forest-jungle-mist forest-jungle-mist-a" />
      <div className="forest-jungle-mist forest-jungle-mist-b" />
    </div>
  );
}
