"""Vérification des extraits renvoyés par Groq.

Règle d'or : rien n'est montré au visiteur comme « citation du texte » sans avoir été
retrouvé dans le texte soumis. La comparaison tolère uniquement des différences
typographiques (espaces, apostrophes, guillemets, tirets, casse) ; elle ne tolère
aucune reformulation.
"""

import re
from collections.abc import Iterable

from app.schemas.analysis import (
    AnalyseLlm,
    Entite,
    Entites,
    Formulation,
    Incoherence,
    Passage,
)

_EQUIVALENTS = {
    "’": "'", "‘": "'", "ʼ": "'", "`": "'",
    "«": '"', "»": '"', "“": '"', "”": '"', "„": '"',
    " ": " ", " ": " ", " ": " ",
    "–": "-", "—": "-", "‑": "-",
    "…": "...",
}
_HABILLAGE = " \t\n\"'«»“”‘’"


def _normaliser(s: str) -> tuple[str, list[int]]:
    """Forme comparable de `s`, et pour chaque caractère produit son indice d'origine."""
    sortie: list[str] = []
    origine: list[int] = []
    espace_precedent = False
    for i, c in enumerate(s):
        c = _EQUIVALENTS.get(c, c)
        for car in c:
            if car.isspace():
                if espace_precedent:
                    continue
                car, espace_precedent = " ", True
            else:
                espace_precedent = False
            sortie.append(car.lower())
            origine.append(i)
    return "".join(sortie), origine


def localiser(extrait: str | None, texte: str) -> Passage | None:
    """Retrouve `extrait` dans `texte` et renvoie sa position exacte, sinon None."""
    if not extrait:
        return None
    candidats = [extrait.strip(), extrait.strip(_HABILLAGE)]
    candidats.append(candidats[-1].rstrip(" .;,:!?…"))
    for cand in dict.fromkeys(c for c in candidats if len(c) >= 2):
        i = texte.find(cand)
        if i >= 0:
            return Passage(texte=cand, debut=i, fin=i + len(cand))
        norm_texte, origine = _normaliser(texte)
        norm_cand, _ = _normaliser(cand)
        j = norm_texte.find(norm_cand)
        if j >= 0 and norm_cand.strip():
            debut, fin = origine[j], origine[j + len(norm_cand) - 1] + 1
            return Passage(texte=texte[debut:fin], debut=debut, fin=fin)
    return None


# --------------------------------------------------------------------------- détection déterministe

# Filet de sécurité : les nombres et années du texte sont relevés par expression
# régulière, même si le modèle les a oubliés.
_ANNEE = re.compile(r"(?<!\d)(1[89]\d{2}|20\d{2}|21\d{2})(?!\d)")
_NOMBRE = re.compile(
    r"(?<![\w,.])\d+(?:[.,]\d+)?"
    r"(?:[   ]?(?:%|°\s?C|°|€|\$|km/h|km|kg|m²|ans|an|heures|h|fois)(?![A-Za-zÀ-ÿ]))?"
)


def _chevauche(p: Passage, autres: Iterable[Passage]) -> bool:
    return any(p.debut < a.fin and a.debut < p.fin for a in autres)


def _entites_verifiees(valeurs: list[str], texte: str, rejets: list[str], categorie: str) -> list[Entite]:
    resultat: list[Entite] = []
    for v in valeurs:
        p = localiser(v, texte)
        if p is None:
            rejets.append(f"{categorie} « {v} » écarté : absent du texte.")
        elif not _chevauche(p, (e.passage for e in resultat)):
            resultat.append(Entite(valeur=p.texte, passage=p))
    return resultat


def extraire_entites(llm: AnalyseLlm, texte: str, rejets: list[str]) -> Entites:
    dates = _entites_verifiees(llm.entites.dates, texte, rejets, "Date")
    nombres = _entites_verifiees(llm.entites.nombres, texte, rejets, "Nombre")
    for m in _ANNEE.finditer(texte):
        p = Passage(texte=m.group(), debut=m.start(), fin=m.end())
        if not _chevauche(p, (e.passage for e in dates)):
            dates.append(Entite(valeur=p.texte, passage=p))
    for m in _NOMBRE.finditer(texte):
        p = Passage(texte=m.group().strip(), debut=m.start(), fin=m.start() + len(m.group().strip()))
        deja = [e.passage for e in nombres + dates]
        if not _chevauche(p, deja):
            nombres.append(Entite(valeur=p.texte, passage=p))
    return Entites(
        dates=sorted(dates, key=lambda e: e.passage.debut),
        nombres=sorted(nombres, key=lambda e: e.passage.debut),
        lieux=_entites_verifiees(llm.entites.lieux, texte, rejets, "Lieu"),
        noms_propres=_entites_verifiees(llm.entites.noms_propres, texte, rejets, "Nom propre"),
    )


def extraire_formulations(llm: AnalyseLlm, texte: str, rejets: list[str]) -> list[Formulation]:
    resultat: list[Formulation] = []
    for f in llm.formulations:
        p = localiser(f.extrait, texte)
        if p is None:
            rejets.append(f"Formulation « {f.extrait} » écartée : absente du texte.")
        elif not _chevauche(p, (r.passage for r in resultat)):
            resultat.append(Formulation(type=f.type, passage=p, explication=f.explication.strip()))
    return sorted(resultat, key=lambda f: f.passage.debut)


def extraire_incoherences(llm: AnalyseLlm, texte: str, rejets: list[str]) -> list[Incoherence]:
    resultat: list[Incoherence] = []
    for inc in llm.incoherences:
        passages = [p for p in (localiser(e, texte) for e in inc.extraits) if p]
        if inc.extraits and not passages:
            rejets.append(f"Incohérence « {inc.description} » écartée : extraits introuvables.")
            continue
        resultat.append(Incoherence(description=inc.description.strip(), passages=passages))
    return resultat
