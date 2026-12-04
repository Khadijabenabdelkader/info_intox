import { AlertTriangle, ArrowRight, BookOpen, ExternalLink, FileText } from "lucide-react";
import type { Affirmation, AnalyzeResponse, ContenuConsulte, OrigineSource, PointVerifie, ReferenceBiblio, StatutVerification } from "../../../types";
import { numeroAff } from "./derive";

/** Couleur et sens de chaque statut (classes Tailwind complètes, détectables à la compilation). */
const STATUTS_VERIF: Record<StatutVerification, { nom: string; texte: string; bordure: string; fond: string; sens: string }> = {
  confirmee: {
    nom: "Confirmée",
    texte: "text-laiton-clair",
    bordure: "border-laiton-clair",
    fond: "bg-laiton-clair",
    sens: "La source consultée dit la même chose.",
  },
  partiellement_confirmee: {
    nom: "Partiellement confirmée",
    texte: "text-cyan-pale",
    bordure: "border-cyan-pale",
    fond: "bg-cyan-pale",
    sens: "Une partie est établie par la source, une autre n’y figure pas.",
  },
  contredite: {
    nom: "Contredite",
    texte: "text-vermillon",
    bordure: "border-vermillon",
    fond: "bg-vermillon",
    sens: "La source établit autre chose : valeur, date ou conclusion différente.",
  },
  non_verifiable: {
    nom: "Non vérifiable",
    texte: "text-os-2",
    bordure: "border-os-3",
    fond: "bg-os-3",
    sens: "Aucune source consultée ne traite de ce point. Ce n’est pas une preuve de fausseté.",
  },
  source_insuffisante: {
    nom: "Source insuffisante",
    texte: "text-vermillon/80",
    bordure: "border-vermillon/60 border-dashed",
    fond: "bg-vermillon/60",
    sens: "La source rattachée touche le sujet sans établir ce résultat.",
  },
};

/** D'où vient chaque passage cité. */
const PROVENANCE: Record<OrigineSource, string> = {
  crossref: "Crossref",
  editeur: "Page de l’éditeur",
  europepmc: "Europe PMC",
  musee: "Dossier du musée",
};

const ASPECTS_BIBLIO = new Set(["doi", "annee_publication", "revue", "volume", "numero", "article", "auteurs", "titre", "statut_publication"]);

const MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
function dateFr(iso: string | null) {
  if (!iso) return null;
  const [a, m, j] = iso.split("-");
  if (j) return `${Number(j)} ${MOIS[Number(m) - 1]} ${a}`;
  if (m) return `${MOIS[Number(m) - 1]} ${a}`;
  return a;
}

function Pastille({ statut }: { statut: StatutVerification }) {
  const s = STATUTS_VERIF[statut];
  return (
    <span className={`inline-flex items-center gap-2 border px-2.5 py-1 font-mono text-micro tracking-catalogue uppercase ${s.bordure} ${s.texte}`}>
      <span className={`size-1.5 rounded-full ${s.fond}`} aria-hidden="true" />
      {s.nom}
    </span>
  );
}

/** Un élément contrôlé : la valeur du texte, celle de la source, le verdict et le passage qui le fonde. */
function Point({ p }: { p: PointVerifie }) {
  const s = STATUTS_VERIF[p.statut];
  const valeurs = p.aspect !== "contenu" && (p.valeur_texte || p.valeur_source);
  return (
    <li className={`border-l-2 py-1 pl-5 ${s.bordure}`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="font-mono text-micro tracking-catalogue text-os-3 uppercase">
          {p.libelle}
          <span className="ml-2 text-os-3/80 normal-case tracking-normal">
            · {p.origine === "ia" ? "jugement de l’IA, citation vérifiée" : "contrôle du serveur"}
          </span>
        </p>
        <Pastille statut={p.statut} />
      </div>

      {valeurs && (
        <dl className="mt-3 grid items-center gap-x-5 gap-y-1 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]">
          <div>
            <dt className="font-mono text-[0.62rem] tracking-catalogue text-os-3 uppercase">Dans le texte</dt>
            <dd className={`font-serif text-[1.7rem]/tight ${p.statut === "contredite" ? "text-vermillon line-through decoration-1" : "text-os"}`}>
              {p.valeur_texte ?? "—"}
            </dd>
          </div>
          <ArrowRight size={18} className="hidden text-os-3 sm:block" aria-hidden="true" />
          <div>
            <dt className="font-mono text-[0.62rem] tracking-catalogue text-os-3 uppercase">Vérifié dans la source</dt>
            <dd className={`font-serif text-[1.7rem]/tight ${p.valeur_source ? s.texte : "text-os-3 italic text-[1.15rem]"}`}>
              {p.valeur_source ?? "aucune valeur dans les sources"}
            </dd>
          </div>
        </dl>
      )}

      <p className="mt-3 text-[0.95rem]/relaxed text-os-2">{p.explication}</p>

      {p.preuve && (
        <figure className="mt-3">
          {p.preuve.extrait && (
            <blockquote className="border-l border-laiton/50 pl-4 font-serif text-[1.08rem]/snug text-os italic">« {p.preuve.extrait} »</blockquote>
          )}
          <figcaption className="mt-1.5 text-[0.8rem] text-os-3">
            {p.preuve.origine && (
              <span className="mr-2 inline-block border border-os-3/50 px-1.5 py-px font-mono text-[0.62rem] tracking-catalogue text-os-2 uppercase">
                {PROVENANCE[p.preuve.origine]}
              </span>
            )}
            {p.preuve.champ && <span className="font-mono tracking-catalogue uppercase">{p.preuve.champ} · </span>}
            {p.preuve.url ? (
              <a className="underline underline-offset-4 hover:text-os-2" href={p.preuve.url} target="_blank" rel="noreferrer noopener">
                {p.preuve.reference}
              </a>
            ) : (
              p.preuve.reference
            )}
          </figcaption>
        </figure>
      )}
    </li>
  );
}

/** Notice d'une référence citée dans le texte, telle que le registre la donne. */
function Notice({ r }: { r: ReferenceBiblio }) {
  const resolue = r.statut === "resolue";
  return (
    <article className={`border p-5 ${resolue ? "border-trait bg-onyx/60" : r.statut === "introuvable" || r.statut === "invalide" ? "border-vermillon/50" : "border-dashed border-os-3/60"}`}>
      <p className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-micro tracking-catalogue uppercase">
        <BookOpen size={13} className="text-laiton-clair" aria-hidden="true" />
        <span className="text-laiton-clair">Référence consultée</span>
        <span className="break-all text-os-3">{resolue || !r.cite_comme ? `doi:${r.doi}` : r.cite_comme}</span>
        <span className={resolue ? "text-laiton-clair" : r.statut === "introuvable" || r.statut === "invalide" ? "text-vermillon" : "text-os-3"}>
          · {resolue ? (r.origine === "crossref" ? "registre Crossref" : "fiche du musée") : r.statut === "introuvable" ? "DOI inexistant" : r.statut === "invalide" ? "DOI invalide" : r.statut === "non_identifiee" ? "publication non identifiée" : "non consultée"}
        </span>
      </p>
      {r.detection && r.detection !== "doi" && resolue && (
        <p className="mt-2 text-[0.82rem] text-os-3">
          {r.detection === "adresse" ? "Citée par son adresse" : "Citée sans DOI"} : {r.identification}
        </p>
      )}
      {resolue ? (
        <>
          {r.retractee && (
            <p className="mt-3 flex gap-2 border border-vermillon/60 p-3 text-[0.9rem] text-os">
              <AlertTriangle size={16} className="mt-0.5 shrink-0 text-vermillon" aria-hidden="true" />
              Article rétracté selon Crossref : il ne peut plus servir de preuve.
            </p>
          )}
          <p className="mt-3 font-serif text-[1.45rem]/snug text-os">{r.titre}</p>
          <p className="mt-2 text-[0.95rem] text-os-2">
            {r.auteurs.slice(0, 6).join(", ")}
            {r.auteurs.length > 6 && ` et ${r.auteurs.length - 6} autres auteurs`}
          </p>
          <dl className="mt-4 grid grid-cols-3 gap-x-6 gap-y-3">
            {[
              ["Revue", r.revue],
              ["Volume · numéro", [r.volume, r.numero].filter(Boolean).join(" · ") || null],
              ["Article", r.article],
              ["Publication", dateFr(r.date_publication)],
              ...(r.editeur ? [["Éditeur", r.editeur]] : []),
              ...(r.date_en_ligne && r.date_en_ligne !== r.date_publication ? [["En ligne", dateFr(r.date_en_ligne)]] : []),
              ...(r.date_papier && r.date_papier !== r.date_publication ? [["Version papier", dateFr(r.date_papier)]] : []),
            ].map(([k, v]) => (
              <div key={k} className={k === "Revue" ? "col-span-3" : undefined}>
                <dt className="font-mono text-[0.62rem] tracking-catalogue text-os-3 uppercase">{k}</dt>
                <dd className="mt-0.5 font-serif text-lg text-os">{v ?? "—"}</dd>
              </div>
            ))}
          </dl>
          {(r.url_article || r.url) && (
            <a className="mt-4 inline-flex items-center gap-1.5 text-sm text-os-2 underline underline-offset-4 hover:text-os" href={r.url_article ?? r.url ?? undefined} target="_blank" rel="noreferrer noopener">
              Ouvrir l’article original <ExternalLink size={13} aria-hidden="true" />
            </a>
          )}
          {r.mises_a_jour && r.mises_a_jour.length > 0 && (
            <ul className="mt-3 grid gap-1 text-[0.82rem] text-os-2">
              {r.mises_a_jour.map((m) => (
                <li key={`${m.type}-${m.doi}`}>
                  Avis « {m.libelle} »{m.date ? ` du ${dateFr(m.date)}` : ""}{m.doi ? ` (doi:${m.doi})` : ""}
                </li>
              ))}
            </ul>
          )}
          {r.contenus && r.contenus.length > 0 && <ContenusLus contenus={r.contenus} />}
        </>
      ) : (
        <p className="mt-3 text-[0.95rem] text-os-2">{r.message}</p>
      )}
      {resolue && <p className="mt-3 text-[0.8rem] text-os-3">{r.message}</p>}
    </article>
  );
}

const ETAT_CONTENU: Record<ContenuConsulte["statut"], { nom: string; classe: string }> = {
  consulte: { nom: "lu", classe: "text-laiton-clair" },
  absent: { nom: "absent", classe: "text-os-3" },
  inaccessible: { nom: "inaccessible", classe: "text-vermillon" },
};

/** Où le contenu de l'article a été cherché, et avec quel résultat (rien n'est déclaré lu s'il ne l'a pas été). */
function ContenusLus({ contenus }: { contenus: ContenuConsulte[] }) {
  return (
    <div className="mt-5 border-t border-trait pt-4">
      <p className="flex items-center gap-2 font-mono text-[0.62rem] tracking-catalogue text-os-3 uppercase">
        <FileText size={12} aria-hidden="true" /> Contenu de l’article consulté
      </p>
      <ul className="mt-2 grid gap-2.5">
        {contenus.map((c, i) => (
          <li key={i} className="text-[0.84rem]/snug">
            <span className="text-os">
              {c.origine === "crossref" ? "Crossref" : c.origine === "editeur" ? "Page de l’éditeur" : "Europe PMC"} · {c.nature === "resume" ? "résumé" : "texte intégral"}
            </span>{" "}
            <span className={`font-mono text-[0.68rem] uppercase ${ETAT_CONTENU[c.statut].classe}`}>{ETAT_CONTENU[c.statut].nom}</span>
            {c.statut === "consulte" && c.caracteres > 0 && (
              <span className="text-os-3"> · {c.caracteres.toLocaleString("fr-FR")} caractères{c.passages_retenus ? `, ${c.passages_retenus} passage${c.passages_retenus > 1 ? "s" : ""} retenu${c.passages_retenus > 1 ? "s" : ""}` : ""}</span>
            )}
            <span className="block text-os-3">
              {c.message}
              {c.url && c.statut === "consulte" && (
                <>
                  {" "}
                  <a className="underline underline-offset-2 hover:text-os-2" href={c.url} target="_blank" rel="noreferrer noopener">
                    voir la source
                  </a>
                </>
              )}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Une famille de contrôles (référence ou contenu), avec son statut d'ensemble. */
function Famille({ titre, sous, statut, points }: { titre: string; sous: string; statut?: StatutVerification | null; points: PointVerifie[] }) {
  if (!points.length) return null;
  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-trait pb-2">
        <p className="font-mono text-micro tracking-catalogue text-os-2 uppercase">
          {titre} <span className="text-os-3 normal-case tracking-normal">· {sous}</span>
        </p>
        {statut && <Pastille statut={statut} />}
      </div>
      <ul className="mt-4 grid gap-7">
        {points.map((p, i) => (
          <Point key={`${p.aspect}-${p.passage?.debut ?? i}-${i}`} p={p} />
        ))}
      </ul>
    </div>
  );
}

/**
 * Confrontation de l'affirmation choisie aux sources réellement consultées : chaque élément
 * (date, valeur, référence, contenu) a son propre verdict, fondé sur un passage cité.
 * Tout vient du serveur (backend/app/services/verification.py) : rien n'est recalculé ici.
 */
export default function ConfrontationSources({ r, a }: { r: AnalyzeResponse; a: Affirmation }) {
  const v = a.verification;
  if (!v) return null;
  const refs = (r.references ?? []).filter((x) => v.sources.includes(`doi:${x.doi}`) || (x.passage.debut >= a.passage.debut && x.passage.fin <= a.passage.fin));
  const s = STATUTS_VERIF[v.statut];
  const toutBiblio = v.portee === "bibliographique";
  const biblio = v.points.filter((p) => toutBiblio || ASPECTS_BIBLIO.has(p.aspect));
  const science = v.points.filter((p) => !toutBiblio && !ASPECTS_BIBLIO.has(p.aspect));
  return (
    <section aria-labelledby={`confrontation-${a.id}`} className="mt-14 border-t border-trait pt-8">
      <p className="font-mono text-micro tracking-catalogue text-os-3 uppercase">Confrontation aux sources · A{numeroAff(a)}</p>
      <div className="mt-3 flex flex-wrap items-baseline gap-x-5 gap-y-2">
        <h3 id={`confrontation-${a.id}`} className={`font-serif text-[clamp(2rem,4vw,2.8rem)]/none ${s.texte}`}>
          {v.statut_libelle}
        </h3>
        <p className="text-[0.9rem] text-os-3 italic">{s.sens}</p>
      </div>
      <p className="mt-4 max-w-3xl text-[1.02rem]/relaxed text-os-2">{v.justification}</p>

      <div className="mt-8 grid gap-10 lg:grid-cols-12 lg:gap-x-8">
        <div className="lg:col-span-7">
          <p className="font-mono text-micro tracking-catalogue text-os-3 uppercase">
            {v.points.length ? `${v.points.length} élément${v.points.length > 1 ? "s" : ""} contrôlé${v.points.length > 1 ? "s" : ""} séparément` : "Aucun élément contrôlable"}
          </p>
          {v.points.length ? (
            <div className="mt-4 grid gap-10">
              <Famille titre="Vérification bibliographique" sous="notice officielle Crossref" statut={v.statut_bibliographique} points={biblio} />
              <Famille titre="Contenu scientifique" sous="texte de l’article lui-même" statut={v.statut_scientifique} points={science} />
            </div>
          ) : (
            <p className="mt-3 text-[0.95rem] text-os-3">Cette affirmation ne contient ni date, ni valeur, ni référence que le serveur puisse confronter à une source.</p>
          )}
        </div>
        <aside className="grid content-start gap-5 lg:col-span-5">
          {v.centrale && (v.statut_scientifique === "non_verifiable" || v.statut_scientifique === "source_insuffisante") && (
            <p className="border-l-2 border-cyan-pale p-3 text-[0.9rem] text-os">
              Affirmation centrale (résultat ou valeur chiffrée) que le texte des sources n’établit pas : elle n’est pas présentée comme confirmée.
            </p>
          )}
          {refs.length ? (
            refs.map((x) => <Notice key={x.doi} r={x} />)
          ) : (
            <p className="border border-dashed border-os-3/50 p-5 text-[0.92rem] text-os-3">
              Le texte ne cite aucune publication identifiable (DOI, adresse d’article ou référence complète) pour cette affirmation.
              {v.sources.length ? " Les dossiers du musée rattachés ont été consultés." : " Aucune source n’a donc pu être consultée."}
            </p>
          )}
        </aside>
      </div>
    </section>
  );
}
