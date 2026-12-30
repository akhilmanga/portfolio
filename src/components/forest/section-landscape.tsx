"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { ForestImage } from "./forest-image";

export function SectionLandscape({ name }: { name: "rainforest" | "arches" }) {
  const host = useRef<HTMLDivElement>(null);
  const [bands, setBands] = useState(1);

  useLayoutEffect(() => {
    const section = host.current?.closest("section");
    if (!section) return;
    const measure = () => {
      const height = section.getBoundingClientRect().height;
      const view = Math.max(window.innerHeight, 560);
      setBands(Math.max(1, Math.min(4, Math.round(height / (view * 0.82)))));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(section);
    window.addEventListener("resize", measure);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, []);

  return (
    <div
      ref={host}
      className="forest-section-landscape"
      data-scene={name}
      style={{ ["--bands" as string]: String(bands) }}
    >
      <ForestImage name={name} className="forest-section-photo" sizes="100vw" />
      <div className="forest-section-bands">
        {Array.from({ length: bands }, (_, index) => (
          <ForestImage
            key={index}
            name={name}
            className="forest-section-band"
            sizes="100vw"
          />
        ))}
      </div>
    </div>
  );
}
