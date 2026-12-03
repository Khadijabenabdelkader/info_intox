import { useState } from "react";
import type { AnalyzeResponse } from "../../../types";
import Chapitre from "./Chapitre";
import { lacunesDe, numeroAff, type Lacune } from "./derive";

/** Une ligne caviardée : la barre se lève au survol, au focus ou au clic. */
function Caviarde({ l }: { l: Lacune }) {
  const [ouvert, setOuvert] = useState(false);
  const { affirmation: a, critere: c } = l;
  return (
    <li className="grid gap-x-6 gap-y-2 border-t border-trait py-5 sm:grid-cols-[9rem_1fr]">
      <p className="font-mono text-micro tracking-catalogue uppercase">
        <span className="text-laiton">A{numeroAff(a)}</span>
        <span className="text-os-3"> · {c.libelle}</span>
      </p>
      <button
        type="button"
        onClick={() => setOuvert((o) => !o)}
        aria-expanded={ouvert}
        className="group relative min-h-16 cursor-pointer overflow-hidden text-left"
      >
        <span className="block pr-2">
          <span className="block font-serif text-[1.2rem]/snug text-os">{c.question}</span>
          <span className="mt-1 block text-[0.92rem]/relaxed text-os-2">{c.explication}</span>
        </span>
        <span
          className={`absolute inset-0 flex items-center bg-[repeating-linear-gradient(135deg,#050504_0_6px,#0b0a08_6px_12px)] px-4 transition-transform duration-700 ease-theatral group-hover:translate-x-full group-focus-visible:translate-x-full ${
            ouvert ? "translate-x-full" : ""
          }`}
          aria-hidden="true"
        >
          <span className="font-mono text-micro tracking-[0.3em] text-vermillon/80 uppercase">
            {c.non_verifie ? "[ signalée — introuvable dans le texte ]" : `[ ${c.libelle.toLowerCase()} — absente du texte ]`}
          </span>
        </span>
      </button>
    </li>
  );
}

export default function Vides({ r }: { r: AnalyzeResponse }) {
  const lacunes = lacunesDe(r);
  const [verifies, setVerifies] = useState<Set<number>>(new Set());
  const basculer = (i: number) =>
    setVerifies((s) => {
      const n = new Set(s);
      if (n.has(i)) n.delete(i);
      else n.add(i);
      return n;
    });

  return (
    <Chapitre
      id="dossier-vides"
      numero="05"
      repliable
      ouvertAuDepart
      code="Preuves manquantes"
      titre={
        <>
          Les vides du <em className="text-laiton-clair">dossier</em>
        </>
      }
      chapo="Là où une preuve devrait se trouver, le document est caviardé. Levez chaque bande pour lire ce qui manque — puis ce qu’il faudrait aller vérifier ailleurs."
    >
      <div className="grid gap-16 lg:grid-cols-12 lg:gap-x-6">
        <div className="lg:col-span-7">
          <p className="font-mono text-micro tracking-catalogue text-os-3 uppercase">
            Preuves manquantes · {lacunes.length}
          </p>
          {lacunes.length === 0 ? (
            <p className="mt-5 font-serif text-[1.5rem]/snug text-os-2">
              {r.affirmations.length
                ? "Aucun vide : chaque affirmation réunit source, méthode et portée dans le texte."
                : "Aucune affirmation n’a été isolée : il n’y a pas de preuve attendue à relever."}
            </p>
          ) : (
            <ul className="mt-3">
              {lacunes.map((l) => (
                <Caviarde key={`${l.affirmation.id}-${l.critere.cle}`} l={l} />
              ))}
            </ul>
          )}
        </div>

        <div className="lg:col-span-5">
          <p className="font-mono text-micro tracking-catalogue text-os-3 uppercase">
            Requêtes aux archives · {r.a_verifier.length}
          </p>
          {r.a_verifier.length === 0 ? (
            <p className="mt-5 text-[0.95rem] text-os-3 italic">Aucune vérification extérieure n’a été proposée.</p>
          ) : (
            <ol className="mt-3">
              {r.a_verifier.map((v, i) => {
                const fait = verifies.has(i);
                return (
                  <li key={i} className="border-t border-trait py-5">
                    <div className="flex items-start gap-4">
                      <span className="pt-1 font-mono text-micro text-laiton tabular-nums">REQ-{String(i + 1).padStart(2, "0")}</span>
                      <div className="min-w-0 flex-1">
                        <p className={`font-serif text-[1.2rem]/snug transition-colors ${fait ? "text-os-3 line-through decoration-1" : "text-os"}`}>
                          {v.element}
                        </p>
                        {v.raison && <p className="mt-1 text-[0.9rem]/relaxed text-os-2">{v.raison}</p>}
                        <button
                          type="button"
                          onClick={() => basculer(i)}
                          aria-pressed={fait}
                          className="mt-3 inline-flex cursor-pointer items-center gap-2 font-mono text-micro tracking-catalogue text-os-3 uppercase transition-colors hover:text-os"
                        >
                          <span className={`grid size-3.5 place-items-center border ${fait ? "border-laiton-clair bg-laiton-clair text-onyx" : "border-os-3"}`} aria-hidden="true">
                            {fait ? "✓" : ""}
                          </span>
                          {fait ? "Vérifié par vous" : "Je l’ai vérifié"}
                        </button>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ol>
          )}

          {r.controle.details.length > 0 && (
            <div className="mt-10 border-t border-dashed border-os-3/50 pt-5">
              <p className="font-mono text-micro tracking-catalogue text-os-3 uppercase">
                Pièces écartées par le contrôle · {r.controle.extraits_rejetes}
              </p>
              <ul className="mt-3 grid gap-2 text-[0.88rem] text-os-3">
                {r.controle.details.map((d, i) => (
                  <li key={i} className="line-through decoration-os-3/40">
                    {d}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>
    </Chapitre>
  );
}