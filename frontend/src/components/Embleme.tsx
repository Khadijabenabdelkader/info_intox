import type { CleCollection } from "./collections";

/** Emblème de chaque collection : un anneau plein, en pointillés, ou brisé. */
export default function Embleme({ cle, className = "size-24" }: { cle: CleCollection; className?: string }) {
  return (
    <svg viewBox="0 0 120 120" className={`${className} overflow-visible`} aria-hidden="true">
      <circle cx="60" cy="60" r="44" fill="none" stroke="currentColor" strokeOpacity="0.25" />
      {cle === "verified" && <circle cx="60" cy="60" r="34" fill="none" stroke="currentColor" strokeWidth="2" />}
      {cle === "uncertain" && <circle cx="60" cy="60" r="34" fill="none" stroke="currentColor" strokeWidth="2" strokeDasharray="4 7" />}
      {cle === "contested" && (
        <>
          <path d="M60 26 A34 34 0 0 1 94 60" fill="none" stroke="currentColor" strokeWidth="2" />
          <path d="M60 94 A34 34 0 0 1 26 60" fill="none" stroke="currentColor" strokeWidth="2" />
        </>
      )}
      <circle cx="60" cy="60" r="5" fill="currentColor" />
    </svg>
  );
}
