/**
 * La 3D n'est utile que sur un écran assez large, avec WebGL, et sans mode économie
 * de données : sur mobile, la chambre devient un décor CSS léger.
 */
export function chambre3DPossible() {
  if (typeof window === "undefined") return false;
  try {
    const c = document.createElement("canvas");
    const webgl = !!(c.getContext("webgl2") || c.getContext("webgl"));
    const econome = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData === true;
    return webgl && !econome && window.matchMedia("(min-width: 48rem)").matches;
  } catch {
    return false;
  }
}
