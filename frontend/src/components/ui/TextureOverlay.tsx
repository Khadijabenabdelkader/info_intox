import { useId } from "react";

export default function TextureOverlay() {
  const id = useId();
  return <div className="gallery-texture pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
    <svg className="absolute inset-0 h-full w-full opacity-[.03] mix-blend-overlay">
      <filter id={id} x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".87" numOctaves="2" stitchTiles="stitch" /></filter>
      <rect width="100%" height="100%" fill="white" filter={`url(#${id})`} />
    </svg>
  </div>;
}

