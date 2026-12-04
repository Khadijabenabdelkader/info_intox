"""Contenu scientifique des articles cités : là où se vérifient les résultats.

Crossref décrit une publication (titre, auteurs, revue, dates) ; il ne dit presque rien de
ses résultats. Pour vérifier ce qu'un texte attribue à une étude, le serveur lit l'article
lui-même, uniquement là où il est librement accessible, dans cet ordre :

1. le résumé déposé chez Crossref par l'éditeur (s'il existe) ;
2. la page officielle de l'article chez l'éditeur (URL donnée par Crossref), si son robots.txt
   l'autorise et si l'éditeur répond : on y lit le résumé balisé (citation_abstract…) et, pour
   un article sous licence libre (Creative Commons), le texte de la page ;
3. Europe PMC (dépôt public de l'EMBL-EBI), recherché par DOI : résumé, et texte intégral XML
   quand l'article y est en accès libre.

Jamais de contournement : un refus (HTTP 401/402/403/451), un robots.txt qui interdit, un
paywall ou un délai dépassé sont rapportés tels quels, et l'article n'est alors PAS déclaré
vérifié. Aucun passage n'est reformulé : les phrases restent celles de la source.
"""

import logging
import re
import time
import urllib.robotparser
import xml.etree.ElementTree as ET
from dataclasses import dataclass, field
from html.parser import HTMLParser
from urllib.parse import urlsplit

import httpx

from app.config import Settings, settings
from app.services.references import AGENT, Inaccessible, Metadonnees, avec_reessais, client_http, texte_de_balises

log = logging.getLogger(__name__)

EUROPEPMC = "https://www.ebi.ac.uk/europepmc/webservices/rest"
TAILLE_MAX = 400_000  # caractères lus au plus par source
_CACHE: dict[str, tuple[float, list["SourceContenu"]]] = {}
_ROBOTS: dict[str, urllib.robotparser.RobotFileParser | None] = {}
NOMS = {"crossref": "Crossref", "editeur": "page de l’éditeur", "europepmc": "Europe PMC"}


@dataclass
class SourceContenu:
    origine: str  # crossref | editeur | europepmc
    nature: str  # resume | texte_integral
    statut: str  # consulte | absent | inaccessible
    libelle: str
    url: str | None
    message: str
    sections: list[tuple[str, str]] = field(default_factory=list)  # (intitulé de section, texte)
    transitoire: bool = False  # échec réseau : à retenter plus tard (jamais gardé en cache)

    @property
    def caracteres(self) -> int:
        return sum(len(t) for _, t in self.sections)

    def champ(self, section: str | None) -> str:
        """Nom du champ d'un passage, qui dit d'où il vient (affiché avec chaque preuve)."""
        if self.nature == "resume":
            return f"Résumé de l’article ({NOMS[self.origine]})"
        return f"Texte intégral — {section or 'corps'} ({NOMS[self.origine]})"


def _propre(t: str) -> str:
    return re.sub(r"\s+", " ", t).strip()


# --------------------------------------------------------------------------- réseau


def _get(url: str, config: Settings, **kw) -> httpx.Response:
    """GET avec un nombre limité de nouvelles tentatives (connexion, 429, 5xx). Lève Inaccessible."""
    with client_http(config, config.contenu_timeout) as c:
        return avec_reessais(lambda: c.get(url, **kw), config, config.contenu_timeout)


def robots_autorise(url: str, config: Settings = settings) -> bool:
    """Le robots.txt du site autorise-t-il notre agent à lire cette page ? (absent = autorisé)"""
    hote = urlsplit(url)
    cle = f"{hote.scheme}://{hote.netloc}"
    if cle not in _ROBOTS:
        try:
            r = _get(cle + "/robots.txt", config)
            if r.status_code == 200:
                rp = urllib.robotparser.RobotFileParser()
                rp.parse(r.text.splitlines())
                _ROBOTS[cle] = rp
            else:
                _ROBOTS[cle] = None
        except Inaccessible:
            _ROBOTS[cle] = None
    rp = _ROBOTS[cle]
    return True if rp is None else rp.can_fetch(AGENT.split("/")[0], url)


def telecharger_page(url: str, config: Settings = settings) -> tuple[int, str, str]:
    """(statut HTTP, type de contenu, texte) de la page de l'éditeur. Lève Inaccessible."""
    r = _get(url, config, headers={"Accept": "text/html,application/xhtml+xml"})
    return r.status_code, r.headers.get("content-type", ""), r.text[:2_000_000]


def chercher_europepmc(doi: str, config: Settings = settings) -> dict | None:
    """Notice Europe PMC de l'article (par DOI), None s'il n'y est pas. Lève Inaccessible."""
    r = _get(f"{EUROPEPMC}/search", config, params={"query": f'DOI:"{doi}"', "resultType": "core", "format": "json"})
    if r.status_code != 200:
        raise Inaccessible(f"HTTP {r.status_code}")
    for x in (r.json().get("resultList") or {}).get("result") or []:
        if (x.get("doi") or "").lower() == doi.lower():
            return x
    return None


def texte_integral_europepmc(pmcid: str, config: Settings = settings) -> str | None:
    """Texte intégral JATS (XML) d'un article en accès libre sur Europe PMC. Lève Inaccessible."""
    r = _get(f"{EUROPEPMC}/{pmcid}/fullTextXML", config)
    if r.status_code == 404:
        return None
    if r.status_code != 200:
        raise Inaccessible(f"HTTP {r.status_code}")
    return r.text


# --------------------------------------------------------------------------- lecture des formats


_IGNORES_XML = {"xref", "table-wrap", "fig", "disp-formula", "inline-formula", "supplementary-material", "ref-list"}


def _texte_xml(el: ET.Element) -> str:
    """Texte d'un élément JATS sans les appels de note ni les tableaux (« Covid-19¹ » ≠ « Covid-191 »)."""
    morceaux = [el.text or ""]
    for enfant in el:
        if enfant.tag not in _IGNORES_XML:
            morceaux.append(_texte_xml(enfant))
        morceaux.append(enfant.tail or "")
    return "".join(morceaux)


def sections_jats(xml: str) -> tuple[list[tuple[str, str]], list[tuple[str, str]]]:
    """(résumé, corps) d'un article JATS : listes de (intitulé de section, paragraphe)."""
    racine = ET.fromstring(xml)
    resume = [("Abstract", _propre(_texte_xml(p))) for a in racine.iter("abstract") for p in a.iter("p")]
    corps: list[tuple[str, str]] = []

    def parcourir(sec: ET.Element, chemin: str) -> None:
        titre = sec.find("title")
        nom = _propre(_texte_xml(titre)) if titre is not None else ""
        chemin = f"{chemin} › {nom}" if chemin and nom else (nom or chemin)
        for enfant in sec:
            if enfant.tag == "p":
                t = _propre(_texte_xml(enfant))
                if t:
                    corps.append((chemin or "Corps", t))
            elif enfant.tag == "sec":
                parcourir(enfant, chemin)

    for body in racine.iter("body"):
        parcourir(body, "")
    return [x for x in resume if x[1]], corps


class _Page(HTMLParser):
    """Méta-données (citation_abstract, DC.description…) et paragraphes d'une page d'article."""

    IGNORES = {"script", "style", "nav", "header", "footer", "aside", "form", "noscript"}

    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.metas: dict[str, str] = {}
        self.paragraphes: list[str] = []
        self._ignore = 0
        self._p: list[str] | None = None

    def handle_starttag(self, tag, attrs):
        a = {k.lower(): (v or "") for k, v in attrs}
        if tag == "meta":
            nom = (a.get("name") or a.get("property") or "").lower()
            if nom and a.get("content"):
                self.metas.setdefault(nom, a["content"])
        elif tag in self.IGNORES:
            self._ignore += 1
        elif tag == "p" and not self._ignore:
            self._p = []

    def handle_endtag(self, tag):
        if tag in self.IGNORES and self._ignore:
            self._ignore -= 1
        elif tag == "p" and self._p is not None:
            t = _propre("".join(self._p))
            if len(t) >= 80:
                self.paragraphes.append(t)
            self._p = None

    def handle_data(self, data):
        if self._p is not None and not self._ignore:
            self._p.append(data)


def _licence_libre(meta: Metadonnees) -> bool:
    return bool(meta.licence and "creativecommons.org" in meta.licence)


# --------------------------------------------------------------------------- les trois sources


def resume_crossref(meta: Metadonnees) -> SourceContenu:
    if meta.resume:
        return SourceContenu("crossref", "resume", "consulte", "Résumé officiel déposé chez Crossref", meta.url,
                             "Résumé de l’article tel que l’éditeur l’a déposé dans le registre Crossref.",
                             [("Abstract", meta.resume)])
    return SourceContenu("crossref", "resume", "absent", "Résumé officiel déposé chez Crossref", meta.url,
                         "L’éditeur n’a pas déposé de résumé chez Crossref : les métadonnées ne disent rien des résultats.")


def page_editeur(meta: Metadonnees, config: Settings = settings) -> SourceContenu:
    url = meta.url_article
    libelle = f"Page officielle de l’article{f' ({meta.editeur})' if meta.editeur else ''}"
    if not url:
        return SourceContenu("editeur", "resume", "absent", libelle, None, "Crossref ne donne pas l’adresse de la page de l’article.")
    try:
        if not robots_autorise(url, config):
            return SourceContenu("editeur", "resume", "inaccessible", libelle, url,
                                 "Le robots.txt de l’éditeur interdit la lecture automatique de cette page : elle n’a pas été consultée.")
        statut, type_contenu, page = telecharger_page(url, config)
    except Inaccessible as e:
        return SourceContenu("editeur", "resume", "inaccessible", libelle, url, f"Page de l’éditeur injoignable ({e}).", transitoire=True)
    if statut in (401, 402, 403, 451):
        return SourceContenu("editeur", "resume", "inaccessible", libelle, url,
                             f"L’éditeur refuse l’accès automatisé à cette page (HTTP {statut}). Elle n’a pas été lue : "
                             "aucun contournement n’est tenté.")
    if statut != 200 or "html" not in type_contenu.lower():
        return SourceContenu("editeur", "resume", "inaccessible", libelle, url, f"Page de l’éditeur non exploitable (HTTP {statut}, {type_contenu or 'type inconnu'}).")
    lecteur = _Page()
    try:
        lecteur.feed(page)
    except Exception:  # noqa: BLE001 — une page mal formée n'est qu'une source non lue
        return SourceContenu("editeur", "resume", "inaccessible", libelle, url, "Page de l’éditeur illisible.")
    resume = next((texte_de_balises(lecteur.metas[k]) for k in ("citation_abstract", "dc.description", "description")
                   if lecteur.metas.get(k) and len(lecteur.metas[k]) >= 200), None)
    corps = "\n".join(lecteur.paragraphes)
    if _licence_libre(meta) and len(corps) >= 3000:
        sections = ([("Abstract", resume)] if resume else []) + [("Page de l’article", p) for p in lecteur.paragraphes]
        return SourceContenu("editeur", "texte_integral", "consulte", libelle, url,
                             "Article sous licence libre : texte de la page officielle de l’éditeur.", _borne(sections))
    if resume:
        return SourceContenu("editeur", "resume", "consulte", libelle, url, "Résumé lu sur la page officielle de l’éditeur.",
                             [("Abstract", resume)])
    return SourceContenu("editeur", "resume", "absent", libelle, url,
                         "La page de l’éditeur a répondu, mais n’expose ni résumé balisé ni texte en accès libre.")


def europepmc(doi: str, config: Settings = settings) -> list[SourceContenu]:
    libelle = "Europe PMC (dépôt public EMBL-EBI)"
    try:
        notice = chercher_europepmc(doi, config)
    except Inaccessible as e:
        return [SourceContenu("europepmc", "resume", "inaccessible", libelle, None, f"Europe PMC n’a pas pu être consulté ({e}).", transitoire=True)]
    if notice is None:
        return [SourceContenu("europepmc", "resume", "absent", libelle, None, "Europe PMC ne référence pas cet article.")]
    pmcid, pmid = notice.get("pmcid"), notice.get("pmid")
    url = f"https://europepmc.org/article/PMC/{pmcid}" if pmcid else (f"https://europepmc.org/article/MED/{pmid}" if pmid else None)
    res = []
    resume = texte_de_balises(notice.get("abstractText"))
    res.append(SourceContenu("europepmc", "resume", "consulte" if resume else "absent", libelle, url,
                             "Résumé de l’article indexé par Europe PMC." if resume else "Europe PMC n’a pas de résumé pour cet article.",
                             [("Abstract", resume)] if resume else []))
    libre = notice.get("isOpenAccess") == "Y" and notice.get("inEPMC") == "Y" and pmcid
    if not libre:
        res.append(SourceContenu("europepmc", "texte_integral", "absent", libelle, url,
                                 "Le texte intégral n’est pas en accès libre sur Europe PMC : il n’a pas été lu."))
        return res
    try:
        xml = texte_integral_europepmc(pmcid, config)
        _, corps = sections_jats(xml) if xml else ([], [])
    except (Inaccessible, ET.ParseError) as e:
        res.append(SourceContenu("europepmc", "texte_integral", "inaccessible", libelle, url, f"Texte intégral non récupéré ({e}).", transitoire=isinstance(e, Inaccessible)))
        return res
    res.append(SourceContenu("europepmc", "texte_integral", "consulte" if corps else "absent", libelle, url,
                             f"Texte intégral en accès libre ({pmcid}), lu au format XML JATS." if corps else "Texte intégral vide.",
                             _borne(corps)))
    return res


def _borne(sections: list[tuple[str, str]]) -> list[tuple[str, str]]:
    total, res = 0, []
    for s, t in sections:
        total += len(t)
        if total > TAILLE_MAX:
            break
        res.append((s, t))
    return res


def _meme_texte(a: str, b: str) -> bool:
    n = lambda t: re.sub(r"\W+", "", t.lower())[:300]  # noqa: E731
    return n(a) == n(b)


def consulter(doi: str, meta: Metadonnees, config: Settings = settings) -> list[SourceContenu]:
    """Toutes les tentatives de lecture du contenu de l'article, dans l'ordre, avec leur issue."""
    if meta.statut != "resolue":
        return []
    entree = _CACHE.get(doi)
    if entree and time.monotonic() - entree[0] < config.cache_references_ttl:
        return entree[1]
    sources = [resume_crossref(meta)]
    if config.verification_doi and config.verification_contenu and meta.origine == "crossref":
        sources.append(page_editeur(meta, config))
        sources += europepmc(doi, config)
    # Un résumé identique à un autre déjà lu n'est pas compté deux fois.
    lus: list[str] = []
    for s in sources:
        if s.statut == "consulte" and s.nature == "resume":
            if any(_meme_texte(s.sections[0][1], x) for x in lus):
                s.statut, s.message, s.sections = "absent", s.message + " Identique à un résumé déjà lu : non recompté.", []
            else:
                lus.append(s.sections[0][1])
    if not any(s.transitoire for s in sources):  # un échec réseau n'est pas gardé : on réessaiera
        _CACHE[doi] = (time.monotonic(), sources)
    return sources


def vider_cache() -> None:
    _CACHE.clear()
    _ROBOTS.clear()
