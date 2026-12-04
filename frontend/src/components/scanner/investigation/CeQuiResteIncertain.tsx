import { HelpCircle } from "lucide-react";
import type { AnalyzeResponse, PointIncertain } from "../../../types";

/**
 * « Ce qui reste incertain » : construit par le serveur à partir des résultats réels de CE texte
 * (backend/app/services/incertitudes.py), jamais à partir d'avertissements génériques. Chaque point
 * dit l'affirmation, son statut, la raison, la source ou le service en cause, et ce qui permettrait
 * de trancher. Une analyse archivée avant le moteur 4 n'a pas cette liste : rien n'est inventé ici.
 */
export default function CeQuiResteIncertain({ r, onChoisir }: { r: AnalyzeResponse; onChoisir: (id: number) => void }) {
  const points = r.incertitudes;
  const verifie = r.verifie ?? [];
  if (!points) return null; // ancienne analyse : la section « Les vides » et le verdict restent disponibles
  const importants = points.filter((p) => p.importance === "importante");
  const secondaires = points.filter((p) => p.importance !== "importante");
  const numero = new Map(r.affirmations.map((a, i) => [a.id, i + 1]));

  return (
    <section aria-labelledby="incertain-titre" className="mb-12 border border-trait bg-onyx/60 p-6 sm:p-9">
      <p className="font-mono text-micro tracking-catalogue text-os-3 uppercase">Bilan de la vérification</p>
      <h2 id="incertain-titre" className="mt-2 flex items-center gap-3 font-serif text-3xl text-os">
        <HelpCircle size={22} className="text-cyan-pale" aria-hidden="true" /> Ce qui reste incertain
      </h2>
      {points.length === 0 ? (
        <p className="mt-4 text-os-2">Chaque affirmation repérée a pu être confrontée à une source, sans point resté ouvert.</p>
      ) : (
        <>
          <Liste points={importants} numero={numero} onChoisir={onChoisir} />
          {secondaires.length > 0 && (
            <details className="group mt-5">
              <summary className="cursor-pointer font-mono text-micro tracking-catalogue text-os-3 uppercase hover:text-os-2">
                {secondaires.length} point{secondaires.length > 1 ? "s" : ""} secondaire{secondaires.length > 1 ? "s" : ""}
              </summary>
              <Liste points={secondaires} numero={numero} onChoisir={onChoisir} />
            </details>
          )}
        </>
      )}
      {verifie.length > 0 && (
        <div className="mt-8">
          <h3 className="font-mono text-micro tracking-catalogue text-os-3 uppercase">Ce qui a été réellement vérifié</h3>
          <ul className="mt-3 grid gap-1.5 text-[0.92rem]/relaxed text-os-2">
            {verifie.map((v, i) => (
              <li key={i}>{v}</li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

function Liste({
  points,
  numero,
  onChoisir,
}: {
  points: PointIncertain[];
  numero: Map<number, number>;
  onChoisir: (id: number) => void;
}) {
  if (!points.length) return null;
  return (
    <ul className="mt-5 border-t border-trait">
      {points.map((p, i) => (
        <li key={i} className="grid gap-x-6 gap-y-1.5 border-b border-trait py-4 sm:grid-cols-[11rem_1fr]">
          <p className="font-mono text-micro tracking-catalogue uppercase">
            <span className={p.importance === "importante" ? "text-vermillon" : "text-os-3"}>{p.statut}</span>
            {p.affirmation_id != null && numero.has(p.affirmation_id) && (
              <button
                type="button"
                onClick={() => onChoisir(p.affirmation_id as number)}
                className="mt-1 block cursor-pointer text-laiton hover:text-laiton-clair"
              >
                A{numero.get(p.affirmation_id)}
              </button>
            )}
          </p>
          <div className="text-[0.95rem]/relaxed">
            {p.affirmation && <q className="block font-serif text-[1.1rem]/snug text-os">{p.affirmation}</q>}
            <p className="mt-1 text-os-2">{p.raison}</p>
            {p.service && <p className="mt-1 text-[0.85rem] text-os-3">Source ou service : {p.service}</p>}
            <p className="mt-1.5 text-[0.9rem] text-cyan-pale">
              <span className="text-os-3">Pour trancher : </span>
              {p.pour_verifier}
            </p>
          </div>
        </li>
      ))}
    </ul>
  );
}
