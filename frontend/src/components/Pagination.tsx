import { ChevronLeft, ChevronRight } from "lucide-react";
import { useMemo } from "react";
import { useSearchParams } from "react-router-dom";

/**
 * Découpe une liste en pages. La page courante est gardée dans l'adresse (?page=2),
 * pour qu'un retour arrière ou un lien partagé retombe sur la même page.
 */
export function usePagination<T>(elements: T[], parPage = 6, cle = "page") {
  const [params, setParams] = useSearchParams();
  const pages = Math.max(1, Math.ceil(elements.length / parPage));
  const demandee = Number(params.get(cle)) || 1;
  const page = Math.min(Math.max(1, demandee), pages);

  const visibles = useMemo(
    () => elements.slice((page - 1) * parPage, page * parPage),
    [elements, page, parPage],
  );

  const allerA = (p: number) =>
    setParams(
      (prev) => {
        const suite = new URLSearchParams(prev);
        if (p <= 1) suite.delete(cle);
        else suite.set(cle, String(p));
        return suite;
      },
      { replace: false },
    );

  return { visibles, page, pages, allerA, total: elements.length };
}

/** Numéros à afficher : 1 … 4 5 6 … 12 quand il y a beaucoup de pages. */
function numeros(page: number, pages: number): (number | "…")[] {
  if (pages <= 7) return Array.from({ length: pages }, (_, i) => i + 1);
  const autour = [page - 1, page, page + 1].filter((p) => p > 1 && p < pages);
  return [1, ...(autour[0] > 2 ? ["…" as const] : []), ...autour, ...(autour.at(-1)! < pages - 1 ? ["…" as const] : []), pages];
}

const bouton =
  "grid size-10 cursor-pointer place-items-center border text-[0.95rem] transition-colors disabled:cursor-not-allowed disabled:opacity-30";

export default function Pagination({
  page,
  pages,
  onChange,
  cible,
}: {
  page: number;
  pages: number;
  onChange: (p: number) => void;
  /** id de la liste, pour y remonter après un changement de page. */
  cible?: string;
}) {
  if (pages <= 1) return null;

  const changer = (p: number) => {
    onChange(p);
    if (cible) document.getElementById(cible)?.scrollIntoView({ block: "start" });
  };

  return (
    <nav aria-label="Pages" className="mt-8 flex flex-wrap items-center justify-center gap-2">
      <button
        type="button"
        onClick={() => changer(page - 1)}
        disabled={page === 1}
        className={`${bouton} border-trait text-os-2 hover:border-os-3`}
        aria-label="Page précédente"
      >
        <ChevronLeft size={16} aria-hidden="true" />
      </button>

      {numeros(page, pages).map((n, i) =>
        n === "…" ? (
          <span key={`e${i}`} className="px-1 text-os-3" aria-hidden="true">
            …
          </span>
        ) : (
          <button
            key={n}
            type="button"
            onClick={() => changer(n)}
            aria-current={n === page ? "page" : undefined}
            aria-label={`Page ${n}`}
            className={`${bouton} ${
              n === page ? "border-laiton bg-laiton/15 text-laiton-clair" : "border-trait text-os-2 hover:border-os-3"
            }`}
          >
            {n}
          </button>
        ),
      )}

      <button
        type="button"
        onClick={() => changer(page + 1)}
        disabled={page === pages}
        className={`${bouton} border-trait text-os-2 hover:border-os-3`}
        aria-label="Page suivante"
      >
        <ChevronRight size={16} aria-hidden="true" />
      </button>
    </nav>
  );
}