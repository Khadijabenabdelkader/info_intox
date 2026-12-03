"""Analyse par règles locales : repli quand l'IA est indisponible, et socle des axes de forme.

Les listes de règles viennent de app/config/methode.json. Les règles cherchent des
expressions littérales dans une copie en minuscules du texte (même longueur, donc mêmes
positions) et vérifient les limites de mots à la main.

Tout extrait produit ici est une tranche du texte soumis : il est donc cité mot pour mot.
"""

from dataclasses import dataclass, field

from app.config.methode import REGLES, TEXTES
from app.schemas.analysis import (
    AffirmationLlm,
    AnalyseLlm,
    AVerifierLlm,
    FormulationLlm,
    IndiceLlm,
    Passage,
)
from app.services.claim_extractor import _ANNEE, _NOMBRE
from app.services.math_engine import _UNIVERSEL, generalisation

ESPACES = " \t\n\r\u00a0\u202f\u2009"
TERMINAUX = ".!?…"
COUPURES = ",;:("
_APOSTROPHES = {"’": "'", "‘": "'", "ʼ": "'"}


# --------------------------------------------------------------------------- primitives


def est_espace(c: str) -> bool:
    return c in ESPACES


def est_alnum(c: str) -> bool:
    return c.isalnum()


def est_majuscule(c: str) -> bool:
    return c.isupper()


def est_lettre(c: str) -> bool:
    return c.isalpha()


def minuscules(texte: str) -> str:
    """Copie en minuscules, apostrophes unifiées, de même longueur que le texte."""
    sortie = []
    for c in texte:
        c = _APOSTROPHES.get(c, c)
        b = c.lower()
        sortie.append(b if len(b) == 1 else c)
    return "".join(sortie)


def passage(texte: str, a: int, b: int) -> Passage:
    return Passage(texte=texte[a:b], debut=a, fin=b)


def rogner(texte: str, a: int, b: int) -> tuple[int, int]:
    while a < b and est_espace(texte[a]):
        a += 1
    while b > a and est_espace(texte[b - 1]):
        b -= 1
    return a, b


def phrases(texte: str) -> list[Passage]:
    """Découpe en phrases : après . ! ? … suivis d'un espace, et à chaque retour à la ligne."""
    res: list[Passage] = []
    n = len(texte)
    debut = 0
    i = 0

    def ajouter(a: int, b: int) -> None:
        a, b = rogner(texte, a, b)
        if b > a:
            res.append(passage(texte, a, b))

    while i < n:
        c = texte[i]
        if c == "\n":
            ajouter(debut, i)
            debut = i + 1
            i += 1
        elif c in TERMINAUX:
            j = i
            while j + 1 < n and texte[j + 1] in TERMINAUX:
                j += 1
            if j + 1 == n or est_espace(texte[j + 1]):
                ajouter(debut, j + 1)
                debut = j + 1
            i = j + 1
        else:
            i += 1
    ajouter(debut, n)
    return res


def nombre_de_mots(s: str) -> int:
    mots = 0
    dans_mot = False
    alnum = False
    for c in s + " ":
        if est_espace(c):
            if dans_mot and alnum:
                mots += 1
            dans_mot = alnum = False
        else:
            dans_mot = True
            alnum = alnum or est_alnum(c)
    return mots


def occurrences(lo: str, motif: str, a: int = 0, b: int | None = None, prefixe: bool = False) -> list[tuple[int, int]]:
    """Positions de `motif` (déjà en minuscules) dans lo[a:b], en mots entiers."""
    b = len(lo) if b is None else b
    res: list[tuple[int, int]] = []
    i = lo.find(motif, a)
    while 0 <= i and i + len(motif) <= b:
        f = i + len(motif)
        avant = i == 0 or not est_alnum(lo[i - 1]) or not est_alnum(motif[0])
        apres = prefixe or f == len(lo) or not est_alnum(lo[f]) or not est_alnum(motif[-1])
        if avant and apres:
            res.append((i, f))
        i = lo.find(motif, i + 1)
    return res


def premiere(lo: str, motifs: list[str], a: int, b: int) -> tuple[int, int] | None:
    """Occurrence la plus à gauche ; à égalité, le motif listé en premier."""
    meilleure: tuple[int, int] | None = None
    for m in motifs:
        occ = occurrences(lo, m, a, b)
        if occ and (meilleure is None or occ[0][0] < meilleure[0]):
            meilleure = occ[0]
    return meilleure


def clause(texte: str, a: int, apres: int, fin: int) -> Passage:
    """De `a` jusqu'à la première coupure (, ; : () après `apres`, sans dépasser la phrase."""
    b = apres
    while b < fin and texte[b] not in COUPURES:
        b += 1
    while b > a and (est_espace(texte[b - 1]) or texte[b - 1] in TERMINAUX):
        b -= 1
    maxi = REGLES["extrait_max"]
    if b - a > maxi:
        k = texte[a:a + maxi].rfind(" ")
        b = a + (k if k > 0 else maxi)
        while b > a and est_espace(texte[b - 1]):
            b -= 1
    return passage(texte, a, b)


def sans_chevauchement(candidats: list[Passage], deja: list[Passage]) -> list[Passage]:
    garde = list(deja)
    res: list[Passage] = []
    for p in candidats:
        if not any(p.debut < g.fin and g.debut < p.fin for g in garde):
            garde.append(p)
            res.append(p)
    return res


def _tries(passages: list[Passage]) -> list[Passage]:
    return sorted(passages, key=lambda p: (p.debut, -(p.fin - p.debut)))


# --------------------------------------------------------------------------- détections de forme


@dataclass
class Detections:
    ton_mots: list[Passage] = field(default_factory=list)
    ton_ponctuation: list[Passage] = field(default_factory=list)
    ton_majuscules: list[Passage] = field(default_factory=list)
    pression: list[Passage] = field(default_factory=list)
    generalisations: list[tuple[Passage, str]] = field(default_factory=list)
    phrases: list[Passage] = field(default_factory=list)

    @property
    def ton(self) -> list[tuple[Passage, str]]:
        return sorted(
            [(p, TEXTES["ton_mot"]) for p in self.ton_mots]
            + [(p, TEXTES["ton_ponctuation"]) for p in self.ton_ponctuation]
            + [(p, TEXTES["ton_majuscules"]) for p in self.ton_majuscules],
            key=lambda x: (x[0].debut, x[0].fin),
        )


def detecter(texte: str) -> Detections:
    lo = minuscules(texte)
    d = Detections(phrases=phrases(texte))

    mots = [passage(texte, a, f) for m in REGLES["sensationnel"] for a, f in occurrences(lo, m)]
    d.ton_mots = sans_chevauchement(_tries(mots), [])

    runs: list[Passage] = []
    i = 0
    while i < len(texte):
        if texte[i] == "!":
            j = i
            while j < len(texte) and texte[j] == "!":
                j += 1
            if j - i >= 2:
                runs.append(passage(texte, i, j))
            i = j
        else:
            i += 1
    d.ton_ponctuation = sans_chevauchement(runs, d.ton_mots)

    criardes = []
    for p in d.phrases:
        lettres = [c for c in p.texte if est_lettre(c)]
        maj = [c for c in lettres if est_majuscule(c)]
        if len(lettres) >= REGLES["majuscules_lettres_min"] and len(maj) >= REGLES["majuscules_ratio"] * len(lettres):
            criardes.append(p)
    d.ton_majuscules = sans_chevauchement(criardes, d.ton_mots + d.ton_ponctuation)

    pressions = [passage(texte, a, f) for m in REGLES["pression"] for a, f in occurrences(lo, m)]
    d.pression = sans_chevauchement(_tries(pressions), [])

    for p in d.phrases:
        g = generalisation_locale(texte, lo, p)
        if g:
            d.generalisations.append(g)
    return d


def generalisation_locale(texte: str, lo: str, p: Passage) -> tuple[Passage, str] | None:
    """Premier quantificateur universel de la phrase qui généralise vraiment.

    Écartés : les fréquences (« chaque semaine ») et les quantificateurs chiffrés
    (« toutes les 12 classes » : un chiffre dans les caractères qui suivent).
    """
    fenetre = REGLES["universel_chiffre_fenetre"]
    for m in _UNIVERSEL.finditer(lo[p.debut:p.fin]):
        s, e = p.debut + m.start(), p.debut + m.end()
        if any(lo.startswith(f, s) for f in REGLES["frequences"]):
            continue
        if any(c in "0123456789" for c in lo[e:min(e + fenetre, p.fin)]):
            continue
        return passage(texte, s, e), texte[s:e]
    return None


# --------------------------------------------------------------------------- affirmations


def _est_affirmation(texte: str, lo: str, p: Passage) -> bool:
    if p.texte.endswith("?") or nombre_de_mots(p.texte) < 3:
        return False
    if _NOMBRE.search(p.texte):
        return True
    return any(occurrences(lo, v, p.debut, p.fin, prefixe=True) for v in REGLES["verbes_affirmation"])


def _source(texte: str, lo: str, zones: list[Passage]) -> IndiceLlm:
    for z in zones:
        occ = premiere(lo, REGLES["marqueurs_source"], z.debut, z.fin)
        if occ is None:
            continue
        a, f = occ
        c = clause(texte, a, f, z.fin)
        suite = texte[f:c.fin]
        c_lo = lo[c.debut:c.fin]
        nommee = (
            any(est_majuscule(ch) for ch in suite)
            or _ANNEE.search(c.texte) is not None
            or "http" in c_lo
            or "www." in c_lo
        )
        if nommee:
            return IndiceLlm(present=True, extrait=c.texte, explication=TEXTES["source_trouvee"].format(extrait=c.texte))
        return IndiceLlm(present=False, remarque=TEXTES["source_vague"].format(extrait=c.texte))
    return IndiceLlm()


def _methode(texte: str, lo: str, p: Passage) -> IndiceLlm:
    occ = premiere(lo, REGLES["marqueurs_methode"], p.debut, p.fin)
    if occ is None:
        return IndiceLlm()
    c = clause(texte, occ[0], occ[1], p.fin)
    return IndiceLlm(present=True, extrait=c.texte, explication=TEXTES["methode_trouvee"].format(extrait=c.texte))


def _portee(texte: str, lo: str, p: Passage) -> IndiceLlm:
    g = generalisation_locale(texte, lo, p)
    if g:
        # Si la règle du moteur la repère aussi, il l'explique lui-même : pas de doublon.
        if generalisation(p.texte):
            return IndiceLlm()
        return IndiceLlm(remarque=TEXTES["generalisation"].format(mot=g[1]))
    candidats: list[Passage] = []
    for m in _ANNEE.finditer(p.texte):
        candidats.append(passage(texte, p.debut + m.start(), p.debut + m.end()))
    for m in _NOMBRE.finditer(p.texte):
        brut = m.group()
        if brut[-1:] not in "0123456789" or _ANNEE.fullmatch(brut):
            continue
        k = p.debut + m.end()
        if k + 1 < p.fin and texte[k] in " \u00a0\u202f" and est_lettre(texte[k + 1]):
            j = k + 1
            while j < p.fin and (est_lettre(texte[j]) or texte[j] in "'’-"):
                j += 1
            candidats.append(passage(texte, p.debut + m.start(), j))
    for liste in (REGLES["mois"], REGLES["marqueurs_portee"]):
        for motif in liste:
            for a, f in occurrences(lo, motif, p.debut, p.fin):
                candidats.append(clause(texte, a, f, p.fin))
    if not candidats:
        return IndiceLlm()
    c = min(candidats, key=lambda x: x.debut)
    return IndiceLlm(present=True, extrait=c.texte, explication=TEXTES["portee_trouvee"].format(extrait=c.texte))


def analyser(texte: str) -> AnalyseLlm:
    """Produit, sans IA, une analyse au format de Groq : le reste du pipeline est inchangé."""
    lo = minuscules(texte)
    d = detecter(texte)
    affirmations: list[AffirmationLlm] = []
    for i, p in enumerate(d.phrases):
        if len(affirmations) >= REGLES["affirmations_max"]:
            break
        if not _est_affirmation(texte, lo, p):
            continue
        a, b = p.debut, p.fin
        while b > a and texte[b - 1] in TERMINAUX + ESPACES:
            b -= 1
        coeur = passage(texte, a, b)
        zones = [p] + ([d.phrases[i - 1]] if i > 0 else [])
        affirmations.append(AffirmationLlm(
            enonce=coeur.texte,
            extrait=coeur.texte,
            source=_source(texte, lo, zones),
            methode=_methode(texte, lo, p),
            portee=_portee(texte, lo, p),
        ))

    n = len(affirmations)
    s = "s" if n > 1 else ""
    formulations = (
        [FormulationLlm(extrait=p.texte, type="sensationnalisme", explication=TEXTES["ton_mot"]) for p in d.ton_mots]
        + [FormulationLlm(extrait=p.texte, type="sensationnalisme", explication=TEXTES["ton_ponctuation"]) for p in d.ton_ponctuation]
        + [FormulationLlm(extrait=p.texte, type="sensationnalisme", explication=TEXTES["pression_mot"]) for p in d.pression]
        + [FormulationLlm(extrait=p.texte, type="generalisation", explication=TEXTES["generalisation"].format(mot=mot))
           for p, mot in d.generalisations]
        + [FormulationLlm(extrait=p.texte, type="sensationnalisme", explication=TEXTES["ton_majuscules"]) for p in d.ton_majuscules]
    )
    a_verifier = [AVerifierLlm(element=TEXTES["a_verifier_element"], raison=TEXTES["a_verifier_raison"])] if n else []
    # AnalyseLlm filtre les entrées qui ne sont pas des dictionnaires (bruit des LLM) :
    # on lui passe donc la même forme que la réponse JSON de Groq.
    return AnalyseLlm.model_validate({
        "resume": TEXTES["resume_regles"].format(n=n, s=s),
        "affirmations": [a.model_dump() for a in affirmations],
        "formulations": [f.model_dump() for f in formulations],
        "a_verifier": [v.model_dump() for v in a_verifier],
    })

