import type { Affirmation } from "../../../types";

export default function ResumeEnquete({ affirmation }: { affirmation: Affirmation | null }) {
  const criteres = affirmation?.evaluation.criteres ?? [];
  const presents = criteres.filter((critere) => critere.documente);
  const manquants = criteres.filter((critere) => !critere.documente);

  return (
    <section aria-labelledby="resume-enquete" className="mb-12 border border-trait bg-onyx/80 p-6 sm:p-9">
      <h2 id="resume-enquete" className="font-serif text-4xl text-os">L’enquête en bref</h2>
      {affirmation ? (
        <>
          <blockquote className="mt-4 border-l-2 border-laiton pl-4 font-serif text-2xl text-os">« {affirmation.enonce} »</blockquote>
          <div className="mt-7 grid gap-6 border-t border-trait pt-6 sm:grid-cols-2">
            <div>
              <h3 className="font-semibold text-laiton-clair">Ce que le texte précise</h3>
              {presents.length ? <ul className="mt-2 list-disc pl-5 text-os-2">{presents.map((c) => <li key={c.cle}>{c.libelle}</li>)}</ul>
                : <p className="mt-2 text-os-2">Aucun des critères documentaires n’est renseigné dans le texte.</p>}
            </div>
            <div>
              <h3 className="font-semibold text-cyan-pale">Ce qu’il reste à vérifier</h3>
              {manquants.length ? <ul className="mt-2 list-disc pl-5 text-os-2">{manquants.map((c) => <li key={c.cle}>{c.question}</li>)}</ul>
                : <p className="mt-2 text-os-2">Consulter les sources et vérifier que leurs données appuient l’affirmation.</p>}
            </div>
          </div>
        </>
      ) : <p className="mt-4 text-os-2">Le scanner n’a relevé aucune affirmation factuelle à examiner.</p>}
    </section>
  );
}

