"""Sources citées dans un texte : repérage, identification de la publication, bilan par source.

Quatre formes de sources sont reconnues ; aucune n'est crue sur parole.

1. DOI écrit dans le texte (10.xxxx/…, doi:…, https://doi.org/…) : notice Crossref (references.py).
2. Adresse d'un article (https://…) sans DOI visible :
   - PubMed, PubMed Central, Europe PMC : l'identifiant (PMID, PMCID) est converti en DOI par
     l'API publique Europe PMC ;
   - autre site : la page est lue si son robots.txt l'autorise, et son DOI est pris dans ses
     métadonnées (citation_doi, prism.doi, dc.identifier). Un refus (401, 402, 403, 451) est
     rapporté, jamais contourné.
3. Référence bibliographique sans DOI : une phrase qui donne un titre entre guillemets, ou une
   revue ET une année ET au moins un nom d'auteur. Elle est cherchée chez Crossref
   (query.bibliographic) et n'est retenue que si la notice trouvée correspond vraiment :
   même titre (≥ 85 % de similarité), ou même revue, au moins un auteur commun et la même
   année (ou deux auteurs communs). Plusieurs notices aussi plausibles : rien n'est retenu.
4. Dossiers du musée rattachés aux affirmations (evidence_service) : sources déjà archivées.

« Selon une étude », « des chercheurs ont montré » ou le seul nom d'une revue ne sont pas des
sources : rien ne permet d'identifier la publication.

Une source identifiée n'est qu'un point de départ : elle n'est « pertinente » que si elle
confirme ou contredit réellement une affirmation du contenu (voir verification.py).
"""

import logging
import re
import time
from dataclasses import dataclass, field
from difflib import SequenceMatcher

from app.config import Settings, settings
from app.schemas.analysis import Affirmation, AffirmationSource, Passage, ReferenceBiblio, SourceIdentifiee
from app.schemas.evidence import Rattachement
from app.services import contenus, references, verification
from app.services.quantites import DOI, normaliser
from app.services.references import Inaccessible, Metadonnees, avec_reessais, client_http

log = logging.getLogger(__name__)

_CACHE: dict[str, tuple[float, object]] = {}
_CACHE_MAX = 256

# --------------------------------------------------------------------------- adresses d'articles

_URL = re.compile(r"https?://[^\s<>«»\"'\]]+", re.IGNORECASE)
_EUROPEPMC_ID = [
    (re.compile(r"pubmed\.ncbi\.nlm\.nih\.gov/(\d{1,9})\b", re.I), "EXT_ID:{} AND SRC:MED"),
    (re.compile(r"ncbi\.nlm\.nih\.gov/pubmed/(\d{1,9})\b", re.I), "EXT_ID:{} AND SRC:MED"),
    (re.compile(r"ncbi\.nlm\.nih\.gov/pmc/articles/(PMC\d{1,9})\b", re.I), "PMCID:{}"),
    (re.compile(r"pmc\.ncbi\.nlm\.nih\.gov/articles/(PMC\d{1,9})\b", re.I), "PMCID:{}"),
    (re.compile(r"europepmc\.org/(?:article|abstract)/MED/(\d{1,9})\b", re.I), "EXT_ID:{} AND SRC:MED"),
    (re.compile(r"europepmc\.org/(?:article|abstract)/PMC/(PMC\d{1,9})\b", re.I), "PMCID:{}"),
]
_META_DOI = ("citation_doi", "prism.doi", "bepress_citation_doi", "dc.identifier", "dc.identifier.doi")


def adresses(texte: str) -> list[tuple[str, Passage]]:
    """Les adresses web du texte qui ne contiennent pas déjà un DOI (celles-là sont des DOI)."""
    res = []
    for m in _URL.finditer(texte):
        url = m.group().rstrip(".,;:!?")
        while url.endswith(")") and url.count(")") > url.count("("):
            url = url[:-1]
        if DOI.search(url):
            continue
        res.append((url, Passage(texte=url, debut=m.start(), fin=m.start() + len(url))))
    return res


def chercher_identifiant_europepmc(requete: str, config: Settings = settings) -> dict | None:
    """Notice Europe PMC pour un PMID/PMCID (None si inconnue). Lève Inaccessible."""
    with client_http(config, config.contenu_timeout) as c:
        r = avec_reessais(lambda: c.get(f"{contenus.EUROPEPMC}/search", params={"query": requete, "resultType": "lite", "format": "json"}),
                          config, config.contenu_timeout)
    if r.status_code != 200:
        raise Inaccessible(f"Europe PMC : HTTP {r.status_code}")
    try:
        resultats = (r.json().get("resultList") or {}).get("result") or []
    except ValueError as e:
        raise Inaccessible("réponse illisible d’Europe PMC") from e
    return resultats[0] if resultats else None


def doi_de_page(page: str) -> str | None:
    """Le DOI déclaré dans les métadonnées d'une page d'article (balises citation_doi…)."""
    lecteur = contenus._Page()
    try:
        lecteur.feed(page)
    except Exception:  # noqa: BLE001 — page mal formée : pas de DOI lisible
        return None
    for cle in _META_DOI:
        valeur = lecteur.metas.get(cle)
        if valeur:
            m = DOI.search(valeur)
            if m:
                return references.normaliser_doi(m.group())
    return None


@dataclass
class Identification:
    doi: str | None
    explication: str
    transitoire: bool = False


def identifier_adresse(url: str, config: Settings = settings) -> Identification:
    for motif, requete in _EUROPEPMC_ID:
        m = motif.search(url)
        if not m:
            continue
        ident = m.group(1).upper() if m.group(1).lower().startswith("pmc") else m.group(1)
        try:
            notice = chercher_identifiant_europepmc(requete.format(ident), config)
        except Inaccessible as e:
            return Identification(None, f"Europe PMC n’a pas pu être consulté pour identifier {ident} ({e}).", transitoire=True)
        if notice and notice.get("doi"):
            return Identification(references.normaliser_doi(notice["doi"]),
                                  f"L’adresse désigne la notice {ident} ; Europe PMC lui associe le DOI {notice['doi'].lower()}.")
        if notice:
            return Identification(None, f"Europe PMC connaît {ident}, mais sans DOI : la publication ne peut pas être confrontée à Crossref.")
        return Identification(None, f"Europe PMC ne connaît aucune publication {ident}.")
    try:
        if not contenus.robots_autorise(url, config):
            return Identification(None, "Le robots.txt du site interdit la lecture automatique de cette page : elle n’a pas été consultée.")
        statut, type_contenu, page = contenus.telecharger_page(url, config)
    except Inaccessible as e:
        return Identification(None, f"Page injoignable ({e}).", transitoire=True)
    if statut in (401, 402, 403, 451):
        return Identification(None, f"Le site refuse l’accès automatisé à cette page (HTTP {statut}) : elle n’a pas été lue, "
                                    "aucun contournement n’est tenté.")
    if statut != 200 or "html" not in type_contenu.lower():
        return Identification(None, f"Page non exploitable (HTTP {statut}, {type_contenu or 'type inconnu'}).")
    doi = doi_de_page(page)
    if doi:
        return Identification(doi, f"La page déclare dans ses métadonnées le DOI {doi}.")
    return Identification(None, "La page a été lue, mais elle ne déclare aucun DOI : ce n’est pas une publication "
                                "scientifique identifiable, et son contenu n’a pas été confronté au texte.")


# --------------------------------------------------------------------------- références sans DOI

_GUILLEMETS = re.compile(r"[«“\"]\s*([^»”\"]{12,250}?)\s*[»”\"]")
_INDICE_TITRE = re.compile(r"(?:article|étude|etude|publication|intitul|titre|paper|titled|study|rapport|report)[^«“\".!?]{0,40}$", re.I)
_REVUE = re.compile(r"\b(?:revue|journal)\s+(?:«\s*)?(?P<r>[A-ZÀ-Ý][^,.;()«»]{1,60}?)(?=\s*(?:»|\(|,|\.|;|$|\s(?:en|par|de)\s+\d|\s(?:en|par)\s))")
_PUBLIE_DANS = re.compile(
    r"\b(?:publi[ée]e?s?|parue?s?|paru|published|appeared)\b[^.;]{0,40}?\b(?:dans|in)\s+(?:la revue\s+|le journal\s+)?(?:«\s*)?"
    r"(?P<r>(?:The\s+)?[A-Z][\w&’'-]*(?:\s+(?:of|and|&|de|des|du|[A-Z][\w&’'-]*))*)")
_ANNEE = re.compile(r"\b(1[6-9]\d\d|20\d\d)\b")
_ET_AL = re.compile(r"\b([A-ZÀ-Ý][a-zà-ÿ'’-]{2,})\s+(?:et\s+al\.?|and\s+colleagues|et\s+coll\.?)")
_PERSONNE = re.compile(r"\b([A-ZÀ-Ý][a-zà-ÿ'’-]+|[A-Z]\.)(?:[ -]([A-ZÀ-Ý][a-zà-ÿ'’-]+|[A-Z]\.)){0,2}[ -]([A-ZÀ-Ý][a-zà-ÿ'’-]{2,})\b")
_FIN = re.compile(r"[.!?]+(?=\s|$)|\n")
_ABREVIATIONS = {"al", "coll", "vol", "p", "pp", "no", "n°", "fig", "éd", "ed", "dr", "pr"}
_MOTS_NON_NOMS = {"selon", "dans", "durant", "les", "des", "une", "un", "le", "la", "cette", "ces", "ils", "elles", "en", "par"}


@dataclass
class Citation:
    passage: Passage  # le titre ou la revue tels qu'écrits : l'ancre de la référence
    phrase: str
    titre: str | None = None
    revue: str | None = None
    annee: int | None = None
    noms: list[str] = field(default_factory=list)

    @property
    def requete(self) -> str:
        parties = [self.titre or "", *self.noms, self.revue or "", str(self.annee or "")]
        return " ".join(p for p in parties if p)[:300]


def _noms(phrase: str) -> list[str]:
    noms = [m.group(1) for m in _ET_AL.finditer(phrase)]
    for m in _PERSONNE.finditer(phrase):
        if m.group(1).lower() in _MOTS_NON_NOMS:
            continue
        noms.append(m.group(3))
    return list(dict.fromkeys(noms))


def phrases(texte: str) -> list[tuple[int, int]]:
    """Découpage en phrases qui ne coupe ni « et al. » ni une initiale (« H. Breesch »)."""
    res, debut = [], 0
    for m in _FIN.finditer(texte):
        avant = re.search(r"(\S+)$", texte[debut:m.start()])
        mot = avant.group(1).lower() if avant else ""
        if m.group() == "." and (mot in _ABREVIATIONS or re.fullmatch(r"[a-zà-ý]", mot)):
            continue
        if texte[debut:m.end()].strip():
            res.append((debut, m.end()))
        debut = m.end()
    if texte[debut:].strip():
        res.append((debut, len(texte)))
    return res


def citations(texte: str, deja: list[Passage]) -> list[Citation]:
    """Phrases qui identifient une publication sans DOI ni adresse."""
    res = []
    for debut, fin in phrases(texte):
        if any(debut < p.fin and p.debut < fin for p in deja):
            continue
        phrase = texte[debut:fin]
        titre = None
        ancre: tuple[int, int] | None = None
        for g in _GUILLEMETS.finditer(phrase):
            if _INDICE_TITRE.search(phrase[: g.start()]):
                titre = g.group(1).strip()
                ancre = (debut + g.start(1), debut + g.start(1) + len(titre))
                break
        rv = _REVUE.search(phrase) or _PUBLIE_DANS.search(phrase)
        revue = rv.group("r").strip() if rv else None
        if rv and ancre is None:
            ancre = (debut + rv.start("r"), debut + rv.start("r") + len(revue))
        annees = [int(a) for a in _ANNEE.findall(phrase)]
        noms = _noms(phrase.replace(titre, " ") if titre else phrase)
        if revue:
            noms = [n for n in noms if normaliser(n) not in normaliser(revue)]
        if titre or (revue and annees and noms):
            res.append(Citation(passage=Passage(texte=texte[ancre[0]:ancre[1]], debut=ancre[0], fin=ancre[1]),  # type: ignore[index]
                                phrase=phrase.strip(), titre=titre, revue=revue, annee=annees[0] if annees else None, noms=noms))
    return res


def chercher_crossref(requete: str, config: Settings = settings) -> list[dict]:
    """Notices Crossref les plus proches d'une référence écrite en clair. Lève Inaccessible."""
    params = {"query.bibliographic": requete, "rows": 5,
              "select": "DOI,title,container-title,author,issued,published-online,published-print,score"}
    if config.crossref_mailto:
        params["mailto"] = config.crossref_mailto
    with client_http(config) as c:
        r = avec_reessais(lambda: c.get("https://api.crossref.org/works", params=params), config)
    if r.status_code == 429:
        raise Inaccessible("limitation du nombre de requêtes (HTTP 429)")
    if r.status_code != 200:
        raise Inaccessible(f"erreur du registre (HTTP {r.status_code})")
    try:
        return (r.json().get("message") or {}).get("items") or []
    except ValueError as e:
        raise Inaccessible("réponse illisible du registre") from e


def _annees(item: dict) -> set[int]:
    res = set()
    for cle in ("issued", "published-online", "published-print"):
        parts = (item.get(cle) or {}).get("date-parts") or [[None]]
        if parts and parts[0] and parts[0][0]:
            res.add(int(parts[0][0]))
    return res


def correspondance(c: Citation, item: dict) -> tuple[str, str] | None:
    """(force, explication) si la notice correspond à la citation, sinon None.
    force « titre » : titre identique ; « notice » : revue, auteurs et année concordent."""
    titres = item.get("title") or []
    if c.titre and titres:
        sim = max(SequenceMatcher(None, normaliser(c.titre), normaliser(t)).ratio() for t in titres)
        if sim >= 0.85:
            return "titre", f"le titre cité correspond au titre officiel « {titres[0]} »"
    if not c.revue:
        return None
    revues = [normaliser(x) for x in item.get("container-title") or []]
    r = normaliser(c.revue).removeprefix("the ").strip()
    if not any(r == x.removeprefix("the ").strip() or (len(r) >= 4 and (r in x or x in r)) for x in revues):
        return None
    familles = {normaliser(a.get("family") or ""): a.get("family") for a in item.get("author") or [] if a.get("family")}
    communs = [familles[normaliser(n)] for n in c.noms if normaliser(n) in familles]
    if not communs:
        return None
    annee_ok = c.annee is not None and c.annee in _annees(item)
    if not (annee_ok or len(communs) >= 2):
        return None
    revue = (item.get("container-title") or [c.revue])[0]
    return "notice", (f"revue ({revue}), auteur{'s' if len(communs) > 1 else ''} ({', '.join(communs)})"
                      + (f" et année ({c.annee})" if annee_ok else "") + " concordent avec la notice Crossref")


def identifier_citation(c: Citation, config: Settings = settings) -> Identification:
    cle = "biblio:" + c.requete
    deja = _CACHE.get(cle)
    if deja and time.monotonic() - deja[0] < config.cache_references_ttl:
        return deja[1]  # type: ignore[return-value]
    try:
        items = chercher_crossref(c.requete, config)
    except Inaccessible as e:
        return Identification(None, f"Le registre Crossref n’a pas pu être interrogé ({e}) : la référence n’est pas identifiée.", transitoire=True)
    retenus = [(item, x) for item in items if (x := correspondance(c, item))]
    par_titre = [(i, x) for i, x in retenus if x[0] == "titre"]
    if par_titre:
        retenus = par_titre[:1]
    if len(retenus) == 1:
        item, (_, pourquoi) = retenus[0]
        res = Identification(references.normaliser_doi(item["DOI"]), f"Référence sans DOI identifiée chez Crossref : {pourquoi}.")
    elif len(retenus) > 1:
        res = Identification(None, f"Plusieurs publications correspondent à cette référence chez Crossref "
                                   f"({', '.join(i['DOI'] for i, _ in retenus[:3])}) : aucune n’est retenue, faute de pouvoir choisir.")
    else:
        res = Identification(None, "Aucune publication de Crossref ne correspond à la fois à la revue, aux auteurs et à l’année "
                                   "(ou au titre) cités : la référence n’est pas identifiée.")
    if len(_CACHE) >= _CACHE_MAX:
        _CACHE.pop(next(iter(_CACHE)))
    _CACHE[cle] = (time.monotonic(), res)
    return res


def vider_cache() -> None:
    _CACHE.clear()


# --------------------------------------------------------------------------- repérage complet


def _non_identifiee(detection: str, cite: str, passage: Passage, ident: Identification) -> tuple[ReferenceBiblio, Metadonnees]:
    m = Metadonnees(statut="inaccessible" if ident.transitoire else "non_identifiee", message=ident.explication,
                    transitoire=ident.transitoire)
    ref = references.reference(cite, passage, m).model_copy(update={
        "detection": detection, "cite_comme": cite, "identification": ident.explication,
        "url": cite if detection == "adresse" else None})
    return ref, m


def resoudre(texte: str, config: Settings = settings) -> list[tuple[ReferenceBiblio, Metadonnees]]:
    """Toutes les sources citées : DOI, adresses d'articles, références sans DOI.
    Une même publication citée deux fois (DOI et adresse, par exemple) n'est comptée qu'une fois."""
    res = references.resoudre(texte, config)
    vus = {r.doi for r, _ in res}
    occupes = [r.passage for r, _ in res]

    for url, passage in adresses(texte):
        occupes.append(passage)
        ident = identifier_adresse(url, config)
        if ident.doi is None:
            res.append(_non_identifiee("adresse", url, passage, ident))
            continue
        if ident.doi in vus:
            continue
        vus.add(ident.doi)
        m = references.metadonnees(ident.doi, config)
        ref = references.reference(ident.doi, passage, m).model_copy(update={
            "detection": "adresse", "cite_comme": url, "identification": ident.explication})
        res.append((ref, m))

    for c in citations(texte, occupes):
        ident = identifier_citation(c, config)
        if ident.doi is None:
            res.append(_non_identifiee("reference", c.phrase, c.passage, ident))
            continue
        if ident.doi in vus:
            continue
        vus.add(ident.doi)
        m = references.metadonnees(ident.doi, config)
        ref = references.reference(ident.doi, c.passage, m).model_copy(update={
            "detection": "reference", "cite_comme": c.phrase, "identification": ident.explication})
        res.append((ref, m))
    return sorted(res, key=lambda x: x[0].passage.debut)


# --------------------------------------------------------------------------- bilan par source

TYPES = {"doi": "DOI cité dans le texte", "adresse": "Adresse d’un article", "reference": "Référence bibliographique (sans DOI)",
         "musee": "Dossier du musée"}
_BIBLIO = verification.ASPECTS_BIBLIO


def _pour_source(a: Affirmation, sid: str, ref: ReferenceBiblio | None) -> AffirmationSource | None:
    v = a.verification
    if v is None:
        return None
    points = [p for p in v.points if p.preuve and p.preuve.source_id == sid]
    if ref is not None and ref.statut != "resolue":
        # Référence non consultée : les contrôles qui la concernent sont ceux de son passage.
        points = [p for p in v.points if p.aspect == "doi" and p.passage and p.passage.debut == ref.passage.debut]
    if not points and sid not in v.sources:
        return None
    statut = verification.statut_de(points) if points else "non_verifiable"
    return AffirmationSource(
        affirmation_id=a.id, enonce=a.enonce, portee=v.portee, statut=statut,  # type: ignore[arg-type]
        preuves=list(dict.fromkeys(p.preuve.extrait for p in points if p.statut in ("confirmee", "partiellement_confirmee")
                                   and p.preuve and p.preuve.extrait)),
        contradictions=list(dict.fromkeys(p.explication for p in points if p.statut == "contredite")),
    )


def _bilan(s: SourceIdentifiee, affs: list[Affirmation]) -> SourceIdentifiee:
    natures = {a.id: a.verification for a in affs if a.verification}
    for x in s.affirmations:
        v = natures.get(x.affirmation_id)
        scientifique = v is not None and v.portee != "bibliographique"
        if scientifique and x.statut == "confirmee" and any(
                p.preuve and p.preuve.source_id == s.id and p.statut == "confirmee" and p.aspect not in _BIBLIO for p in v.points):
            s.confirmees += 1
        if x.statut == "contredite":
            s.contredites += 1
    contredit_science = any(
        p.preuve and p.preuve.source_id == s.id and p.statut == "contredite" and p.aspect not in _BIBLIO
        for a in affs if a.verification for p in a.verification.points)
    s.pertinente = s.confirmees > 0 or contredit_science
    if s.statut not in ("resolue", "musee"):
        s.bilan = "Source non consultée : elle ne confirme ni ne contredit rien."
    elif s.pertinente:
        s.bilan = (f"Confirme {s.confirmees} affirmation{'s' if s.confirmees > 1 else ''} sur le contenu"
                   + (f" ; {s.contredites} affirmation{'s' if s.contredites > 1 else ''} contredite{'s' if s.contredites > 1 else ''}" if s.contredites else "")
                   + ".")
    elif s.contredites:
        s.bilan = (f"Ne confirme aucune affirmation sur le contenu (aucun bonus) ; {s.contredites} élément{'s' if s.contredites > 1 else ''} de la référence "
                   f"{'sont' if s.contredites > 1 else 'est'} erroné{'s' if s.contredites > 1 else ''}.")
    else:
        s.bilan = ("Source réelle, mais elle ne permet de vérifier aucune affirmation sur le contenu du texte : "
                   "elle n’apporte aucune preuve et aucun bonus.")
    return s


def bilan(affirmations: list[Affirmation], refs: list[ReferenceBiblio], rattachements: list[Rattachement]) -> list[SourceIdentifiee]:
    res: list[SourceIdentifiee] = []
    for r in refs:
        sid = f"doi:{r.doi}" if r.statut == "resolue" else f"{r.detection}:{r.doi}"
        libelle = verification.libelle_reference(r) if r.statut == "resolue" else (r.cite_comme or r.doi)
        s = SourceIdentifiee(
            id=sid, type=r.detection, type_libelle=TYPES[r.detection], libelle=libelle,
            identifiant=r.doi if r.statut == "resolue" else (r.cite_comme or r.doi),
            url=r.url_article or r.url, statut=r.statut, message=r.identification or r.message,
            affirmations=[x for a in affirmations if (x := _pour_source(a, f"doi:{r.doi}", r))],
        )
        res.append(_bilan(s, affirmations))
    vus: set[str] = set()
    for rt in rattachements:
        for d in verification.documents_du_musee(rt):
            if d.id in vus:
                continue
            vus.add(d.id)
            s = SourceIdentifiee(
                id=d.id, type="musee", type_libelle=TYPES["musee"], libelle=d.reference, identifiant=d.id.split(":", 1)[1],
                url=d.url, statut="musee", message=d.note or "Source vérifiée et archivée par le musée.",
                affirmations=[x for a in affirmations if (x := _pour_source(a, d.id, None))],
            )
            res.append(_bilan(s, affirmations))
    return res
