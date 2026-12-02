export const numero = (n: number) => String(n).padStart(3, "0");

export function romain(n: number): string {
  const t: [number, string][] = [
    [1000, "M"], [900, "CM"], [500, "D"], [400, "CD"], [100, "C"], [90, "XC"],
    [50, "L"], [40, "XL"], [10, "X"], [9, "IX"], [5, "V"], [4, "IV"], [1, "I"],
  ];
  let s = "";
  for (const [v, l] of t) while (n >= v) { s += l; n -= v; }
  return s;
}

/** Nom de view-transition valide pour un identifiant de fiche. */
export const vt = (prefixe: string, id: string) =>
  `${prefixe}-${id.replace(/[^a-zA-Z0-9_-]/g, "_")}`;

/** Espaces insécables de la typographie française (8 °C, « … », ponctuation haute). */
export const typo = (s: string) =>
  s
    .replace(/(\d) (?=°|%|€)/g, "$1 ")
    .replace(/ ([;:!?»])/g, " $1")
    .replace(/« /g, "« ");

export const mouvementReduit = () =>
  typeof window !== "undefined" &&
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;
