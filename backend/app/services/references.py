"""Références bibliographiques citées dans un texte : DOI → métadonnées officielles Crossref.

Un DOI est un identifiant précis : il désigne un seul article. Le serveur le résout auprès
de l'API officielle Crossref (https://api.crossref.org/works/{doi}), le registre où les
éditeurs déposent titre, auteurs, revue, volume, numéro, pages, dates de publication,
éditeur, URL de l'article, licence, résumé (parfois) et avis de correction ou de rétractation.
Seul le DOI est transmis ; aucune donnée du visiteur.

Quatre issues, jamais confondues :
- « resolue »     : métadonnées obtenues (Crossref, ou à défaut la fiche du musée qui cite ce DOI) ;
- « introuvable »  : le DOI n'existe pas (ni Crossref ni le registre central doi.org ne le connaissent) ;
- « invalide »     : ce qui est présenté comme un DOI n'en a pas la forme (10.xxxx/…) ;
- « inaccessible » : le registre n'a pas répondu (réseau, délai, limitation de requêtes) : la
  référence n'est pas vérifiable, ce qui ne dit rien de sa fausseté.

Un champ absent de la notice n'est jamais tenu pour faux : il est simplement « non précisé ».
Le contenu scientifique des articles (résumé, texte intégral) est lu par contenus.py.

Réseau (moteur 4) : chaque requête est retentée un nombre limité de fois (RESEAU_REESSAIS) en cas
d'erreur de connexion, de réponse 429 ou 5xx, avec une attente courte et croissante (le délai
« Retry-After » annoncé est respecté s'il est court). Une panne n'est jamais gardée en cache :
ni la notice « inaccessible », ni la notice de secours reprise du catalogue du musée pendant la
panne. Dès que Crossref répond à nouveau, la notice officielle remplace la notice de secours.
"""

import html
import logging
import re
import ssl
import time
from dataclasses import dataclass, field
from urllib.parse import quote, unquote

import httpx
import truststore
from pymongo.errors import PyMongoError

from app.config import Settings, settings
from app.schemas.analysis import ContenuConsulte, MiseAJour, Passage, ReferenceBiblio
from app.services import collection
from app.services.quantites import DOI

log = logging.getLogger(__name__)

AGENT = "VeriFutur2046/3.0 (verification bibliographique; +https://www.crossref.org/documentation/retrieve-metadata/rest-api/)"
_CACHE: dict[str, tuple[float, "Metadonnees"]] = {}
_CACHE_MAX = 256
# Types d'avis Crossref qui retirent à un article sa valeur de preuve.
RETRAIT = {"retraction", "withdrawal", "removal", "partial_retraction"}


class Inaccessible(Exception):
    """Le registre n'a pas pu être consulté (réseau, délai, limitation, erreur serveur)."""


# Attente entre deux tentatives (secondes) ; remplaçable dans les tests.
attendre = time.sleep


def avec_reessais(requete, config: Settings, timeout: float | None = None) -> httpx.Response:
    """Exécute `requete()` (qui renvoie une réponse httpx) avec un nombre limité de nouvelles tentatives.

    Retenté : erreur de connexion, réponse 429 ou 5xx, et délai dépassé si le délai de la requête
    est court (≤ 15 s : un délai long n'est pas doublé). Rien n'est retenté pour 4xx (hors 429) :
    la réponse est définitive. Lève Inaccessible quand toutes les tentatives ont échoué."""
    essais = 1 + max(0, config.reseau_reessais)
    derniere: Exception | None = None
    for i in range(essais):
        if i:
            attendre(min(4.0, 0.5 * 3 ** (i - 1)))
        try:
            r = requete()
        except httpx.TimeoutException as e:
            derniere = e
            if (timeout or config.doi_timeout) > 15:
                break
            continue
        except httpx.HTTPError as e:
            derniere = e
            continue
        if r.status_code == 429 or r.status_code >= 500:
            derniere = None
            if i + 1 < essais:
                annonce = r.headers.get("retry-after", "")
                if annonce.isdigit() and int(annonce) <= 5:
                    attendre(float(annonce))
                continue
        return r
    if derniere is None:
        return r  # 429 / 5xx persistant : l'appelant le traduit en message précis
    raise Inaccessible(raison_reseau(derniere)) from derniere


@dataclass
class Metadonnees:
    statut: str  # resolue | introuvable | inaccessible | invalide
    origine: str | None = None  # crossref | catalogue
    transitoire: bool = False  # le registre n'a pas répondu (panne passagère) : jamais mis en cache
    message: str = ""
    titre: str | None = None
    revue: str | None = None
    volume: str | None = None
    numero: str | None = None
    article: str | None = None
    date_publication: str | None = None
    annee_publication: int | None = None
    annees_publication: list[int] = field(default_factory=list)  # en ligne, papier : toutes valables
    auteurs: list[str] = field(default_factory=list)
    resume: str | None = None
    url: str | None = None
    extraits: list[str] = field(default_factory=list)  # citations exactes de l'article, relevées par le musée
    editeur: str | None = None
    date_en_ligne: str | None = None
    date_papier: str | None = None
    url_article: str | None = None
    type_document: str | None = None
    licence: str | None = None
    mises_a_jour: list[MiseAJour] = field(default_factory=list)

    @property
    def retractee(self) -> bool:
        return any(m.type in RETRAIT for m in self.mises_a_jour)


# --------------------------------------------------------------------------- DOI dans le texte

_PREFIXE = re.compile(r"^\s*(?:https?://(?:dx\.)?doi\.org/|doi\s*[:：]\s*)", re.IGNORECASE)
# « DOI : <valeur> » : une étiquette DOI suivie de quelque chose qui n'a pas la forme d'un DOI.
_ETIQUETTE = re.compile(r"\bDOI\b\s*[:：]?\s*(?P<val>[^\s,;()«»\"]*\d[^\s,;()«»\"]*)", re.IGNORECASE)


def normaliser_doi(brut: str) -> str:
    """Forme canonique pour comparer : sans préfixe https://doi.org/, dx.doi.org/ ou doi:,
    décodée (%2F → /), sans ponctuation finale, en minuscules (un DOI ignore la casse)."""
    return _PREFIXE.sub("", unquote(brut.strip())).rstrip(".,;:").lower()


def nettoyer_doi(brut: str) -> str:  # nom historique
    return normaliser_doi(brut)


def dois(texte: str) -> list[tuple[str, Passage]]:
    """Les DOI du texte, normalisés, à leur position exacte (sans la ponctuation finale).
    Un DOI écrit comme une adresse (https://doi.org/10.…) est reconnu de la même façon."""
    res = []
    for m in DOI.finditer(texte):
        doi = m.group().rstrip(".,;:")
        res.append((normaliser_doi(doi), Passage(texte=doi, debut=m.start(), fin=m.start() + len(doi))))
    return res


def dois_invalides(texte: str) -> list[tuple[str, Passage]]:
    """Valeurs présentées comme un DOI (« DOI : 10.33/abc », « doi 12345 ») sans en avoir la forme."""
    valides = [(m.start(), m.end()) for m in DOI.finditer(texte)]
    res = []
    for m in _ETIQUETTE.finditer(texte):
        val = m.group("val").rstrip(".,;:")
        debut = m.start("val")
        fin = debut + len(val)
        if not val or any(debut < f and d < fin for d, f in valides) or val.lower().startswith(("org/", ".org", "//")):
            continue
        res.append((val, Passage(texte=val, debut=debut, fin=fin)))
    return res


# --------------------------------------------------------------------------- accès réseau


def client_http(config: Settings, timeout: float | None = None) -> httpx.Client:
    # Même politique de certificats que le client Groq (magasin du système).
    return httpx.Client(
        verify=truststore.SSLContext(ssl.PROTOCOL_TLS_CLIENT), timeout=timeout or config.doi_timeout,
        headers={"User-Agent": AGENT}, follow_redirects=True,
    )


def raison_reseau(e: Exception) -> str:
    if isinstance(e, httpx.TimeoutException):
        return "délai de réponse dépassé"
    if isinstance(e, httpx.ConnectError):
        return "serveur injoignable (réseau)"
    return type(e).__name__


def telecharger_crossref(doi: str, config: Settings = settings) -> dict | None:
    """Notice Crossref du DOI, None si Crossref ne la connaît pas. Lève Inaccessible."""
    params = {"mailto": config.crossref_mailto} if config.crossref_mailto else None
    with client_http(config) as c:
        r = avec_reessais(lambda: c.get(f"https://api.crossref.org/works/{quote(doi, safe='/()')}", params=params), config)
    if r.status_code == 404:
        return None
    if r.status_code == 429:
        attente = r.headers.get("retry-after")
        raise Inaccessible("limitation du nombre de requêtes (HTTP 429" + (f", réessayer dans {attente} s" if attente else "") + ")")
    if r.status_code != 200:
        raise Inaccessible(f"erreur du registre (HTTP {r.status_code})")
    try:
        return r.json().get("message") or None
    except ValueError as e:
        raise Inaccessible("réponse illisible du registre") from e


def doi_existe(doi: str, config: Settings = settings) -> bool:
    """Le registre central doi.org connaît-il ce DOI ? Lève Inaccessible."""
    with client_http(config) as c:
        r = avec_reessais(lambda: c.get(f"https://doi.org/api/handles/{quote(doi, safe='/()')}"), config)
    if r.status_code == 404:
        return False
    if r.status_code != 200:
        raise Inaccessible(f"erreur du registre doi.org (HTTP {r.status_code})")
    return r.json().get("responseCode") == 1


# --------------------------------------------------------------------------- lecture des notices


def texte_de_balises(jats: str | None) -> str | None:
    if not jats:
        return None
    texte = html.unescape(re.sub(r"<[^>]+>", " ", jats))
    texte = re.sub(r"\s+", " ", texte).strip()
    return re.sub(r"^(Abstract|Résumé)\s*[:.]?\s*", "", texte) or None


def _date(champ: dict | None) -> tuple[int | None, str | None]:
    parties = (champ or {}).get("date-parts") or [[]]
    p = parties[0] if parties else []
    if not p or p[0] is None:
        return None, None
    return int(p[0]), "-".join(f"{x:02d}" if i else str(x) for i, x in enumerate(p))


def depuis_crossref(m: dict) -> Metadonnees:
    annees: list[int] = []
    date = None
    for cle in ("published-online", "published-print", "published", "issued"):
        a, d = _date(m.get(cle))
        if a and a not in annees:
            annees.append(a)
        date = date or d
    premier = lambda cle: (m.get(cle) or [None])[0]  # noqa: E731
    auteurs = [
        " ".join(x for x in (a.get("given"), a.get("family")) if x).strip() or a.get("name", "")
        for a in m.get("author") or []
    ]
    mises = []
    for cle in ("updated-by", "update-to"):
        for u in m.get(cle) or []:
            if not isinstance(u, dict):
                continue
            mises.append(MiseAJour(
                type=str(u.get("type") or "mise_a_jour"), libelle=str(u.get("label") or u.get("type") or "Mise à jour"),
                doi=(u.get("DOI") or None), date=_date(u.get("updated"))[1], source=u.get("source"),
            ))
    licence = next((x.get("URL") for x in m.get("license") or [] if x.get("URL")), None)
    return Metadonnees(
        statut="resolue", origine="crossref",
        message="Métadonnées officielles déposées par l’éditeur dans le registre Crossref.",
        titre=premier("title"), revue=premier("container-title"),
        volume=m.get("volume"), numero=m.get("issue"), article=m.get("article-number") or m.get("page"),
        date_publication=date, annee_publication=annees[0] if annees else None, annees_publication=annees,
        auteurs=[a for a in auteurs if a], resume=texte_de_balises(m.get("abstract")),
        url=m.get("URL") or f"https://doi.org/{m.get('DOI', '')}",
        editeur=m.get("publisher"), date_en_ligne=_date(m.get("published-online"))[1],
        date_papier=_date(m.get("published-print"))[1],
        url_article=((m.get("resource") or {}).get("primary") or {}).get("URL"),
        type_document=m.get("type"), licence=licence, mises_a_jour=mises,
    )


_EDITEUR = re.compile(r"^(?P<auteurs>.+?)\s+[—–-]\s+(?P<revue>[^\d(]+?)\s+(?P<volume>\d+)\((?P<numero>\d+)\),\s*(?P<article>\d+)")


def depuis_catalogue(doi: str) -> Metadonnees | None:
    """Une source du musée qui cite ce DOI (titre, date, extraits recopiés de l'article)."""
    try:
        fiches = collection.toutes()
    except PyMongoError as e:  # catalogue injoignable : pas de repli, sans faire échouer l'analyse
        log.warning("Catalogue injoignable pour le DOI (%s).", type(e).__name__)
        return None
    for fiche in fiches:
        for s in fiche.sources:
            if doi in f"{s.url} {s.editeur}".lower():
                m = _EDITEUR.match(s.editeur or "")
                annee = int(s.date_publication[:4]) if s.date_publication and s.date_publication[:4].isdigit() else None
                return Metadonnees(
                    statut="resolue", origine="catalogue",
                    message="Registre Crossref injoignable : notice reprise de la source documentée par le musée.",
                    titre=s.titre, revue=m.group("revue").strip() if m else None,
                    volume=m.group("volume") if m else None, numero=m.group("numero") if m else None,
                    article=m.group("article") if m else None,
                    date_publication=s.date_publication, annee_publication=annee, annees_publication=[annee] if annee else [],
                    auteurs=[a.strip() for a in m.group("auteurs").split(",")] if m else [],
                    resume=None, extraits=extraits_du_catalogue(doi), url=str(s.url),
                )
    return None


def extraits_du_catalogue(doi: str) -> list[str]:
    """Citations exactes du même article (même DOI) relevées par l'équipe du musée."""
    try:
        fiches = collection.toutes()
    except PyMongoError:
        return []
    vus: dict[str, None] = {}
    for fiche in fiches:
        for s in fiche.sources:
            if doi in f"{s.url} {s.editeur}".lower():
                for x in s.extraits:
                    vus.setdefault(x.strip(), None)
    return list(vus)


def _en_cache(doi: str, config: Settings) -> "Metadonnees | None":
    entree = _CACHE.get(doi)
    if entree and time.monotonic() - entree[0] < config.cache_references_ttl:
        return entree[1]
    return None


def metadonnees(doi: str, config: Settings = settings) -> Metadonnees:
    doi = normaliser_doi(doi)
    deja = _en_cache(doi, config)
    if deja is not None:
        return deja
    meta: Metadonnees | None = None
    if config.verification_doi:
        try:
            notice = telecharger_crossref(doi, config)
            if notice is not None:
                meta = depuis_crossref(notice)
            elif not doi_existe(doi, config):
                meta = Metadonnees(statut="introuvable", message="Ce DOI n’existe pas : ni Crossref ni le registre central doi.org ne le connaissent.")
            else:
                meta = depuis_catalogue(doi) or Metadonnees(
                    statut="inaccessible",
                    message="Ce DOI existe, mais son éditeur n’a pas déposé de métadonnées chez Crossref.",
                )
        except Inaccessible as e:
            log.warning("Registre DOI injoignable (%s).", e)
            meta = depuis_catalogue(doi)
            if meta is None:
                return Metadonnees(statut="inaccessible", transitoire=True,
                                   message=f"Le registre Crossref n’a pas pu être consulté ({e}) : la référence n’est pas vérifiée. "
                                           "Ce n’est pas une erreur du texte ; l’analyse sera refaite quand le registre répondra.")
            meta.message = f"Registre Crossref injoignable ({e}) : notice reprise de la source documentée par le musée."
            meta.transitoire = True
            return meta  # notice de secours : jamais gardée en cache, Crossref sera de nouveau interrogé
    else:
        meta = depuis_catalogue(doi) or Metadonnees(
            statut="inaccessible", message="La consultation des registres DOI est désactivée sur ce serveur.",
        )
    if meta.statut == "resolue" and meta.origine == "crossref":
        meta.extraits = extraits_du_catalogue(doi)
    if len(_CACHE) >= _CACHE_MAX:
        _CACHE.pop(next(iter(_CACHE)))
    _CACHE[doi] = (time.monotonic(), meta)  # seules les réponses du registre (positives ou définitives) sont gardées
    return meta


def reference(doi: str, passage: Passage, m: Metadonnees, contenus: list[ContenuConsulte] | None = None) -> ReferenceBiblio:
    return ReferenceBiblio(
        doi=doi, passage=passage, statut=m.statut, origine=m.origine, message=m.message,  # type: ignore[arg-type]
        titre=m.titre, revue=m.revue, volume=m.volume, numero=m.numero, article=m.article,
        date_publication=m.date_publication, annee_publication=m.annee_publication, annees_publication=m.annees_publication,
        auteurs=m.auteurs, resume=m.resume, extraits=m.extraits, url=m.url or f"https://doi.org/{doi}",
        editeur=m.editeur, date_en_ligne=m.date_en_ligne, date_papier=m.date_papier, url_article=m.url_article,
        type_document=m.type_document, licence=m.licence, mises_a_jour=m.mises_a_jour, retractee=m.retractee,
        contenus=contenus or [], transitoire=m.transitoire,
    )


def resoudre(texte: str, config: Settings = settings) -> list[tuple[ReferenceBiblio, Metadonnees]]:
    """Chaque DOI du texte (une seule fois, après normalisation), avec ce que le registre en dit,
    puis chaque valeur présentée comme un DOI sans en avoir la forme."""
    res = []
    vus: set[str] = set()
    for doi, passage in dois(texte):
        if doi in vus:
            continue
        vus.add(doi)
        m = metadonnees(doi, config)
        res.append((reference(doi, passage, m), m))
    for brut, passage in dois_invalides(texte):
        m = Metadonnees(statut="invalide", message=f"« {brut} » n’a pas la forme d’un DOI (10.<préfixe>/<suffixe>) : "
                                                     "aucune publication ne peut être retrouvée avec cet identifiant.")
        res.append((reference(brut, passage, m), m))
    return res


def vider_cache() -> None:
    _CACHE.clear()
