import { m } from "framer-motion";
import { ArrowRight, Check, CircleSlash, X } from "lucide-react";
import { conclusionDe, evaluer, NATURES, natureDe, ORDRE_ZONES, ZONES, type Investigation, type Placements } from "./architecte";

const doux = [0.2, 0.8, 0.2, 1] as const;

/** Pourquoi la portée de la source suffit ou non, d'après son caractère direct (champ de la fiche). */
const porteeDe = (directe: boolean, portee: string | null) =>
  directe
    ? `Sa portée couvre le résultat annoncé : c’est une mesure directe.${portee ? ` Portée indiquée : ${portee}` : ""}`
    : `Sa portée ne couvre pas l’affirmation : elle ne mesure pas ce résultat, dans ces conditions.${portee ? ` Portée indiquée : ${portee}` : ""}`;

interface Props {
  inv: Investigation;
  placements: Placements;
  /** Avec la 3D, les colonnes s'élèvent dans la chambre : la page leur laisse une scène dégagée. */
  troisD: boolean;
  onRapport: () => void;
}

/** PHASE 5 — RÉVÉLER LA VÉRITÉ : l'architecture justifiée, comparée à celle du visiteur. */
export default function Revelation({ inv, placements, troisD, onRapport }: Props) {
  const ev = evaluer(inv, placements);
  const conclusion = conclusionDe(inv);
  const numero = (id: string) => inv.sources.findIndex((s) => s.id === id) + 1;

  return (
    <section className="pointer-events-auto relative w-full max-w-6xl" aria-labelledby="revelation-titre">
      <header className="text-center">
        <m.p
          className="font-mono text-micro tracking-catalogue text-cyan uppercase"
          initial={{ opacity: 0, letterSpacing: "0.6em" }}
          animate={{ opacity: 1, letterSpacing: "0.2em" }}
          transition={{ duration: 1.1, ease: doux }}
        >
          Phase 5 · Révéler la vérité
        </m.p>
        <m.h1
          id="revelation-titre"
          className="mx-auto mt-3 max-w-3xl font-serif text-[clamp(2rem,4.6vw,3.4rem)]/[1.05] text-balance"
          initial={{ opacity: 0, y: 18, filter: "blur(8px)" }}
          animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
          transition={{ delay: 0.3, duration: 0.9, ease: doux }}
        >
          L’architecture <em className="text-laiton-clair">justifiée par le dossier</em>
        </m.h1>
        <p className="mx-auto mt-3 max-w-2xl text-[0.92rem] text-os-2">
          {ev.justes} preuve{ev.justes > 1 ? "s" : ""} sur {ev.total} à la même place que dans l’architecture justifiée par les sources.
        </p>
      </header>

      {/* Avec la 3D : scène dégagée où les fragments rejoignent leurs colonnes dans la chambre */}
      {troisD && <div className="h-[clamp(18rem,52vh,34rem)]" aria-hidden="true" />}

      {/* L'architecture : trois colonnes, une pierre par preuve (en 3D, la légende sous les colonnes) */}
      <div className={`grid grid-cols-3 gap-3 sm:gap-5 ${troisD ? "mt-2" : "mt-10"}`} role="list" aria-label="Architecture justifiée">
        {ORDRE_ZONES.map((z, iz) => {
          const Z = ZONES[z];
          const ici = ev.lignes.filter((l) => l.attendue === z);
          return (
            <div key={z} role="listitem" className="flex flex-col items-stretch">
              <div className={`flex flex-col-reverse justify-start gap-2 border-b-2 pb-2 ${troisD ? "order-2 border-t-0 border-b-0 pt-2" : "min-h-40"}`} style={{ borderColor: Z.trait }}>
                {ici.map((l, i) => (
                  <m.div
                    key={l.source.id}
                    initial={{ opacity: 0, y: -60, scale: 0.8 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    transition={{ delay: 0.8 + iz * 0.25 + i * 0.3, type: "spring", stiffness: 160, damping: 16 }}
                    className={`flex items-center gap-2 border px-2 py-2 text-left sm:px-3 ${Z.bordure} ${Z.fond}`}
                  >
                    <span className="font-mono text-[0.7rem] tabular-nums" style={{ color: NATURES[natureDe(l.source)].couleur }}>
                      {String(numero(l.source.id)).padStart(2, "0")}
                    </span>
                    <span lang={l.source.langue} className="hidden min-w-0 flex-1 truncate font-serif text-[0.95rem] sm:block">{l.source.titre}</span>
                    {l.juste ? (
                      <Check size={14} className="ml-auto shrink-0 text-laiton-clair" aria-label="votre classement est le même" />
                    ) : (
                      <X size={14} className="ml-auto shrink-0 text-cyan-pale" aria-label={`vous l’aviez placée en ${l.choisie ? ZONES[l.choisie].code : "—"}`} />
                    )}
                  </m.div>
                ))}
                {ici.length === 0 && (
                  <m.p
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ delay: 1.2 }}
                    className="flex items-center justify-center gap-1.5 py-6 text-center text-[0.75rem] text-os-3 italic"
                  >
                    <CircleSlash size={12} aria-hidden="true" /> Aucune preuve
                  </m.p>
                )}
              </div>
              <p className={`text-center font-mono text-[0.62rem] tracking-catalogue uppercase sm:text-micro ${Z.texte} ${troisD ? "order-1 border-t-2 pt-2" : "mt-2"}`} style={troisD ? { borderColor: Z.trait } : undefined}>
                <span className="font-serif text-[1.3rem] normal-case">{Z.code}</span> · {Z.titre}
              </p>
            </div>
          );
        })}
      </div>

      {/* Conclusion du dossier */}
      <m.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 1.8, duration: 0.7 }}
        className="mx-auto mt-12 max-w-3xl border border-laiton/50 bg-[radial-gradient(60%_80%_at_0%_0%,rgb(214_173_95/0.12),transparent)] p-6 text-center sm:p-8"
      >
        <p className="font-mono text-micro tracking-catalogue text-laiton uppercase">Conclusion fondée sur le dossier</p>
        <p className="mt-3 font-serif text-[clamp(1.6rem,3.4vw,2.4rem)]/[1.1] text-laiton-clair italic">{conclusion.titre}</p>
        <p className="mt-3 text-[0.95rem]/relaxed text-os-2">{conclusion.texte}</p>
      </m.div>

      {/* Chaque preuve, expliquée */}
      <ol className="mt-12 grid gap-4">
        {ev.lignes.map((l, i) => (
          <m.li
            key={l.source.id}
            initial={{ opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: "-5%" }}
            transition={{ delay: i * 0.1, duration: 0.6, ease: doux }}
            className={`border p-5 sm:p-6 ${l.juste ? "border-laiton/50 bg-onyx/70" : "border-cyan/40 bg-onyx/70"}`}
          >
            <div className="flex flex-wrap items-baseline justify-between gap-3">
              <p className="font-mono text-micro tracking-catalogue uppercase">
                <span className="text-os-3">Fragment {String(numero(l.source.id)).padStart(2, "0")} · {NATURES[natureDe(l.source)].nom}</span>
              </p>
              <p className="font-mono text-micro tracking-catalogue uppercase">
                <span className="text-os-3">Votre zone : </span>
                <span className="text-os">{l.choisie ? ZONES[l.choisie].code : "—"}</span>
                <span className="text-os-3"> · justifiée : </span>
                <span className={ZONES[l.attendue].texte}>{ZONES[l.attendue].code}</span>
              </p>
            </div>
            <p lang={l.source.langue} className="mt-2 font-serif text-[1.35rem]/tight">{l.source.titre}</p>
            <p className={`mt-3 flex items-start gap-2 text-[0.95rem]/relaxed ${l.juste ? "text-laiton-clair" : "text-cyan-pale"}`}>
              {l.juste ? <Check size={16} className="mt-1 shrink-0" aria-hidden="true" /> : <ArrowRight size={16} className="mt-1 shrink-0" aria-hidden="true" />}
              <span>
                {l.verdict} {l.regle}
              </span>
            </p>
            <dl className="mt-4 grid gap-3 text-[0.9rem]/relaxed md:grid-cols-3 md:gap-6">
              <div>
                <dt className="font-mono text-micro tracking-catalogue text-laiton-clair uppercase">Ce qu’elle établit</dt>
                <dd className="mt-1 text-os-2">{l.source.etablit}</dd>
              </div>
              <div>
                <dt className="font-mono text-micro tracking-catalogue text-vermillon uppercase">Ce qu’elle ne démontre pas</dt>
                <dd className="mt-1 text-os-2">{l.source.n_etablit_pas}</dd>
              </div>
              <div>
                <dt className="font-mono text-micro tracking-catalogue text-os-3 uppercase">Portée</dt>
                <dd className="mt-1 text-os-2">{porteeDe(l.source.directe, l.source.portee)}</dd>
              </div>
            </dl>
          </m.li>
        ))}
      </ol>

      {/* Les trois panneaux de synthèse */}
      <div className="mt-12 grid gap-5 lg:grid-cols-3">
        {[
          {
            titre: "Ce que les preuves soutiennent",
            sous: "Ce que les sources établissent réellement",
            teinte: "text-laiton-clair border-laiton/50",
            items: inv.sources.map((s) => s.etablit),
            vide: "",
          },
          {
            titre: "Ce qu’elles ne prouvent pas",
            sous: "Ce qu’aucune de ces sources ne démontre",
            teinte: "text-vermillon border-vermillon/50",
            items: inv.sources.map((s) => s.n_etablit_pas),
            vide: "",
          },
          {
            titre: "Ce qui manque encore",
            sous: "Ce qu’il faudrait pour vérifier l’affirmation (fiche du musée)",
            teinte: "text-cyan-pale border-cyan/50",
            items: inv.manque,
            vide: "La fiche ne précise pas encore la preuve qui permettrait de vérifier cette affirmation.",
          },
        ].map((p, i) => (
          <m.section
            key={p.titre}
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ delay: i * 0.15, duration: 0.6 }}
            className={`border-t-2 bg-onyx/70 p-5 ${p.teinte.split(" ")[1]}`}
          >
            <h2 className={`font-mono text-micro tracking-catalogue uppercase ${p.teinte.split(" ")[0]}`}>{p.titre}</h2>
            <p className="mt-1 text-[0.8rem] text-os-3">{p.sous}</p>
            {p.items.length === 0 ? (
              <p className="mt-4 text-[0.9rem] text-os-3 italic">{p.vide}</p>
            ) : (
              <ul className="mt-3 grid gap-3">
                {p.items.map((t, k) => (
                  <li key={k} className="border-b border-trait pb-3 text-[0.9rem]/relaxed text-os-2 last:border-0">
                    {t}
                  </li>
                ))}
              </ul>
            )}
          </m.section>
        ))}
      </div>

      <div className="mt-12 flex justify-center">
        <button
          type="button"
          onClick={onRapport}
          className="group inline-flex cursor-pointer items-center gap-3 border border-cyan/60 px-6 py-4 font-mono text-[0.72rem] font-medium tracking-etiquette text-cyan-pale uppercase transition-[background-color,box-shadow] duration-500 hover:bg-cyan/10 hover:shadow-[0_0_30px_rgb(95_227_255/0.3)]"
        >
          Voir mon rapport d’enquête
          <ArrowRight size={14} className="transition-transform group-hover:translate-x-1" aria-hidden="true" />
        </button>
      </div>
    </section>
  );
}
