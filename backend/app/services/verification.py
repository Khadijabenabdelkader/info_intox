"""Confrontation des affirmations aux sources consultées.

Pour chaque affirmation atomique, le serveur examine séparément chaque élément vérifiable
(un « point ») : DOI, année de publication, revue, volume, auteurs, période de mesure,
pourcentage, température… et enfin le contenu.

Deux familles de contrôles, toujours distinguées dans le rapport :
- les contrôles déterministes du serveur (origine « regles ») : DOI, dates, chiffres, auteurs,
  revue, comparés aux métadonnées officielles et au texte exact des sources ;
- le jugement du modèle sur le sens (origine « ia »), accepté seulement s'il cite mot pour mot
  un passage de la source, et si chaque chiffre qu'il avance figure dans ce passage.

Deux natures de vérification, jamais mélangées :
- bibliographique : la référence (DOI, année, revue, auteurs, titre…) contre la notice Crossref ;
- scientifique : le contenu (résultats, valeurs, lieu, méthode) contre le texte de l'article
  lui-même (résumé, texte intégral en accès libre, extraits du musée), lu par contenus.py.
  Un DOI valide ne confirme aucun résultat.

Règles :
- une valeur n'est comparée qu'à une valeur de même nature (même rôle, même unité) ;
- une année de collecte et une année de publication ne se contredisent jamais ;
- l'absence d'une valeur dans les sources la rend « non vérifiable », jamais « contredite » ;
- aucune valeur n'est inventée : « valeur_source » vient toujours d'un passage cité.

Moteur 4 :
- une affirmation garde sa nature (résultat, nombre, date…) même si elle cite une référence : seule
  une affirmation qui ne porte QUE sur la référence est bibliographique ;
- une opinion ne se confronte pas aux sources (portée « non_factuelle ») ;
- une extrapolation (conclusion qui va au-delà de ce qui a été observé) n'est jamais « confirmée »
  par une source qui n'observe qu'un cas : au mieux « partiellement confirmée » ;
- une référence citée ne documente la source d'une affirmation que si l'article consulté a établi
  quelque chose sur cette affirmation (« pertinente ») ; un DOI valide sans rapport est neutre.
"""

import math
import re
from collections import Counter
from collections.abc import Callable
from dataclasses import dataclass, field
from datetime import date
from difflib import SequenceMatcher
from typing import Any

from pydantic import BaseModel, field_validator

from app.schemas.analysis import (
    Affirmation,
    ContenuConsulte,
    Degradation,
    Passage,
    PointVerifie,
    PreuveCitee,
    ReferenceBiblio,
    SyntheseVerification,
    VerificationAffirmation,
)
from app.schemas.evidence import Rattachement
from app.services import collection, quantites
from app.services.claim_extractor import localiser
from app.services.quantites import Valeur, normaliser
from app.services.contenus import SourceContenu
from app.services.references import Metadonnees

STATUTS = {
    "confirmee": "Confirmée",
    "partiellement_confirmee": "Partiellement confirmée",
    "contredite": "Contredite",
    "non_verifiable": "Non vérifiable",
    "source_insuffisante": "Source insuffisante",
}
LIBELLES = {
    "doi": "DOI",
    "annee_publication": "Année de publication",
    "revue": "Revue",
    "volume": "Volume",
    "numero": "Numéro",
    "article": "Numéro d’article",
    "auteurs": "Auteurs",
    "titre": "Titre de la publication",
    "periode": "Période de mesure",
    "date": "Date",
    "pourcentage": "Pourcentage",
    "temperature": "Température",
    "duree": "Durée",
    "quantite": "Quantité",
    "nombre": "Valeur chiffrée",
    "contenu": "Contenu de l’affirmation",
    "statut_publication": "Statut de la publication",
}
ASPECTS_BIBLIO = {"doi", "annee_publication", "revue", "volume", "numero", "article", "auteurs", "titre", "statut_publication"}
ASPECTS_MESURE = {"pourcentage", "temperature", "duree", "quantite", "nombre"}
# Une contradiction sur l'un de ces aspects est une erreur de valeur (date, chiffre).
ASPECTS_VALEUR = {"annee_publication", "volume", "numero", "article", "periode", "date", "pourcentage",
                  "temperature", "duree", "quantite", "nombre"}
PREMIERE_REVUE = 1665  # Journal des sçavans : aucune revue scientifique n'est antérieure


# --------------------------------------------------------------------------- documents


@dataclass
class Document:
    """Une source consultée, découpée en champs (titre, date, résumé, extraits…)."""

    id: str
    reference: str
    url: str | None
    champs: list[tuple[str, str]]
    meta: Metadonnees | None = None
    peut_confirmer: bool = True
    note: str | None = None
    cle: str = ""  # identifiant court donné au modèle (D1, D2…)
    # Provenance de chaque champ : (origine, url) — crossref, editeur, europepmc, musee.
    provenance: dict[str, tuple[str, str | None]] = field(default_factory=dict)
    # Texte intégral lu (phrases), trop long pour être transmis entier : on n'en garde, pour
    # chaque affirmation, que les phrases pertinentes (selection[id de l'affirmation]).
    integral: list[tuple[str, str]] = field(default_factory=list)
    selection: dict[int, list[tuple[str, str]]] = field(default_factory=dict)

    def phrases(self, aff_id: int | None = None) -> list[tuple[str, str]]:
        """(champ, phrase) : le texte même de la source (résumés, extraits, et passages du texte
        intégral retenus pour l'affirmation), découpé en phrases. Jamais les commentaires."""
        res = []
        for nom, texte in self.champs:
            if not est_texte_article(nom):
                continue
            for ph in decouper(texte):
                res.append((nom, ph))
        if aff_id is not None:
            res += [x for x in self.selection.get(aff_id, []) if x not in res]
        return res

    def localiser(self, citation: str | None) -> tuple[str, str] | None:
        """(champ, passage exact de la source) si la citation y figure mot pour mot."""
        if not citation:
            return None
        # Le modèle préfixe parfois sa citation du nom du champ (« Revue (Crossref) texte: … ») :
        # ce préfixe est retiré, la citation elle-même doit toujours figurer mot pour mot.
        for nom, _ in self.champs:
            if citation.startswith(nom):
                citation = re.sub(r"^\s*(?:texte)?\s*[:：]?\s*[«\"]?\s*", "", citation[len(nom):]).rstrip(" »\"")
                break
        for nom, texte in self.champs + self.integral:
            p = localiser(citation, texte)
            if p is not None and len(p.texte) >= 8:
                return nom, p.texte
        return None


def est_texte_article(champ: str) -> bool:
    """Le champ contient-il le texte même de l'article (et non une métadonnée ou un commentaire) ?"""
    return champ.startswith(("Résumé", "Extrait", "Texte intégral"))


def decouper(texte: str) -> list[str]:
    phrases = re.split(r"(?<=[.!?])\s+(?=[A-Z0-9«\"(])", texte)
    return [ph.strip() for ph in phrases if ph.strip()]


def _noms(auteurs: list[str]) -> list[str]:
    return [a.split()[-1] for a in auteurs if a.split()]


def libelle_reference(ref: ReferenceBiblio) -> str:
    noms = _noms(ref.auteurs)
    qui = ", ".join(noms[:-1]) + f" et {noms[-1]}" if len(noms) > 1 else (noms[0] if noms else "")
    if len(noms) > 3:
        qui = f"{noms[0]} et al."
    annee = f" ({ref.annee_publication})" if ref.annee_publication else ""
    titre = f", « {ref.titre} »" if ref.titre else ""
    revue = ""
    if ref.revue:
        revue = f", {ref.revue}"
        if ref.volume:
            revue += f" {ref.volume}" + (f"({ref.numero})" if ref.numero else "")
        if ref.article:
            revue += f", {ref.article}"
    return f"{qui}{annee}{titre}{revue} — doi:{ref.doi}".lstrip(", ")


def document_de_reference(ref: ReferenceBiblio, sources: list[SourceContenu] | None = None) -> Document | None:
    if ref.statut != "resolue":
        return None
    suffixe = "Crossref" if ref.origine == "crossref" else "fiche du musée"
    origine_notice = ("crossref" if ref.origine == "crossref" else "musee", ref.url)
    champs: list[tuple[str, str]] = [(f"DOI ({suffixe})", ref.doi)]
    if ref.titre:
        champs.append((f"Titre ({suffixe})", ref.titre))
    if ref.auteurs:
        champs.append((f"Auteurs ({suffixe})", ", ".join(ref.auteurs)))
    if ref.revue:
        biblio = ref.revue + (f", vol. {ref.volume}" if ref.volume else "") + (f", n° {ref.numero}" if ref.numero else "")
        champs.append((f"Revue ({suffixe})", biblio + (f", article {ref.article}" if ref.article else "")))
    if ref.date_publication:
        champs.append((f"Date de publication ({suffixe})", ref.date_publication))
    provenance = {n: origine_notice for n, _ in champs}
    integral: list[tuple[str, str]] = []
    if sources is None:  # sans lecture du contenu : le résumé déposé chez Crossref, s'il existe
        if ref.resume:
            champs.append(("Résumé de l’article (Crossref)", ref.resume))
            provenance["Résumé de l’article (Crossref)"] = ("crossref", ref.url)
    else:
        for s in sources:
            if s.statut != "consulte":
                continue
            for section, texte in s.sections:
                nom = s.champ(section)
                provenance[nom] = (s.origine, s.url)
                if s.nature == "resume":
                    champs.append((nom, texte))
                else:
                    integral += [(nom, ph) for ph in decouper(texte) if 25 <= len(ph) <= 700]
    for x in ref.extraits:
        champs.append(("Extrait de l’article (cité par le musée)", x))
        provenance["Extrait de l’article (cité par le musée)"] = ("musee", ref.url)
    doc = Document(id=f"doi:{ref.doi}", reference=libelle_reference(ref), url=ref.url, champs=champs,
                   provenance=provenance, integral=integral)
    if ref.retractee:
        retrait = next((m for m in ref.mises_a_jour if m.type in ("retraction", "withdrawal", "removal", "partial_retraction")), None)
        doc.peut_confirmer = False
        doc.note = (f"Crossref signale que cet article a fait l’objet d’un avis « {retrait.libelle if retrait else 'Retraction'} »"
                    + (f" ({date_fr(retrait.date)})" if retrait and retrait.date else "") + " : il ne peut plus servir de preuve.")
    return doc


def documents_du_musee(r: Rattachement) -> list[Document]:
    fiche = collection.par_id(r.reference_id)
    if fiche is None:
        return []
    docs = []
    for s in fiche.sources:
        if s.affirmation_id != r.affirmation_reference_id:
            continue
        champs = [("Extrait de la source", x) for x in s.extraits]
        champs.append(("Ce que la source établit (musée)", s.etablit))
        if s.n_etablit_pas:
            champs.append(("Ce qu’elle n’établit pas (musée)", s.n_etablit_pas))
        directe = s.directe and s.type in ("support", "contradiction")
        docs.append(Document(
            id=f"catalogue:{s.id}", reference=f"« {s.titre} » — {s.editeur}", url=str(s.url), champs=champs,
            provenance={n: ("musee", str(s.url)) for n, _ in champs},
            peut_confirmer=directe,
            note=None if directe else f"« {s.titre} » touche le sujet sans mesurer ce résultat. {s.n_etablit_pas or ''}".strip(),
        ))
    return docs


# --------------------------------------------------------------------------- passages pertinents du texte intégral

_VIDES = set("""a au aux avec ce ces cet cette dans de des du elle elles en est et etait ete il ils la le les leur leurs
lui mais meme ne ni nous on ou par pas plus pour qu que qui sa se ses son sont sur ta te tes ton tous tout tres un une vos
votre etre avoir ont fait faire selon apres avant entre lors sans sous chez comme ainsi aussi alors donc dont car si
the of and in on for with to from by at as is are was were be been this that these those it its an or not no
than then which who whom whose their there here into over under also only such both each other more most
etude etudes study studies auteurs authors chercheurs researchers article articles revue journal publie published
publiee resultats results data donnees""".split())


def racines(texte: str) -> set[str]:
    """Racines (6 premières lettres, sans accents) des mots significatifs : « températures » et
    « temperatures » se rejoignent, ce qui suffit pour les mots savants communs au français et à l'anglais."""
    return {m[:6] for m in re.findall(r"[a-z]{3,}", normaliser(texte)) if m not in _VIDES}


def selectionner(integral: list[tuple[str, str]], requete: str, valeurs: list[Valeur], k: int = 3) -> list[tuple[str, str]]:
    """Les k phrases du texte intégral les plus proches de l'affirmation (mots rares partagés,
    pondérés par leur rareté dans l'article, et mêmes valeurs chiffrées), la plus pertinente d'abord.
    Une phrase n'est retenue que si elle partage au moins deux mots, ou un mot et une valeur."""
    q = racines(requete)
    if not integral or not q:
        return []
    jetons = [racines(ph) for _, ph in integral]
    df = Counter(t for j in jetons for t in j)
    n = len(integral)
    notes = []
    for i, (champ, ph) in enumerate(integral):
        communs = q & jetons[i]
        note = sum(math.log(1 + n / df[t]) for t in communs)
        egal = any(quantites.egales(v, w) for v in valeurs for w in quantites.valeurs(ph))
        if len(communs) >= 2 or (egal and communs):
            notes.append((note + (4 if egal else 0), i))
    return [integral[i] for _, i in sorted(notes, reverse=True)[:k]]


# --------------------------------------------------------------------------- points déterministes


def _point(aspect: str, statut: str, explication: str, v: Valeur | None = None, texte: str = "", **kw: Any) -> PointVerifie:
    passage = Passage(texte=texte[v.debut:v.fin], debut=v.debut, fin=v.fin) if v is not None and texte else kw.pop("passage", None)
    return PointVerifie(
        aspect=aspect, libelle=kw.pop("libelle", LIBELLES[aspect]), statut=statut, explication=explication,  # type: ignore[arg-type]
        valeur_texte=kw.pop("valeur_texte", v.affichage() if v else None), passage=passage,
        origine=kw.pop("origine", "regles"), **kw,
    )


def _preuve(doc: Document, champ: str, extrait: str | None) -> PreuveCitee:
    origine, url = doc.provenance.get(champ, (None, doc.url))
    return PreuveCitee(source_id=doc.id, reference=doc.reference, url=url or doc.url, champ=champ, extrait=extrait,
                       origine=origine)  # type: ignore[arg-type]


def _champ(doc: Document, debut: str) -> str:
    return next((n for n, _ in doc.champs if n.startswith(debut)), debut)


_MOIS_FR = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"]


def date_fr(iso: str | None) -> str:
    if not iso:
        return ""
    p = iso.split("-")
    if len(p) == 3:
        return f"{int(p[2])} {_MOIS_FR[int(p[1]) - 1]} {p[0]}"
    if len(p) == 2:
        return f"{_MOIS_FR[int(p[1]) - 1]} {p[0]}"
    return p[0]


def _annees_de_mesure(doc: Document, aff_id: int | None = None) -> list[tuple[int, str, str]]:
    """(année, champ, phrase) : années de période (collecte, saison, mesures) citées par la source."""
    res = []
    for champ, ph in doc.phrases(aff_id):  # le texte même de la source, pas un commentaire
        for v in quantites.valeurs(ph):
            if v.role in ("periode", "annee"):
                res.append((int(v.nombre), champ, ph))
    return res


_IDENTIFIANTS = re.compile(r"(?:https?://|www\.)\S+|\b10\.\d{4,9}/\S+", re.I)
_REVUE = re.compile(r"\b(?:revue|journal)\s+(?:«\s*)?([A-ZÀ-Ý][^,.;()«»]{1,60}?)(?=\s*(?:»|\(|,|\.|;|$))")
_PERSONNE = re.compile(r"\b([A-ZÀ-Ý][a-zà-ÿ'’-]+(?:[ -][A-ZÀ-Ý][a-zà-ÿ'’-]+){1,2})\b")
_LISTE = re.compile(r"^\s*(?:,|et|and|&)\s*$")


def _auteurs(texte: str, p: Passage, ref: ReferenceBiblio, doc: Document, identite: bool = False) -> PointVerifie | None:
    familles = {normaliser(n) for n in _noms(ref.auteurs)}
    candidats = [(m.group(1), p.debut + m.start(1), p.debut + m.end(1)) for m in _PERSONNE.finditer(p.texte)]
    retrouves = [c for c in candidats if normaliser(c[0].split()[-1]) in familles]
    if not retrouves:
        # Affirmation qui ne porte que sur « qui » : si aucun nom cité n'est un auteur, c'est faux.
        if identite and candidats and ref.auteurs:
            debut, fin = candidats[0][1], candidats[-1][2]
            noms = ", ".join(f"« {c[0]} »" for c in candidats)
            return _point("auteurs", "contredite", f"Aucun des noms cités ({noms}) ne figure parmi les auteurs de l’article "
                          f"({', '.join(ref.auteurs)}).", valeur_texte=", ".join(c[0] for c in candidats),
                          valeur_source=", ".join(ref.auteurs), passage=Passage(texte=texte[debut:fin], debut=debut, fin=fin),
                          preuve=_preuve(doc, _champ(doc, "Auteurs"), ", ".join(ref.auteurs)))
        return None
    # Un nom non reconnu n'est compté comme « faux auteur » que s'il est dans la même énumération.
    intrus = []
    for c in candidats:
        if c in retrouves:
            continue
        voisins = [r for r in retrouves if _LISTE.match(texte[min(c[2], r[2]): max(c[1], r[1])])]
        if voisins:
            intrus.append(c)
    cites = sorted(retrouves + intrus, key=lambda c: c[1])
    debut, fin = cites[0][1], cites[-1][2]
    preuve = _preuve(doc, _champ(doc, "Auteurs"), ", ".join(ref.auteurs))
    base = {"valeur_texte": ", ".join(c[0] for c in cites), "valeur_source": ", ".join(ref.auteurs),
            "passage": Passage(texte=texte[debut:fin], debut=debut, fin=fin), "preuve": preuve}
    if intrus:
        noms = ", ".join(f"« {c[0]} »" for c in intrus)
        return _point("auteurs", "contredite", f"{noms} ne figure{'nt' if len(intrus) > 1 else ''} pas parmi les auteurs de l’article "
                      f"({', '.join(ref.auteurs)}).", **base)
    complement = f" La notice en compte {len(ref.auteurs)}." if len(ref.auteurs) > len(retrouves) else ""
    return _point("auteurs", "confirmee", f"{len(retrouves)} auteur{'s' if len(retrouves) > 1 else ''} cité{'s' if len(retrouves) > 1 else ''} : "
                  f"tous figurent dans la notice officielle de l’article.{complement}", **base)


_GUILLEMETS = re.compile(r"[«“\"]\s*([^»”\"]{8,250}?)\s*[»”\"]")
_INDICE_TITRE = re.compile(r"(?:article|étude|etude|publication|intitul|titre|paper|titled|study)[^«“\".!?]{0,40}$", re.IGNORECASE)
_MOTS_FR = {"le", "la", "les", "des", "du", "de", "et", "dans", "une", "un", "sur", "pour", "en", "au", "aux", "d", "l"}
_MOTS_EN = {"the", "of", "and", "in", "a", "an", "on", "for", "with", "to", "from", "by"}


def _titre(texte: str, p: Passage, ref: ReferenceBiblio, doc: Document) -> PointVerifie | None:
    """Un titre cité entre guillemets après « l'article », « l'étude intitulée »… comparé au titre officiel."""
    if not ref.titre:
        return None
    for m in _GUILLEMETS.finditer(p.texte):
        cite = m.group(1).strip()
        if len(cite.split()) < 3 or not _INDICE_TITRE.search(p.texte[: m.start()]):
            continue
        a = re.sub(r"\W+", " ", normaliser(cite)).strip()
        b = re.sub(r"\W+", " ", normaliser(ref.titre)).strip()
        ratio = SequenceMatcher(None, a, b).ratio()
        debut = p.debut + m.start(1)
        base = {"valeur_texte": cite, "valeur_source": ref.titre, "preuve": _preuve(doc, _champ(doc, "Titre"), ref.titre),
                "passage": Passage(texte=texte[debut:debut + len(cite)], debut=debut, fin=debut + len(cite))}
        if ratio >= 0.85:
            return _point("titre", "confirmee", "Le titre cité correspond au titre officiel de l’article.", **base)
        mots_a, mots_b = set(a.split()), set(b.split())
        traduit = len(mots_a & _MOTS_FR) > len(mots_a & _MOTS_EN) and len(mots_b & _MOTS_EN) >= len(mots_b & _MOTS_FR)
        if traduit:
            return _point("titre", "non_verifiable", f"Le texte cite un titre en français ; le titre officiel est « {ref.titre} ». "
                          "Il peut s’agir d’une traduction : comparez-les.", **base)
        if ratio < 0.6:
            return _point("titre", "contredite", f"L’article désigné par ce DOI s’intitule « {ref.titre} », pas « {cite} ».", **base)
        return _point("titre", "non_verifiable", f"Titre proche mais différent du titre officiel « {ref.titre} ».", **base)
    return None


def points_bibliographiques(texte: str, aff: Affirmation, vals: list[Valeur], ref: ReferenceBiblio, doc: Document | None) -> list[PointVerifie]:
    p = aff.passage
    points: list[PointVerifie] = []
    if p.debut <= ref.passage.debut and ref.passage.fin <= p.fin:
        base: dict[str, Any] = {"valeur_texte": ref.doi, "passage": ref.passage}
        if ref.detection != "doi":
            # Source repérée par son adresse ou par une référence écrite en clair (sans DOI).
            base["valeur_texte"] = ref.passage.texte
            base["libelle"] = "Publication désignée par l’adresse" if ref.detection == "adresse" else "Publication désignée par la référence"
        if ref.statut == "resolue" and doc:
            quoi = "Ce DOI existe et désigne" if ref.detection == "doi" else f"{ref.identification} La source citée désigne"
            points.append(_point("doi", "confirmee", f"{quoi} l’article « {ref.titre} » ({ref.revue}, {ref.annee_publication}). "
                                 "Cela identifie la publication, sans rien confirmer de ses résultats.",
                                 preuve=_preuve(doc, _champ(doc, "Titre"), ref.titre), valeur_source=ref.doi, **base))
            if ref.retractee and doc.note:
                points.append(_point("statut_publication", "source_insuffisante", doc.note,
                                     preuve=_preuve(doc, _champ(doc, "Titre"), ref.titre), **base))
        elif ref.statut in ("introuvable", "invalide"):
            points.append(_point("doi", "contredite", ref.message + " Aucune publication ne correspond à cette référence.", **base))
        else:
            points.append(_point("doi", "non_verifiable", ref.message, **base))

    if ref.statut != "resolue" or doc is None:
        for v in vals:
            if v.role in ("annee_publication", "volume", "numero", "article"):
                points.append(_point(v.role, "non_verifiable", "La référence citée n’a pas pu être consultée : cette valeur n’est pas vérifiée.", v, texte))
        return points

    annee_mesure = {a for a, _, _ in _annees_de_mesure(doc)}
    for v in vals:
        if v.role == "annee_publication":
            annees = ref.annees_publication or ([ref.annee_publication] if ref.annee_publication else [])
            preuve = _preuve(doc, _champ(doc, "Date de publication"), ref.date_publication)
            if int(v.nombre) in annees:
                points.append(_point("annee_publication", "confirmee",
                                     f"L’article a bien été publié en {int(v.nombre)} (le {date_fr(ref.date_publication)}).",
                                     v, texte, valeur_source=str(int(v.nombre)), preuve=preuve))
            else:
                expl = (f"L’article désigné par ce DOI a été publié le {date_fr(ref.date_publication)} dans {ref.revue}, "
                        f"et non en {v.brut}.")
                if v.nombre < PREMIERE_REVUE or v.nombre > date.today().year:
                    expl += f" « {v.brut} » n’est d’ailleurs pas une année de publication possible pour une revue scientifique."
                if int(v.nombre) in annee_mesure:
                    expl += f" {v.brut} est l’année de collecte des données, pas celle de la publication."
                points.append(_point("annee_publication", "contredite", expl, v, texte,
                                     valeur_source=str(ref.annee_publication), preuve=preuve))
        elif v.role in ("volume", "numero", "article"):
            attendu = {"volume": ref.volume, "numero": ref.numero, "article": ref.article}[v.role]
            if not attendu:
                points.append(_point(v.role, "non_verifiable", "La notice officielle ne précise pas cette valeur.", v, texte))
                continue
            preuve = _preuve(doc, _champ(doc, "Revue"), next((t for n, t in doc.champs if n.startswith("Revue")), None))
            ok = attendu.strip().lstrip("0") == v.brut.strip().lstrip("0")
            points.append(_point(v.role, "confirmee" if ok else "contredite",
                                 f"La notice officielle indique {LIBELLES[v.role].lower()} {attendu}." + ("" if ok else f" Le texte indique {v.brut}."),
                                 v, texte, valeur_source=attendu, preuve=preuve))

    if ref.revue:
        preuve = _preuve(doc, _champ(doc, "Revue"), ref.revue)
        # Le nom de la revue est cherché hors des DOI et adresses : « 10.3390/fluids3040068 » ne dit
        # pas que l'article est paru dans « Fluids » (le texte peut citer une autre revue).
        lo = normaliser(_IDENTIFIANTS.sub(lambda m: " " * len(m.group(0)), p.texte))
        i = lo.find(normaliser(ref.revue))
        if i >= 0 and (i == 0 or not lo[i - 1].isalnum()):
            debut = p.debut + i
            points.append(_point("revue", "confirmee", f"L’article est bien paru dans la revue {ref.revue}.",
                                 passage=Passage(texte=texte[debut:debut + len(ref.revue)], debut=debut, fin=debut + len(ref.revue)),
                                 valeur_texte=texte[debut:debut + len(ref.revue)], valeur_source=ref.revue, preuve=preuve))
        else:
            m = _REVUE.search(p.texte)
            if m:
                debut = p.debut + m.start(1)
                points.append(_point("revue", "contredite", f"L’article désigné par ce DOI est paru dans {ref.revue}, pas dans « {m.group(1)} ».",
                                     passage=Passage(texte=m.group(1), debut=debut, fin=debut + len(m.group(1))),
                                     valeur_texte=m.group(1), valeur_source=ref.revue, preuve=preuve))

    point_auteurs = _auteurs(texte, p, ref, doc, aff.type == "identite")
    if point_auteurs:
        points.append(point_auteurs)
    point_titre = _titre(texte, p, ref, doc)
    if point_titre:
        points.append(point_titre)
    return points


def point_periode(texte: str, v: Valeur, docs: list[Document], annee_publication: int | None, aff_id: int | None = None) -> PointVerifie:
    annee = int(v.nombre)
    tous = docs
    docs = [d for d in docs if d.peut_confirmer]
    if tous and not docs:
        note = next((d.note for d in tous if d.note), "")
        return _point("periode", "source_insuffisante", f"La source rattachée ne porte pas sur ces mesures : la date n’est pas vérifiée. {note}".strip(), v, texte)
    for doc in docs:
        mesures = _annees_de_mesure(doc, aff_id)
        trouve = next(((c, ph) for a, c, ph in mesures if a == annee), None)
        if trouve:
            expl = f"La source situe aussi les observations en {annee}."
            if annee_publication and annee_publication != annee:
                expl += (f" {annee} est l’année de collecte des données et {annee_publication} celle de la publication : "
                         "deux événements différents, sans contradiction.")
            return _point("periode", "confirmee", expl, v, texte, valeur_source=str(annee), preuve=_preuve(doc, trouve[0], trouve[1]))
    for doc in docs:
        mesures = _annees_de_mesure(doc, aff_id)
        autres = sorted({a for a, _, ph in mesures if re.search(r"measur|mesur|monitor|carried out|collect|record|relev|suivi", normaliser(ph))})
        if autres and v.role == "periode":
            a, champ, ph = next(x for x in mesures if x[0] == autres[0])
            return _point("periode", "contredite",
                          f"La source situe les mesures en {', '.join(map(str, autres))}, et non en {annee}.",
                          v, texte, valeur_source=", ".join(map(str, autres)), preuve=_preuve(doc, champ, ph))
    if not docs:
        return _point("periode", "non_verifiable", "Aucune source n’a pu être consultée : cette date n’est pas vérifiée.", v, texte)
    return _point("periode", "non_verifiable",
                  f"L’année {annee} n’apparaît dans aucune des sources consultées : elle n’est pas vérifiée (ce qui ne la rend pas fausse).",
                  v, texte)


def point_valeur(texte: str, v: Valeur, docs: list[Document], aff_id: int | None = None) -> PointVerifie:
    aspect = v.role if v.role in LIBELLES else "nombre"
    if not docs:
        return _point(aspect, "non_verifiable", "Aucune source n’a pu être consultée : cette valeur n’est pas vérifiée.", v, texte)
    differentes: list[tuple[Valeur, Document, str, str]] = []
    # Seules les sources qui mesurent le résultat peuvent porter une valeur, et seulement dans
    # leur propre texte (résumé, extraits) : jamais dans le commentaire du musée sur ce qu'elles
    # n'établissent pas (« elle ne mesure aucune baisse de 8 °C » ne confirme pas 8 °C).
    mesurantes = [d for d in docs if d.peut_confirmer]
    if not mesurantes:
        note = next((d.note for d in docs if d.note), "")
        return _point(aspect, "source_insuffisante",
                      f"La source rattachée ne mesure pas ce résultat : la valeur {v.affichage()} n’est pas vérifiée. {note}".strip(), v, texte)
    for doc in mesurantes:
        for champ, ph in doc.phrases(aff_id):
            for w in quantites.valeurs(ph):
                if w.role in ("annee_publication", "periode", "annee", "volume", "numero", "article", "date"):
                    continue
                if quantites.egales(v, w):
                    # Un même nombre ne prouve pas le même sens (« 100 % » peut être une borne
                    # d'intervalle) : sans jugement du sens sur une citation exacte, rien n'est confirmé.
                    return _point(aspect, "non_verifiable",
                                  f"La même valeur ({w.brut}) figure dans la source (passage cité), mais le serveur seul ne peut pas "
                                  "établir qu’elle décrit la même chose : elle n’est pas comptée comme confirmée.",
                                  v, texte, valeur_source=w.affichage(), preuve=_preuve(doc, champ, ph))
                if (v.unite or None) == (w.unite or None) and v.unite:
                    differentes.append((w, doc, champ, ph))
    if differentes:
        w, doc, champ, ph = differentes[0]
        autres = ", ".join(dict.fromkeys(x[0].brut for x in differentes))
        return _point(aspect, "non_verifiable",
                      f"La valeur {v.affichage()} n’apparaît pas dans les sources. La source donne {autres} (passage cité) ; "
                      "les règles du serveur ne peuvent pas établir seules que c’est la même grandeur : différence à examiner.",
                      v, texte, preuve=_preuve(doc, champ, ph))
    return _point(aspect, "non_verifiable",
                  f"La valeur {v.affichage()} n’apparaît dans aucune des sources consultées : elle n’est pas vérifiée "
                  "(aucune valeur de remplacement n’est proposée).", v, texte)


# --------------------------------------------------------------------------- jugement du modèle (vérifié)


def _statut_llm(v: object) -> str:
    brut = normaliser(str(v or "")).replace(" ", "_").replace("-", "_")
    if brut.startswith("partiel"):
        return "partiellement_confirmee"
    if brut.startswith(("confirm", "etay", "support")):
        return "confirmee"
    if brut.startswith(("contred", "contradict", "refut")):
        return "contredite"
    if brut.startswith(("sans_objet", "n/a", "na")):
        return "sans_objet"
    if brut.startswith(("insuffis", "source_insuff")):
        return "source_insuffisante"
    return "non_verifiable"


class ValeurLlm(BaseModel):
    valeur_texte: str = ""
    valeur_source: str | None = None
    statut: str = "non_verifiable"
    explication: str = ""

    _norm = field_validator("statut", mode="before")(classmethod(lambda cls, v: _statut_llm(v)))


class JugementLlm(BaseModel):
    affirmation_id: int
    statut: str = "non_verifiable"
    document_id: str | None = None
    citation: str | None = None
    explication: str = ""
    valeurs: list[ValeurLlm] = []

    _norm = field_validator("statut", mode="before")(classmethod(lambda cls, v: _statut_llm(v)))


class VerificationLlm(BaseModel):
    verifications: list[JugementLlm] = []


Verificateur = Callable[[list[dict], list[dict]], VerificationLlm]


def _valeur_dans(brut: str, cibles: list[Valeur]) -> Valeur | None:
    lues = quantites.valeurs(brut) or []
    if not lues:
        try:
            lues = [Valeur(brut=brut, nombre=float(brut.replace(",", ".")), unite=None, role="nombre", approx=None, debut=0, fin=len(brut))]
        except ValueError:
            return None
    lu = lues[0]
    return next((c for c in cibles if c.nombre == lu.nombre and (not lu.unite or lu.unite == c.unite)), None)


def appliquer_jugement(texte: str, aff: Affirmation, vals: list[Valeur], docs: list[Document], j: JugementLlm,
                       points: list[PointVerifie], rejets: list[str]) -> list[PointVerifie]:
    """Intègre le jugement du modèle, après contrôle : citation exacte, chiffres présents dans la citation."""
    doc = next((d for d in docs if d.cle == (j.document_id or "").strip()), None)
    trouve = doc.localiser(j.citation) if doc else None
    statut = j.statut
    explication = j.explication.strip()
    if statut in ("confirmee", "partiellement_confirmee", "contredite") and trouve is None:
        if j.citation:
            cite = j.citation.strip()
            cite = cite if len(cite) <= 110 else cite[:109] + "…"
            rejets.append(f"Jugement de l’IA sur l’affirmation {aff.id} écarté : sa citation « {cite} » est introuvable dans la source.")
        statut, explication = "non_verifiable", "Le modèle n’a cité aucun passage exact d’une source à l’appui de son jugement : rien n’est retenu."
    if (statut in ("confirmee", "partiellement_confirmee", "contredite") and trouve and not est_bibliographique(aff, points)
            and not est_texte_article(trouve[0])):
        # Un résultat se vérifie dans le texte de l'article, pas dans son titre ni dans sa notice.
        rejets.append(f"Jugement de l’IA sur l’affirmation {aff.id} non retenu : il s’appuie sur « {trouve[0]} », "
                      "une métadonnée, et non sur le texte de l’article.")
        statut, explication = "non_verifiable", (f"Le seul appui trouvé est le champ « {trouve[0]} » : une métadonnée ne "
                                                  "prouve pas un résultat. Le texte de l’article consulté ne traite pas ce point.")
        trouve = None
    if statut in ("confirmee", "partiellement_confirmee") and doc and not doc.peut_confirmer:
        statut, explication = "source_insuffisante", doc.note or "La source rattachée ne mesure pas ce résultat."
    preuve = _preuve(doc, trouve[0], trouve[1]) if doc and trouve else None

    # Les chiffres du jugement remplacent les contrôles simples des mêmes valeurs (sauf dates et références).
    remplaces: set[int] = set()
    nouveaux: list[PointVerifie] = []
    for jv in j.valeurs:
        v = _valeur_dans(jv.valeur_texte, [x for x in vals if x.role not in ("annee_publication", "periode", "annee", "volume", "numero", "article", "date")])
        if v is None:
            continue
        vs = _valeur_dans(jv.valeur_source, quantites.valeurs(trouve[1])) if (jv.valeur_source and trouve) else None
        aspect = v.role if v.role in LIBELLES else "nombre"
        expl = jv.explication.strip()
        if vs is None:
            st = "non_verifiable"
            expl = expl if jv.statut == "non_verifiable" and expl else f"La valeur {v.affichage()} n’est pas donnée par le passage cité de la source : elle n’est pas vérifiée."
        elif quantites.egales(v, vs):
            st = "confirmee" if jv.statut in ("confirmee", "partiellement_confirmee") else "non_verifiable"
        else:
            # Valeurs différentes : contradiction si le modèle la constate, pour la valeur ou pour
            # l'affirmation, sur la foi d'une citation vérifiée qui contient la valeur de la source.
            st = "contredite" if "contredite" in (jv.statut, statut) else "non_verifiable"
        remplaces.add(v.debut)
        nouveaux.append(_point(aspect, st, expl or ("Valeur identique dans la source." if st == "confirmee" else "Valeur non établie."),
                               v, texte, valeur_source=vs.affichage() if vs else None,
                               preuve=preuve if vs is not None else None, origine="ia"))
    points = [p for p in points if not (p.passage and p.passage.debut in remplaces and p.aspect not in ASPECTS_BIBLIO | {"periode"})]
    # Une valeur que les règles n'ont que retrouvée (« même nombre, sens non contrôlé ») est
    # confirmée si le modèle confirme l'affirmation avec une citation exacte contenant cette valeur.
    if statut == "confirmee" and trouve and doc and doc.peut_confirmer:
        cites = quantites.valeurs(trouve[1])
        par_debut = {v.debut: v for v in vals}
        for i, p in enumerate(points):
            v = par_debut.get(p.passage.debut) if p.passage else None
            if (p.statut in ("partiellement_confirmee", "non_verifiable") and p.origine == "regles"
                    and p.aspect not in ASPECTS_BIBLIO and v is not None):
                vs = next((c for c in cites if quantites.egales(v, c)), None)
                if vs is not None:
                    points[i] = p.model_copy(update={
                        "statut": "confirmee", "origine": "ia", "preuve": preuve, "valeur_source": vs.affichage(),
                        "explication": f"La valeur {vs.affichage()} figure dans le passage cité, et le jugement de l’IA "
                                       "établit qu’elle décrit la même chose que le texte.",
                    })
    points += nouveaux
    if statut != "sans_objet":
        points.append(PointVerifie(aspect="contenu", libelle=LIBELLES["contenu"], statut=statut,  # type: ignore[arg-type]
                                   explication=explication or STATUTS[statut], preuve=preuve, origine="ia"))
    return points


# --------------------------------------------------------------------------- bilan d'une affirmation


def _liste(points: list[PointVerifie]) -> str:
    return ", ".join(p.libelle.lower() + (f" ({p.valeur_texte})" if p.valeur_texte and p.aspect != "contenu" else "") for p in points)


def bilan(aff: Affirmation, points: list[PointVerifie], docs: list[Document], mode: str) -> VerificationAffirmation:
    if aff.type == "opinion":
        return VerificationAffirmation(
            type="opinion", statut="non_verifiable", statut_libelle=STATUTS["non_verifiable"], points=[],
            justification="Opinion ou jugement de valeur : ce n’est pas un fait qu’une source pourrait confirmer ou contredire. "
                          "Elle n’entre pas dans le score.",
            sources=[d.id for d in docs], portee="non_factuelle", statut_bibliographique=None, statut_scientifique=None,
            centrale=False,
        )
    if aff.type == "extrapolation":
        # Une source qui observe un cas ne confirme pas la généralisation : au mieux, en partie.
        points = [p.model_copy(update={
            "statut": "partiellement_confirmee",
            "explication": p.explication.rstrip(". ") + ". La source établit le cas observé, pas la généralisation qu’en tire le texte.",
        }) if p.statut == "confirmee" and p.aspect == "contenu" else p for p in points]
    contredits = [p for p in points if p.statut == "contredite"]
    confirmes = [p for p in points if p.statut == "confirmee"]
    partiels = [p for p in points if p.statut == "partiellement_confirmee"]
    ouverts = [p for p in points if p.statut in ("non_verifiable", "source_insuffisante")]
    if contredits:
        statut = "contredite"
        justification = "Contredite par la source : " + "; ".join(
            f"{p.libelle.lower()} — texte : {p.valeur_texte}, source : {p.valeur_source}" if p.valeur_source and p.valeur_texte else p.explication.rstrip(". ")
            for p in contredits) + "."
        if confirmes:
            justification += f" Éléments exacts par ailleurs : {_liste(confirmes)}."
    elif confirmes and not partiels and not ouverts:
        statut = "confirmee"
        justification = f"Tous les éléments contrôlés concordent avec la source : {_liste(confirmes)}."
    elif confirmes or partiels:
        statut = "partiellement_confirmee"
        justification = f"Confirmé : {_liste(confirmes + partiels)}."
        if ouverts:
            justification += f" Non vérifié : {_liste(ouverts)}."
    elif any(p.statut == "source_insuffisante" for p in points) or (docs and all(not d.peut_confirmer for d in docs) and not points):
        statut = "source_insuffisante"
        note = next((p.explication for p in points if p.statut == "source_insuffisante"), None) or next((d.note for d in docs if d.note), "")
        justification = f"La source rattachée ne suffit pas à établir cette affirmation. {note}".strip()
    else:
        statut = "non_verifiable"
        if not docs:
            justification = "Aucune source consultable ne traite de cette affirmation : elle n’est pas vérifiée, ce qui ne veut pas dire qu’elle est fausse."
        elif mode == "regles" and not points:
            justification = ("Les règles locales ne comprennent pas le sens des phrases : seules les dates, valeurs et références "
                             "sont confrontées aux sources. Ce contenu reste non vérifié.")
        else:
            justification = "Les sources consultées ne traitent pas de ce point : il reste non vérifié (sans être tenu pour faux)."
    portee, statut_bib, statut_sci, centrale = natures(aff, points)
    if portee != "bibliographique" and statut_sci in ("non_verifiable", "source_insuffisante") and statut_bib == "confirmee":
        justification += (" La référence est exacte, mais cela ne confirme pas le contenu scientifique attribué à l’article.")
    return VerificationAffirmation(
        type=_type(aff, points), statut=statut, statut_libelle=STATUTS[statut],  # type: ignore[arg-type]
        points=points, justification=justification, sources=[d.id for d in docs],
        portee=portee, statut_bibliographique=statut_bib, statut_scientifique=statut_sci, centrale=centrale,  # type: ignore[arg-type]
    )


def est_bibliographique(aff: Affirmation, points: list[PointVerifie]) -> bool:
    """L'affirmation ne porte-t-elle que sur la référence ? (« publiée en 2018 », « par H. Breesch… »)
    Une date ou un nombre dont toutes les valeurs sont bibliographiques (année de publication,
    volume, numéro, article) en fait partie, quel que soit le type proposé par le modèle."""
    if aff.type in ("reference", "identite"):
        return True
    valeurs = {p.aspect for p in points if p.aspect in ASPECTS_VALEUR}
    return aff.type in ("date", "nombre", "fait") and bool(valeurs) and valeurs <= {"annee_publication", "volume", "numero", "article"}


def statut_de(points: list[PointVerifie]) -> str:
    """Statut d'un ensemble de points : une contradiction l'emporte ; « confirmée » exige que tout concorde."""
    st = {p.statut for p in points}
    if "contredite" in st:
        return "contredite"
    if "confirmee" in st and st <= {"confirmee"}:
        return "confirmee"
    if st & {"confirmee", "partiellement_confirmee"}:
        return "partiellement_confirmee"
    if "source_insuffisante" in st:
        return "source_insuffisante"
    return "non_verifiable"


def natures(aff: Affirmation, points: list[PointVerifie]) -> tuple[str, str | None, str | None, bool]:
    """(portée, statut bibliographique, statut scientifique, centrale).

    Bibliographique : DOI, année, revue, auteurs, titre… (et tout le contenu d'une affirmation qui
    ne porte que sur la référence ou sur « qui »). Scientifique : le reste — résultats, valeurs,
    lieu, méthode, période de mesure. Une affirmation est centrale si elle donne un résultat ou
    une valeur chiffrée."""
    if aff.type == "opinion":
        return "non_factuelle", None, None, False
    seule = est_bibliographique(aff, points)
    if seule:
        biblio, science = points, []
    else:
        biblio = [p for p in points if p.aspect in ASPECTS_BIBLIO]
        science = [p for p in points if p.aspect not in ASPECTS_BIBLIO]
    if seule or (biblio and not science):
        portee = "bibliographique"
    elif biblio:
        portee = "mixte"
    else:
        portee = "scientifique"
    statut_bib = statut_de(biblio) if biblio else None
    statut_sci = None if portee == "bibliographique" else (statut_de(science) if science else "non_verifiable")
    centrale = portee != "bibliographique" and (
        aff.type in ("resultat", "nombre", "extrapolation") or any(p.aspect in ASPECTS_MESURE for p in science))
    return portee, statut_bib, statut_sci, centrale


def _type(aff: Affirmation, points: list[PointVerifie]) -> str:
    """Nature de l'affirmation après contrôle. Une affirmation chiffrée ou un résultat qui cite une
    référence reste un résultat : seule une affirmation qui ne porte que sur la référence devient
    « reference » (moteur 4 ; avant, la présence d'un DOI reclassait toute la phrase)."""
    aspects = {p.aspect for p in points}
    if aff.type != "fait":
        return aff.type
    if est_bibliographique(aff, points) or (aspects and aspects <= ASPECTS_BIBLIO):
        return "reference"
    if aspects & {"periode", "date"}:
        return "date"
    if aspects & {"pourcentage", "temperature", "duree", "quantite", "nombre"}:
        return "nombre"
    return "fait"


# --------------------------------------------------------------------------- orchestration


@dataclass
class Contexte:
    texte: str
    references: list[ReferenceBiblio]
    rattachements: list[Rattachement]
    mode: str
    verificateur: Verificateur | None = None
    rejets: list[str] = field(default_factory=list)
    # Étapes qui n'ont pas pu être menées (moteur 4) : vérificateur de l'IA indisponible…
    incidents: list[Degradation] = field(default_factory=list)
    # Contenu des articles lu par contenus.consulter, par DOI (None : non consulté).
    contenus: dict[str, list[SourceContenu]] | None = None
    # Mots-clés anglais proposés par l'IA, par affirmation, pour chercher dans l'article.
    termes: dict[int, list[str]] = field(default_factory=dict)


def _phrase(texte: str, p: Passage) -> tuple[int, int]:
    debut = max(texte.rfind(c, 0, p.debut) for c in ".!?\n") + 1
    fins = [i for i in (texte.find(c, p.fin) for c in ".!?\n") if i >= 0]
    return debut, (min(fins) + 1 if fins else len(texte))


def references_de(texte: str, aff: Affirmation, refs: list[ReferenceBiblio]) -> list[ReferenceBiblio]:
    """La référence qui porte l'affirmation : citée dans la même phrase, sinon la dernière citée
    avant elle, sinon l'unique référence du texte."""
    if not refs:
        return []
    debut, fin = _phrase(texte, aff.passage)
    meme = [r for r in refs if debut <= r.passage.debut < fin]
    if meme:
        return meme
    avant = [r for r in refs if r.passage.debut < aff.passage.debut]
    if avant:
        return [avant[-1]]
    return refs if len(refs) == 1 else []


def _meme_phrase(texte: str, a: Passage, b: Passage) -> bool:
    debut, fin = _phrase(texte, a)
    return debut <= b.debut < fin or (a.debut < b.fin and b.debut < a.fin)


def source_par_reference(texte: str, aff: Affirmation, refs: list[ReferenceBiblio], pertinentes: set[str]) -> Affirmation:
    """Critère « source identifiable » d'après la référence réellement consultée (moteur 4).

    - Référence résolue ET pertinente (l'article a établi quelque chose sur cette affirmation, ou,
      pour une affirmation qui ne porte que sur la référence, sur au moins une affirmation du texte) :
      la source est identifiable, même si le fragment cité ne la nomme pas.
    - Référence résolue mais non pertinente (contenu inaccessible, ou sans rapport) : le critère
      devient neutre — un DOI valide sans rapport n'apporte aucun point, et son absence de preuve
      n'est pas non plus une faute du texte.
    - DOI inexistant ou invalide : ce n'est pas une source, même si le modèle l'a signalée comme telle.
    """
    resolues = [r for r in refs if r.statut == "resolue"]
    utiles = [r for r in resolues if f"doi:{r.doi}" in pertinentes]
    fausse = next((r for r in refs if r.statut in ("introuvable", "invalide")), None)
    if not resolues and fausse is None:
        return aff
    criteres = []
    for c in aff.evaluation.criteres:
        if c.cle == "source":
            if utiles and not c.documente:
                c = c.model_copy(update={"documente": True, "non_verifie": False, "neutre": False, "passage": utiles[0].passage,
                                         "explication": f"Le texte rattache cette affirmation à une publication précise (doi:{utiles[0].doi}), "
                                                        "retrouvée dans le registre, et dont le contenu a pu être confronté à l’affirmation."})
            elif not resolues and fausse is not None and c.documente:
                c = c.model_copy(update={"documente": False, "passage": fausse.passage,
                                         "explication": f"La référence citée ({fausse.doi}) ne désigne aucune publication : elle ne permet pas de remonter à une source."})
            elif resolues and not utiles and (not c.documente or c.passage is None
                                              or any(_meme_phrase(texte, c.passage, r.passage) for r in resolues)):
                r = resolues[0]
                c = c.model_copy(update={"documente": False, "neutre": True, "passage": r.passage,
                                         "explication": f"Le texte cite une publication réelle (doi:{r.doi}), mais son contenu n’a rien établi "
                                                        "sur cette affirmation (article inaccessible ou sans rapport) : cette référence n’apporte "
                                                        "aucun point, ni pour ni contre."})
        criteres.append(c)
    score = sum(c.documente for c in criteres)
    ev = aff.evaluation.model_copy(update={
        "criteres": criteres, "score": score,
        "libelle": f"{score}/{aff.evaluation.total} " + ("élément documenté" if score == 1 else "éléments documentés"),
        "manquants": [c.libelle for c in criteres if not c.documente and not c.neutre],
    })
    return aff.model_copy(update={"evaluation": ev})


def pertinentes_par_affirmation(affirmations: list[Affirmation]) -> tuple[dict[int, set[str]], set[str]]:
    """Sources qui ont établi (confirmé, en partie ou contredit) le contenu de chaque affirmation, et
    l'ensemble des sources pertinentes pour au moins une affirmation sur le contenu."""
    par_aff: dict[int, set[str]] = {}
    for a in affirmations:
        v = a.verification
        if v is None or v.portee in ("bibliographique", "non_factuelle"):
            continue
        par_aff[a.id] = {p.preuve.source_id for p in v.points
                         if p.preuve and p.aspect not in ASPECTS_BIBLIO and p.statut in ("confirmee", "partiellement_confirmee", "contredite")}
    return par_aff, set().union(*par_aff.values()) if par_aff else set()


BUDGET_PASSAGES = 6000  # caractères de texte intégral transmis au modèle, toutes affirmations confondues


def verifier(ctx: Contexte, affirmations: list[Affirmation]) -> tuple[list[Affirmation], SyntheseVerification, list[ReferenceBiblio]]:
    texte = ctx.texte
    toutes = quantites.valeurs(texte)
    contenus = ctx.contenus or {}
    docs_ref = {r.doi: document_de_reference(r, contenus.get(r.doi) if ctx.contenus is not None else None) for r in ctx.references}
    docs_par_aff: dict[int, list[Document]] = {}
    points_par_aff: dict[int, list[PointVerifie]] = {}
    vals_par_aff: dict[int, list[Valeur]] = {}

    for aff in affirmations:
        refs = references_de(texte, aff, ctx.references)
        docs = [d for d in (docs_ref.get(r.doi) for r in refs) if d is not None]
        for r in ctx.rattachements:
            if r.affirmation_id == aff.id:
                docs += documents_du_musee(r)
        vals = quantites.dans(toutes, aff.passage.debut, aff.passage.fin)
        # Passages du texte intégral pertinents pour cette affirmation (jamais pour une affirmation
        # purement bibliographique : la référence se vérifie dans la notice, pas dans l'article).
        if aff.type not in ("reference", "identite"):
            requete = " ".join([aff.passage.texte, aff.enonce, *ctx.termes.get(aff.id, [])])
            mesures = [v for v in vals if v.role not in ("annee_publication", "volume", "numero", "article")]
            for d in docs:
                if d.integral:
                    d.selection[aff.id] = selectionner(d.integral, requete, mesures)
        points: list[PointVerifie] = []
        for r in refs:
            points += points_bibliographiques(texte, aff, vals, r, docs_ref.get(r.doi))
        annee_pub = next((r.annee_publication for r in refs if r.statut == "resolue"), None)
        for v in vals:
            if v.role in ("periode", "annee"):
                points.append(point_periode(texte, v, docs, annee_pub, aff.id))
            elif v.role in ASPECTS_MESURE:
                points.append(point_valeur(texte, v, docs, aff.id))
            elif v.role in ("annee_publication", "volume", "numero", "article") and not refs:
                points.append(_point(v.role, "non_verifiable", "Le texte ne cite aucune référence consultable (DOI) : cette valeur n’est pas vérifiée.", v, texte))
        docs_par_aff[aff.id] = docs
        points_par_aff[aff.id] = points
        vals_par_aff[aff.id] = vals

    # Jugement du sens par le modèle : une seule requête, uniquement s'il y a des sources.
    if ctx.verificateur is not None and any(docs_par_aff.values()):
        uniques: dict[str, Document] = {}
        for docs in docs_par_aff.values():
            for d in docs:
                uniques.setdefault(d.id, d)
        for i, d in enumerate(uniques.values(), start=1):
            d.cle = f"D{i}"
        for docs in docs_par_aff.values():
            for d in docs:
                d.cle = uniques[d.id].cle
        demandes = [
            {"affirmation_id": a.id, "affirmation": a.passage.texte, "enonce": a.enonce,
             "documents": [d.cle for d in docs_par_aff[a.id]],
             "deja_controle": sorted({p.libelle for p in points_par_aff[a.id] if p.aspect in ASPECTS_BIBLIO | {"periode"}})}
            for a in affirmations if docs_par_aff[a.id]
        ]
        documents = [{"id": d.cle, "reference": d.reference,
                      "champs": [{"nom": n, "texte": t} for n, t in d.champs + _passages_transmis(d)]}
                     for d in uniques.values()]
        try:
            reponse = ctx.verificateur(demandes, documents)
        except Exception as e:  # noqa: BLE001 — le jugement du modèle est un complément : jamais bloquant
            code = getattr(e, "code", None) or type(e).__name__
            ctx.rejets.append(f"Jugement du sens par l’IA indisponible ({code}) : seuls les contrôles du serveur sont retenus.")
            ctx.incidents.append(Degradation(
                service="ia_verification", code=str(code), transitoire=True,
                message=("Le vérificateur de l’IA n’a pas pu confronter le sens des affirmations aux sources"
                         + (" (quota d’utilisation atteint)" if code == "trop_de_demandes" else " (service indisponible)")
                         + " : seuls les contrôles automatiques du serveur (dates, chiffres, références) ont été faits."),
            ))
            reponse = VerificationLlm()
        for j in reponse.verifications:
            aff = next((a for a in affirmations if a.id == j.affirmation_id), None)
            if aff is None or not docs_par_aff.get(aff.id):
                continue
            points_par_aff[aff.id] = appliquer_jugement(texte, aff, vals_par_aff[aff.id], docs_par_aff[aff.id], j,
                                                         points_par_aff[aff.id], ctx.rejets)

    elif ctx.verificateur is None and ctx.mode == "ia" and any(docs_par_aff.values()):
        ctx.incidents.append(Degradation(
            service="ia_verification", code="verificateur_absent", transitoire=False,
            message="Aucun vérificateur de l’IA n’est disponible sur ce serveur : le sens des affirmations n’a pas été "
                    "confronté aux sources, seuls les contrôles automatiques (dates, chiffres, références) ont été faits.",
        ))

    sortie = []
    for aff in affirmations:
        v = bilan(aff, points_par_aff[aff.id], docs_par_aff[aff.id], ctx.mode)
        sortie.append(aff.model_copy(update={"verification": v, "type": v.type}))

    # Source identifiable : seulement par une référence qui a établi quelque chose (moteur 4).
    par_aff, globales = pertinentes_par_affirmation(sortie)
    sortie = [source_par_reference(
        texte, a, references_de(texte, a, ctx.references),
        globales if a.verification and a.verification.portee == "bibliographique" else par_aff.get(a.id, set()),
    ) for a in sortie]

    # Ce qui a été lu de chaque article, et combien de ses phrases ont servi de preuves candidates.
    refs_sortie = []
    for r in ctx.references:
        d = docs_ref.get(r.doi)
        lus = []
        for src in contenus.get(r.doi, []):
            noms = {src.champ(sec) for sec, _ in src.sections}
            retenus = len({ph for sel in (d.selection.values() if d else []) for n, ph in sel if n in noms})
            if src.nature == "resume" and src.statut == "consulte":
                retenus = len(src.sections)
            lus.append(ContenuConsulte(origine=src.origine, nature=src.nature, statut=src.statut, libelle=src.libelle,  # type: ignore[arg-type]
                                       url=src.url, message=src.message, caracteres=src.caracteres, passages_retenus=retenus,
                                       transitoire=src.transitoire))
        maj: dict[str, Any] = {"pertinente": (f"doi:{r.doi}" in globales) if r.statut == "resolue" else None}
        if lus:
            maj["contenus"] = lus
        refs_sortie.append(r.model_copy(update=maj))
    return sortie, synthese(sortie, docs_ref, docs_par_aff), refs_sortie


def _passages_transmis(d: Document) -> list[tuple[str, str]]:
    """Union, dans l'ordre de l'article, des phrases du texte intégral retenues pour les
    affirmations, dans la limite du budget (les mieux classées de chaque affirmation d'abord)."""
    retenues: list[tuple[str, str]] = []
    for rang in range(3):
        for sel in d.selection.values():
            if rang < len(sel) and sel[rang] not in retenues:
                if sum(len(t) for _, t in retenues) + len(sel[rang][1]) > BUDGET_PASSAGES:
                    continue
                retenues.append(sel[rang])
    ordre = {x: i for i, x in enumerate(d.integral)}
    return sorted(retenues, key=lambda x: ordre.get(x, 0))


def synthese(affirmations: list[Affirmation], docs_ref: dict, docs_par_aff: dict[int, list[Document]]) -> SyntheseVerification:
    compte = {k: 0 for k in STATUTS}
    valeurs_contredites = 0
    for a in affirmations:
        if a.verification:
            compte[a.verification.statut] += 1
            valeurs_contredites += sum(p.statut == "contredite" and p.aspect in ASPECTS_VALEUR for p in a.verification.points)
    sources = list(dict.fromkeys(d.reference for docs in docs_par_aff.values() for d in docs))
    n = len(affirmations)
    if not n:
        libelle = "Aucune affirmation à confronter aux sources."
    elif not sources:
        libelle = ("Aucune source consultable : le texte ne cite aucune publication identifiable (DOI, adresse d’article, "
                   "référence complète) et aucun dossier du musée ne s’y rattache.")
    else:
        pluriels = {"confirmee": "confirmées", "partiellement_confirmee": "partiellement confirmées", "contredite": "contredites",
                    "non_verifiable": "non vérifiables", "source_insuffisante": "à source insuffisante"}
        parts = [f"{compte[k]} {pluriels[k] if compte[k] > 1 else STATUTS[k].lower()}" for k in STATUTS if compte[k]]
        libelle = f"Sur {n} affirmation{'s' if n > 1 else ''} : " + ", ".join(parts) + "."
    return SyntheseVerification(
        confirmees=compte["confirmee"], partielles=compte["partiellement_confirmee"], contredites=compte["contredite"],
        non_verifiables=compte["non_verifiable"], insuffisantes=compte["source_insuffisante"],
        valeurs_contredites=valeurs_contredites, sources_consultees=sources, libelle=libelle,
    )
