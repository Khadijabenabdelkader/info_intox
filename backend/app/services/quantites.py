"""Valeurs chiffrées d'un texte, avec leur rôle, sans jamais deviner.

Un nombre n'est jamais pris pour une année parce qu'il a quatre chiffres : c'est son
contexte qui décide (« publiée en … » → année de publication ; « durant la saison de … »
→ période d'observation ; « vol. … » → volume ; « … % » → pourcentage). Un nombre sans
contexte reste un simple nombre.

Le même analyseur lit le texte soumis (français) et les sources (souvent en anglais) :
les marqueurs de contexte sont donc bilingues. Les DOI et les adresses web sont masqués
avant la lecture, pour que « 10.3390/fluids3040068 » ne produise aucun nombre.
"""

import re
import unicodedata
from dataclasses import dataclass

# Roles possibles d'une valeur.
ROLES_ANNEE = ("annee_publication", "periode", "annee")
ROLES_BIBLIO = ("annee_publication", "volume", "numero", "article")

# Parenthèses admises si elles sont équilibrées (10.1016/S0140-6736(20)31180-6) ; une parenthèse
# fermante seule termine le DOI (« (DOI : 10.3390/fluids3040068) »).
DOI = re.compile(r"\b10\.\d{4,9}/(?:[^\s\"'<>()\[\]{}«»]|\([^\s()]*\))+", re.IGNORECASE)
_URL = re.compile(r"https?://\S+|www\.\S+", re.IGNORECASE)

# Nombre écrit en chiffres (milliers séparés par une espace possible), avec décimale.
_NOMBRE = re.compile(r"(?<![\w.,/])(?<![^\W\d_]-)(\d{1,3}(?:[   ]\d{3}(?!\d))+|\d+)(?:[.,](\d+))?(?![\w/])")
# Nombres écrits en lettres, seulement devant un nom (« deux salles ») : « un » est trop ambigu.
MOTS_NOMBRES = {
    "deux": 2, "trois": 3, "quatre": 4, "cinq": 5, "six": 6, "sept": 7, "huit": 8, "neuf": 9, "dix": 10,
    "onze": 11, "douze": 12, "quinze": 15, "vingt": 20, "trente": 30, "quarante": 40, "cinquante": 50,
    "cent": 100, "mille": 1000,
    "two": 2, "three": 3, "four": 4, "five": 5, "seven": 7, "eight": 8, "nine": 9, "ten": 10,
    "twelve": 12, "fifteen": 15, "twenty": 20, "fifty": 50, "hundred": 100, "thousand": 1000,
}
_MOT_NOMBRE = re.compile(
    r"\b(" + "|".join(k for k in MOTS_NOMBRES if not k.endswith("_")) + r")\s+(?=[^\W\d_]{3,})", re.IGNORECASE
)

# Unités reconnues juste après le nombre → (unité normalisée, rôle).
_UNITES: list[tuple[str, str, str]] = [
    (r"%|pour\s?cents?|per\s?cent|percent", "%", "pourcentage"),
    (r"°\s?C|degrés?\s+Celsius|degrés?|degrees?\s+Celsius|degrees?", "°C", "temperature"),
    (r"kWh|MWh|GWh|Wh", "Wh", "quantite"),
    (r"km/h", "km/h", "quantite"),
    (r"m²|m2", "m²", "quantite"),
    (r"m³|m3", "m³", "quantite"),
    (r"km|cm|mm", "longueur", "quantite"),
    (r"kg|tonnes?|g", "masse", "quantite"),
    (r"€|euros?|\$|dollars?", "€", "quantite"),
    (r"ppm", "ppm", "quantite"),
    (r"ans?|années?|years?", "an", "duree"),
    (r"mois|months?", "mois", "duree"),
    (r"semaines?|weeks?", "semaine", "duree"),
    (r"jours?|days?", "jour", "duree"),
    (r"heures?|hours?|h", "h", "duree"),
    (r"minutes?|min", "min", "duree"),
    (r"secondes?|seconds?|s", "s", "duree"),
    (r"fois|times", "fois", "quantite"),
    (r"W|kW|MW", "W", "quantite"),
    (r"m", "longueur", "quantite"),
]
_UNITE = re.compile(
    r"\s?(" + "|".join(f"(?:{motif})" for motif, _, _ in _UNITES) + r")(?![^\W\d_])", re.IGNORECASE
)

_MOIS = (
    "janvier|fevrier|mars|avril|mai|juin|juillet|aout|septembre|octobre|novembre|decembre|"
    "january|february|march|april|may|june|july|august|september|october|november|december"
)
# Contexte immédiatement avant le nombre (texte normalisé, sans accents, minuscules).
_AVANT_PUBLICATION = re.compile(
    r"(publie|publiee|publies|publiees|parue?s?|paru|publication|published|appeared)\b[^.;]{0,30}$"
)
_AVANT_ANNEE = re.compile(
    rf"(\ben|\bde|\bdu|\bdurant|\bpendant|\bdepuis|\bentre|\bet|\bjusqu'?en|\bdes|\bin|\bof|\bduring|\bsince"
    rf"|\bbetween|\band|\buntil|\bsaison|\bseason|\bannee|\byear|\bete|\bsummer|\bhiver|\bwinter|\b(?:{_MOIS})"
    rf"|\b\d{{1,2}}\s+(?:{_MOIS})|\(|,)\s*$"
)
_PERIODE = re.compile(
    r"saison|season|durant|pendant|during|depuis|since|entre|between|mesur|measur|suivi|monitor|releve|observ"
    r"|collect|campagne|campaign|carried out|recorded|enregistr|ete\b|summer|hiver|winter|printemps|spring|automne"
)
_AVANT_VOLUME = re.compile(r"(\bvol\.?|\bvolume|\btome)\s*$")
_AVANT_NUMERO = re.compile(r"(\bn°|\bno\.?|\bnumero|\bissue|\bfascicule)\s*$")
_AVANT_ARTICLE = re.compile(r"(\barticle|\bart\.|\barticle n°|\barticle numero|\bpage|\bp\.)\s*$")
_APPROX = re.compile(
    r"(environ|pres de|presque|quasiment|autour de|a peu pres|approximativement|about|around|approximately|nearly|almost"
    r"|~|≈|plus de|au moins|more than|at least|over|moins de|jusqu'?a|au plus|less than|up to)\s*$"
)
# Fin de phrase, sauf après une abréviation bibliographique (« vol. 3 », « n°. 4 », « p. 68 »).
_COUPURE = re.compile(r"(?<!\bvol)(?<!\bno)(?<!\bart)(?<!\bp)(?<!\bdr)(?<!\bal)[.;!?]\s")


def normaliser(s: str) -> str:
    """Minuscules sans accents ; même longueur que l'original (une lettre → une lettre)."""
    return "".join(
        (unicodedata.normalize("NFKD", c).encode("ascii", "ignore").decode() or c)[:1] for c in s
    ).lower()


@dataclass(frozen=True)
class Valeur:
    """Une valeur chiffrée relevée dans un texte, à sa position exacte."""

    brut: str  # tel qu'écrit : « 25 % », « 300 », « deux »
    nombre: float
    unite: str | None
    role: str  # annee_publication, periode, annee, volume, numero, article, pourcentage, temperature, duree, quantite, nombre
    approx: str | None  # « environ », « plus de »… tel qu'écrit, sinon None
    debut: int
    fin: int
    objet: str | None = None  # le nom compté (« salles »), pour une quantité
    # « 21,720 » : 21,72 en français, 21 720 en anglais. Les deux lectures sont gardées.
    autre: float | None = None

    @property
    def est_annee(self) -> bool:
        return self.role in ROLES_ANNEE

    def affichage(self) -> str:
        return f"{self.approx} {self.brut}" if self.approx else self.brut


_TIRETS = str.maketrans({c: "-" for c in "‐‑‒–—―"})


def masquer(texte: str) -> str:
    """Remplace DOI et adresses web par des espaces (positions conservées) ; tous les tirets
    deviennent « - » (« Covid‑19 » avec un tiret insécable n'est pas le nombre 19)."""
    sortie = texte.translate(_TIRETS)
    for motif in (DOI, _URL):
        sortie = motif.sub(lambda m: " " * len(m.group()), sortie)
    return sortie


def _phrase_avant(norm: str, i: int, n: int = 70) -> str:
    """Le texte normalisé juste avant la position i, sans franchir la phrase précédente."""
    fenetre = norm[max(0, i - n): i]
    coupures = list(_COUPURE.finditer(fenetre))
    return fenetre[coupures[-1].end():] if coupures else fenetre


def _role(norm: str, debut: int, fin: int, entier: bool, nombre: float, unite_role: str | None) -> str:
    avant = _phrase_avant(norm, debut)
    if unite_role:
        return unite_role
    if _AVANT_VOLUME.search(avant):
        return "volume"
    if _AVANT_NUMERO.search(avant):
        return "numero"
    if _AVANT_ARTICLE.search(avant):
        return "article"
    if entier and _AVANT_PUBLICATION.search(avant) and _AVANT_ANNEE.search(avant):
        # « publiée en 300 » : année de publication par le contexte, même si elle est improbable.
        return "annee_publication"
    if entier and 1000 <= nombre <= 2100 and _AVANT_ANNEE.search(avant):
        return "periode" if _PERIODE.search(avant) else "annee"
    return "nombre"


def _nombre(entier: str, decimale: str | None) -> float:
    return float(re.sub(r"[\s  ]", "", entier) + (f".{decimale}" if decimale else ""))


def valeurs(texte: str) -> list[Valeur]:
    """Toutes les valeurs chiffrées du texte, dans l'ordre, avec leur rôle."""
    propre = masquer(texte)
    norm = normaliser(propre)
    res: list[Valeur] = []
    for m in _NOMBRE.finditer(propre):
        entier, decimale = m.group(1), m.group(2)
        nombre = _nombre(entier, decimale)
        debut, fin = m.start(), m.end()
        # Signe : « −70 °C », « -3 % » (mais pas « 2017-2018 » ni « Covid-19 »).
        if debut and propre[debut - 1] in "-−" and (debut < 2 or not propre[debut - 2].isalnum()):
            debut, nombre = debut - 1, -nombre
        unite = unite_role = None
        u = _UNITE.match(propre, fin)
        if u and u.group(1):
            brut_unite = u.group(1)
            for motif, nom, role in _UNITES:
                if re.fullmatch(motif, brut_unite, re.IGNORECASE):
                    unite, unite_role = nom, role
                    break
            # « 2017 » suivi d'un mot comme « ans » reste une durée ; une unité d'une lettre
            # (h, s, m, g, W) n'est retenue que collée ou suivie d'une espace simple.
            fin = u.end()
        role = _role(norm, debut, fin, decimale is None, nombre, unite_role)
        if role in ("annee_publication", "periode", "annee", "volume", "numero", "article"):
            fin = m.end()  # une année ou un volume n'a pas d'unité
            unite = None
        objet = None
        if role == "nombre":
            suite = re.match(r"\s+([^\W\d_]{3,})", propre[fin:])
            if suite and re.fullmatch(_MOIS, normaliser(suite.group(1))) and nombre <= 31:
                role = "date"  # « 23 septembre » : un jour du mois, pas une quantité
            elif suite:
                role, objet = "quantite", suite.group(1).lower()
        avant = _phrase_avant(norm, debut, 30)
        a = _APPROX.search(avant)
        approx = None
        if a:
            depart = debut - len(avant) + a.start(1)
            approx = texte[depart: depart + len(a.group(1))]
        autre = None
        if decimale is not None and len(decimale) == 3 and propre[m.start(2) - 1] == "," and len(entier) <= 3:
            autre = float(entier + decimale)
        res.append(Valeur(
            brut=texte[debut:fin].strip(), nombre=nombre, unite=unite, role=role, approx=approx,
            debut=debut, fin=fin, objet=objet, autre=autre,
        ))
    for m in _MOT_NOMBRE.finditer(propre):
        mot = m.group(1)
        suite = re.match(r"\s+([^\W\d_]{3,})", propre[m.end(1):])
        res.append(Valeur(
            brut=texte[m.start(1): m.end(1)], nombre=float(MOTS_NOMBRES[mot.lower()]), unite=None, role="quantite",
            approx=None, debut=m.start(1), fin=m.end(1), objet=suite.group(1).lower() if suite else None,
        ))
    return sorted(res, key=lambda v: v.debut)


def dans(vals: list[Valeur], debut: int, fin: int) -> list[Valeur]:
    return [v for v in vals if debut <= v.debut and v.fin <= fin]


def egales(a: Valeur, b: Valeur) -> bool:
    """Même grandeur : même unité et même valeur (tolérance de 10 % si l'une est approximative)."""
    if (a.unite or None) != (b.unite or None):
        return False
    for x in {a.nombre, a.autre} - {None}:
        for y in {b.nombre, b.autre} - {None}:
            if a.approx or b.approx:
                if abs(x - y) <= 0.1 * max(abs(x), abs(y), 1e-9):
                    return True
            elif x == y:
                return True
    return False


def nombres_de(texte: str) -> set[float]:
    """Les nombres d'un texte (chiffres et lettres), pour contrôler une reformulation."""
    return {x for v in valeurs(texte) for x in (v.nombre, v.autre) if x is not None}
