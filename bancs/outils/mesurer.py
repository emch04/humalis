#!/usr/bin/env python3
"""
Les bancs d'essai Humalis : compile chaque programme, le lance plusieurs fois, et écrit
resultats/resultats.json et resultats/resultats.md.

Ce qui est mesuré, pour de vrai, sur la machine qui lance le script :
- la compilation (temps et taille de ce qui est produit), et les lignes de code ;
- le tri de 100 000, 1 million et 10 millions d'entiers (le tri tout fait du langage, puis le même
  tri fusion écrit à la main), Fibonacci récursif, et le démarrage d'un programme qui dit « Bonjour » :
  temps total (médiane, écart type, min, max), temps du calcul seul mesuré par le programme,
  mémoire maximale (/usr/bin/time -l) ;
- un serveur HTTP qui rend une petite liste JSON : débit et latence sous charge (autocannon),
  temps de démarrage, mémoire.

Chaque programme écrit une somme de contrôle : le script vérifie qu'elle est la même dans tous les langages.
Variables : BANCS_RAPIDE=1 (moins de passages, pour essayer le script), BANCS_SEUL=tri,fib,demarrage,http.
"""
import json
import os
import platform
import re
import secrets
import shutil
import signal
import statistics
import subprocess
import sys
import time
import urllib.request
from pathlib import Path

ICI = Path(__file__).resolve().parent.parent
DEPOT = ICI.parent
CONSTRUIT = ICI / ".construit"
DONNEES = CONSTRUIT / "donnees"
RESULTATS = ICI / "resultats"
RAPIDE = os.environ.get("BANCS_RAPIDE") == "1"
SEUL = set(filter(None, os.environ.get("BANCS_SEUL", "").split(",")))
LANCEUR = ICI / "outils" / "lanceur-humalis.mjs"
TAILLES = [100_000, 1_000_000, 10_000_000]
FIB_N = 30 if RAPIDE else 35
ARBRES_N = 12 if RAPIDE else 16
SPECTRAL_N = 200 if RAPIDE else 1000
EXEMPLAIRES = int(os.environ.get("BANCS_EXEMPLAIRES", "4"))


def dire(texte):
    print(texte, flush=True)


def trouver(nom, *ailleurs):
    chemin = shutil.which(nom)
    if chemin:
        return chemin
    for autre in ailleurs:
        if Path(autre).exists():
            return str(autre)
    return None


NODE = trouver("node")
PYTHON = sys.executable
RUSTC = trouver("rustc")
CLANG = trouver("clang++")
GO = trouver("go", ICI / ".outils" / "go" / "bin" / "go")
AUTOCANNON = trouver("autocannon")
OHA = trouver("oha", ICI / ".outils" / "bin" / "oha")
HYPERFINE = trouver("hyperfine", ICI / ".outils" / "bin" / "hyperfine")
ROLLDOWN = DEPOT / "node_modules" / ".bin" / "rolldown"
HUMALIS = DEPOT / "dist" / "cli.js"

# Go garde son cache et ses modules sur le même disque que les bancs.
ENV_GO = {**os.environ, "GOCACHE": str(CONSTRUIT / "go-cache"), "GOPATH": str(CONSTRUIT / "go-chemin"), "GOTELEMETRY": "off", "GOTOOLCHAIN": "local"}


def sortie(commande, **options):
    try:
        return subprocess.run(commande, capture_output=True, text=True, check=True, **options).stdout.strip()
    except (OSError, subprocess.CalledProcessError) as erreur:
        return f"indisponible ({erreur})"


# ─── La machine et les outils ────────────────────────────────────────────────

def machine():
    return {
        "processeur": sortie(["sysctl", "-n", "machdep.cpu.brand_string"]),
        "coeurs": sortie(["sysctl", "-n", "hw.ncpu"]),
        "memoire_go": round(int(sortie(["sysctl", "-n", "hw.memsize"]) or 0) / 2**30, 1),
        "systeme": f"macOS {sortie(['sw_vers', '-productVersion'])} ({sortie(['sw_vers', '-buildVersion'])})",
        "architecture": platform.machine(),
    }


def versions():
    paquet = json.loads((DEPOT / "package.json").read_text())
    return {
        "Humalis": f"{paquet['version']} (commit {sortie(['git', '-C', str(DEPOT), 'rev-parse', '--short', 'HEAD'])})",
        "Node": sortie([NODE, "--version"]) if NODE else "absent",
        "Python": sortie([PYTHON, "--version"]),
        "Rust": sortie([RUSTC, "--version"]) if RUSTC else "absent",
        "Go": sortie([GO, "version"], env=ENV_GO) if GO else "absent",
        "C++": sortie([CLANG, "--version"]).splitlines()[0] if CLANG else "absent",
        "rolldown": sortie([str(ROLLDOWN), "--version"]),
        "autocannon": sortie([AUTOCANNON, "--version"]).splitlines()[0] if AUTOCANNON else "absent",
        "oha": sortie([OHA, "--version"]) if OHA else "absent",
        "hyperfine": sortie([HYPERFINE, "--version"]) if HYPERFINE else "absent",
    }


# ─── Mesurer un programme ────────────────────────────────────────────────────

def lancer_mesure(commande, cwd=None, avec_memoire=True):
    """Un passage : temps total (s), mémoire maximale (octets) et ce que le programme écrit."""
    prefixe = ["/usr/bin/time", "-l"] if avec_memoire else []
    debut = time.perf_counter()
    fini = subprocess.run(prefixe + [str(c) for c in commande], capture_output=True, text=True, cwd=cwd)
    duree = time.perf_counter() - debut
    if fini.returncode != 0:
        raise RuntimeError(f"échec de {' '.join(map(str, commande))} :\n{fini.stdout}\n{fini.stderr}")
    memoire = None
    if avec_memoire:
        trouve = re.search(r"(\d+)\s+maximum resident set size", fini.stderr)
        memoire = int(trouve.group(1)) if trouve else None
    return duree, memoire, fini.stdout.strip()


def champ(texte, nom):
    trouve = re.search(rf"{nom}=([0-9.]+)", texte)
    return float(trouve.group(1)) if trouve else None


def resume(valeurs):
    valeurs = [v for v in valeurs if v is not None]
    if not valeurs:
        return None
    return {
        "mediane": statistics.median(valeurs),
        "ecart_type": statistics.stdev(valeurs) if len(valeurs) > 1 else 0.0,
        "min": min(valeurs),
        "max": max(valeurs),
        "passages": len(valeurs),
    }


def mesurer(commande, passages, cle_calcul=None, cwd=None):
    """Un passage à vide (fichiers en cache), puis `passages` passages mesurés."""
    lancer_mesure(commande, cwd)
    durees, memoires, calculs, sorties = [], [], [], []
    for _ in range(passages):
        duree, memoire, texte = lancer_mesure(commande, cwd)
        durees.append(duree)
        memoires.append(memoire)
        sorties.append(texte)
        if cle_calcul:
            calculs.append(champ(texte, cle_calcul))
    return {
        "total_s": resume(durees),
        "calcul_ms": resume(calculs) if cle_calcul else None,
        "memoire_max_octets": max(m for m in memoires if m is not None) if any(memoires) else None,
        "sortie": sorties[-1],
    }


# ─── Compiler ────────────────────────────────────────────────────────────────

def chrono(commande, env=None, cwd=None):
    debut = time.perf_counter()
    subprocess.run([str(c) for c in commande], check=True, capture_output=True, env=env, cwd=cwd)
    return time.perf_counter() - debut


def lignes_de_code(fichier):
    """Les lignes qui ne sont ni vides ni des commentaires (#, //, et une docstring d'une ligne)."""
    compte = 0
    for ligne in Path(fichier).read_text().splitlines():
        brute = ligne.strip()
        if not brute or brute.startswith(("#", "//")) or (brute.startswith('"""') and brute.endswith('"""') and len(brute) > 3):
            continue
        compte += 1
    return compte


SOURCES = {
    "tri": {"Humalis": "tri/humalis/tri.humalis", "JavaScript": "tri/js/tri.mjs", "Python": "tri/python/tri.py", "Rust": "tri/rust/tri.rs", "Go": "tri/go/tri.go", "C++": "tri/cpp/tri.cpp"},
    "fib": {"Humalis": "fib/humalis/fib.humalis", "JavaScript": "fib/js/fib.mjs", "Python": "fib/python/fib.py", "Rust": "fib/rust/fib.rs", "Go": "fib/go/fib.go", "C++": "fib/cpp/fib.cpp"},
    "arbres": {"Humalis": "arbres/humalis/arbres.humalis", "JavaScript": "arbres/js/arbres.mjs", "Python": "arbres/python/arbres.py", "Rust": "arbres/rust/arbres.rs", "Go": "arbres/go/arbres.go", "C++": "arbres/cpp/arbres.cpp"},
    "spectral": {"Humalis": "spectral/humalis/spectral.humalis", "JavaScript": "spectral/js/spectral.mjs", "Python": "spectral/python/spectral.py", "Rust": "spectral/rust/spectral.rs", "Go": "spectral/go/spectral.go", "C++": "spectral/cpp/spectral.cpp"},
    "bonjour": {"Humalis": "bonjour/humalis/bonjour.humalis", "JavaScript": "bonjour/js/bonjour.mjs", "Python": "bonjour/python/bonjour.py", "Rust": "bonjour/rust/bonjour.rs", "Go": "bonjour/go/bonjour.go", "C++": "bonjour/cpp/bonjour.cpp"},
}
# La cible C : les mêmes fonctions, compilées en code machine (le tri lit le fichier binaire du banc avec « lire les octets »).
for _banc in ("tri", "fib", "arbres", "spectral", "bonjour"):
    SOURCES[_banc]["Humalis (C)"] = f"c/{_banc}.humalis"


def compiler_tout():
    """Compile chaque programme trois fois et garde la médiane ; le dernier produit sert aux bancs."""
    fois = 1 if RAPIDE else 3
    resultats = {}
    for banc, sources in SOURCES.items():
        for langage, relatif in sources.items():
            source = ICI / relatif
            if not source.exists():
                continue
            entree = {"source": relatif, "lignes": lignes_de_code(source), "octets_source": source.stat().st_size}
            if langage == "Humalis":
                dossier = CONSTRUIT / f"humalis-{banc}"
                assemble = CONSTRUIT / f"humalis-{banc}.mjs"
                compilations, assemblages = [], []
                for _ in range(fois):
                    shutil.rmtree(dossier, ignore_errors=True)
                    compilations.append(chrono([NODE, HUMALIS, "compile", source, "--cible", "web", "--sortie", dossier]))
                    assemblages.append(chrono([ROLLDOWN, dossier / "src" / "humalis" / "fonctions.js", "--format", "esm", "--minify", "--file", assemble]))
                entree.update({
                    "compilation_s": statistics.median(compilations),
                    "assemblage_s": statistics.median(assemblages),
                    "produit": f".construit/humalis-{banc}.mjs",
                    "octets_produit": assemble.stat().st_size,
                    "octets_ts_produit": (dossier / "src" / "humalis" / "fonctions.js").stat().st_size,
                    "note": "humalis compile (cible web, moteur Humalis), puis rolldown --minify des fonctions, comme un site construit ; il faut Node pour l'exécuter",
                })
            elif langage == "Humalis (C)":
                dossier = CONSTRUIT / f"c-{banc}"
                compilations = []
                for _ in range(fois):
                    shutil.rmtree(dossier, ignore_errors=True)
                    compilations.append(chrono([NODE, HUMALIS, "compile", source, "--cible", "c", "--sortie", dossier]))
                binaire = dossier / "programme"
                entree.update({"compilation_s": statistics.median(compilations), "produit": f".construit/c-{banc}/programme", "octets_produit": binaire.stat().st_size, "note": "humalis compile --cible c (le C produit, puis cc -O2), sans Node à l'exécution"})
            elif langage == "Rust" and RUSTC:
                binaire = CONSTRUIT / f"rust-{banc}"
                entree["compilation_s"] = statistics.median([chrono([RUSTC, "--edition", "2021", "-C", "opt-level=3", "-o", binaire, source]) for _ in range(fois)])
                entree.update({"produit": binaire.name, "octets_produit": binaire.stat().st_size, "note": "rustc -C opt-level=3 (le réglage de cargo --release)"})
            elif langage == "C++" and CLANG:
                binaire = CONSTRUIT / f"cpp-{banc}"
                entree["compilation_s"] = statistics.median([chrono([CLANG, "-std=c++20", "-O3", "-o", binaire, source]) for _ in range(fois)])
                entree.update({"produit": binaire.name, "octets_produit": binaire.stat().st_size, "note": "clang++ -std=c++20 -O3"})
            elif langage == "Go" and GO:
                binaire = CONSTRUIT / f"go-{banc}"
                froid = []
                for _ in range(fois):
                    shutil.rmtree(CONSTRUIT / "go-cache", ignore_errors=True)
                    froid.append(chrono([GO, "build", "-o", binaire, source], env=ENV_GO))
                chaud = statistics.median([chrono([GO, "build", "-o", binaire, source], env=ENV_GO) for _ in range(fois)])
                entree.update({"compilation_s": statistics.median(froid), "compilation_cache_s": chaud, "produit": binaire.name, "octets_produit": binaire.stat().st_size, "note": "go build ; à froid (cache vidé, la bibliothèque standard est recompilée) et cache rempli"})
            elif langage in ("JavaScript", "Python"):
                entree.update({"compilation_s": 0.0, "produit": relatif, "octets_produit": source.stat().st_size, "note": "pas de compilation : le source est lancé tel quel"})
            else:
                entree["absent"] = True
            resultats.setdefault(banc, {})[langage] = entree
            dire(f"  compilé : {banc} / {langage}")
    return resultats


# ─── Les bancs ───────────────────────────────────────────────────────────────

def commandes(banc, *args):
    """La commande de chaque langage pour un banc ; un langage sans outil est absent."""
    c = {
        "Humalis": [NODE, LANCEUR, CONSTRUIT / f"humalis-{banc}.mjs", banc, *args],
        "JavaScript": [NODE, ICI / SOURCES[banc]["JavaScript"], *args],
        "Python": [PYTHON, ICI / SOURCES[banc]["Python"], *args],
    }
    if RUSTC:
        c["Rust"] = [CONSTRUIT / f"rust-{banc}", *args]
    if GO:
        c["Go"] = [CONSTRUIT / f"go-{banc}", *args]
    if CLANG:
        c["C++"] = [CONSTRUIT / f"cpp-{banc}", *args]
    if (CONSTRUIT / f"c-{banc}" / "programme").exists() and "Humalis (C)" in SOURCES.get(banc, {}):
        c["Humalis (C)"] = [CONSTRUIT / f"c-{banc}" / "programme", *args]
    return c


_DEMARRAGE_C = []


def demarrage_c_ms():
    """Le temps d'un programme C vide produit par Humalis (« Bonjour ») : retiré du total pour estimer son calcul."""
    if not _DEMARRAGE_C:
        commande = [CONSTRUIT / "c-bonjour" / "programme"]
        # Mesuré comme les passages des bancs (avec /usr/bin/time), pour retirer exactement le même coût fixe.
        lancer_mesure(commande)
        _DEMARRAGE_C.append(statistics.median(lancer_mesure(commande)[0] for _ in range(30)) * 1000)
    return _DEMARRAGE_C[0]


def calcul_estime(r):
    """Un programme de la cible C écrit seulement son résultat : son calcul est estimé par son temps total moins le
    démarrage d'un programme C vide, mesuré de la même façon ; la mesure est notée « estimé »."""
    d = demarrage_c_ms()
    t = r["total_s"]
    r["calcul_ms"] = {k: (max(v * 1000 - d, 0.0) if k in ("mediane", "min", "max") else (v * 1000 if k == "ecart_type" else v)) for k, v in t.items()}
    r["calcul_estime"] = True
    return r


def donnees(n):
    fichier = DONNEES / f"entiers-{n}.bin"
    if not fichier.exists():
        DONNEES.mkdir(parents=True, exist_ok=True)
        subprocess.run([NODE, ICI / "outils" / "generer-donnees.mjs", str(n), fichier], check=True)
    return fichier


def passages_tri(n, langage, sorte):
    if RAPIDE:
        return 1 if n >= 10_000_000 else 3
    if n >= 10_000_000:
        return 3 if (langage == "Python" and sorte == "fusion") else 5
    return 7 if n >= 1_000_000 else 11


def banc_tri():
    resultats = {}
    for sorte in ["standard", "fusion"]:
        for n in TAILLES:
            fichier = donnees(n)
            liste = commandes("tri", sorte, fichier)
            if sorte == "standard":
                liste["JavaScript (Int32Array)"] = [NODE, ICI / SOURCES["tri"]["JavaScript"], "type", fichier]
            sommes = set()
            for langage, commande in liste.items():
                dire(f"  tri {sorte} {n:,} : {langage}".replace(",", " "))
                if langage == "Humalis (C)":
                    r = tri_c_estime(commande, fichier, passages_tri(n, langage, sorte))
                else:
                    r = mesurer(commande, passages_tri(n, langage, sorte), "tri_ms")
                    r["somme"] = champ(r["sortie"], "somme")
                sommes.add(r["somme"])
                resultats.setdefault(sorte, {}).setdefault(str(n), {})[langage] = r
            if len(sommes) != 1:
                raise RuntimeError(f"les sommes de contrôle diffèrent pour le tri {sorte} de {n} : {sommes}")
    return resultats


def nombre_ecrit(texte, nom):
    """Un nombre qu'Humalis écrit à la française (« 145 544 667 ») : les espaces entre les chiffres retirés."""
    trouve = re.search(rf"{nom}=([0-9][0-9 \u00a0\u202f]*)", texte)
    return float(re.sub(r"[ \u00a0\u202f]", "", trouve.group(1))) if trouve else None


def tri_c_estime(commande, fichier, passages):
    """Le tri de la cible C : le programme lit, trie et contrôle ; « lecture » lit et contrôle sans trier. Le temps
    du tri seul est estimé par la différence des deux médianes (les autres langages le mesurent eux-mêmes)."""
    lecture = mesurer([commande[0], "lecture", fichier], passages)
    r = mesurer(commande, passages)
    t, l = r["total_s"], lecture["total_s"]["mediane"]
    r["calcul_ms"] = {k: (max((v - l) * 1000, 0.0) if k in ("mediane", "min", "max") else (v * 1000 if k == "ecart_type" else v)) for k, v in t.items()}
    r["calcul_estime"] = True
    r["somme"] = nombre_ecrit(r["sortie"], "somme")
    return r


def banc_fib():
    resultats = {}
    for langage, commande in commandes("fib", FIB_N).items():
        dire(f"  fib({FIB_N}) : {langage}")
        if langage == "Humalis (C)":
            r = calcul_estime(mesurer(commande, 3 if RAPIDE else 7))
            r["valeur"] = float(r["sortie"])
        else:
            r = mesurer(commande, 3 if RAPIDE else 7, "calcul_ms")
            r["valeur"] = champ(r["sortie"], "fib")
        resultats[langage] = r
    if len({r["valeur"] for r in resultats.values()}) != 1:
        raise RuntimeError("fib ne rend pas la même valeur partout")
    return resultats


def banc_calcul(banc, argument):
    """binary-trees et spectral-norm : le résultat écrit doit être le même partout."""
    resultats = {}
    for langage, commande in commandes(banc, argument).items():
        dire(f"  {banc}({argument}) : {langage}")
        if langage == "Humalis (C)":
            r = calcul_estime(mesurer(commande, 3 if RAPIDE else 5))
            r["valeur"] = f"{float(r['sortie']):.9f}" if banc == "spectral" else r["sortie"]
        else:
            r = mesurer(commande, 3 if RAPIDE else 5, "calcul_ms")
            r["valeur"] = re.search(r"resultat=(\S+)", r["sortie"]).group(1)
        resultats[langage] = r
    if len({r["valeur"] for r in resultats.values()}) != 1:
        raise RuntimeError(f"{banc} ne rend pas le même résultat partout : {[(l, r['valeur']) for l, r in resultats.items()]}")
    return resultats


def banc_demarrage():
    """Le temps total d'un programme qui écrit « Bonjour » (sans /usr/bin/time), puis sa mémoire maximale."""
    resultats = {}
    for langage, commande in commandes("bonjour").items():
        dire(f"  démarrage : {langage}")
        lancer_mesure(commande, avec_memoire=False)
        durees = []
        for _ in range(5 if RAPIDE else 30):
            duree, _, texte = lancer_mesure(commande, avec_memoire=False)
            if texte != "Bonjour":
                raise RuntimeError(f"{langage} écrit « {texte} »")
            durees.append(duree)
        _, memoire, _ = lancer_mesure(commande)
        resultats[langage] = {"total_s": resume(durees), "memoire_max_octets": memoire}
        # Contre-mesure : hyperfine, sans interpréteur de commandes (-N), 3 passages à vide puis 30.
        if HYPERFINE:
            export = CONSTRUIT / "hyperfine.json"
            subprocess.run([HYPERFINE, "-N", "--warmup", "3", "--runs", "5" if RAPIDE else "30", "--export-json", export, " ".join(str(c) for c in commande)], capture_output=True, check=True)
            resume_h = json.loads(export.read_text())["results"][0]["summary"]
            h = resume_h["time_wall_clock"]
            resultats[langage]["hyperfine_s"] = {"moyenne": h["mean"], "mediane": h["median"], "ecart_type": h["stddev"], "min": h["min"], "max": h["max"]}
            resultats[langage]["hyperfine_memoire_octets"] = resume_h.get("memory_peak_resident", {}).get("max")
    return resultats


# ─── Le serveur HTTP ─────────────────────────────────────────────────────────

def attendre(adresse, processus, limite=30.0):
    debut = time.perf_counter()
    while time.perf_counter() - debut < limite:
        if processus.poll() is not None:
            raise RuntimeError(f"le serveur s'est arrêté : {processus.stdout.read() if processus.stdout else ''}")
        try:
            with urllib.request.urlopen(adresse, timeout=1) as reponse:
                if reponse.status == 200:
                    return time.perf_counter() - debut, reponse.read().decode()
        except OSError:
            time.sleep(0.01)
    raise RuntimeError(f"{adresse} ne répond pas")


def memoire_arbre(pid):
    """La mémoire d'un serveur et de ses exemplaires (les processus qu'il a lancés)."""
    total = memoire_processus(pid) or 0
    enfants = subprocess.run(["pgrep", "-P", str(pid)], capture_output=True, text=True).stdout.split()
    for enfant in enfants:
        if enfant.isdigit():
            total += memoire_arbre(int(enfant)) or 0
    return total or None


def memoire_processus(pid):
    texte = sortie(["ps", "-o", "rss=", "-p", str(pid)])
    return int(texte) * 1024 if texte.isdigit() else None


def charge(adresse, secondes, connexions=50):
    """La charge : oha (écrit en Rust, léger) s'il est là, sinon autocannon (écrit en JavaScript)."""
    if OHA:
        texte = subprocess.run([OHA, "-z", f"{secondes}s", "-c", str(connexions), "--no-tui", "--output-format", "json", adresse], capture_output=True, text=True, check=True).stdout
        r = json.loads(texte)
        codes = r.get("statusCodeDistribution") or {}
        deux_cents = sum(n for code, n in codes.items() if code.startswith("2"))
        return {
            "outil": "oha",
            "requetes_par_s": r["summary"]["requestsPerSec"],
            "latence_ms": {"moyenne": r["summary"]["average"] * 1000, "p50": r["latencyPercentiles"]["p50"] * 1000, "p99": r["latencyPercentiles"]["p99"] * 1000, "max": r["summary"]["slowest"] * 1000},
            "reponses_2xx": deux_cents,
            "reponses_autres": sum(codes.values()) - deux_cents,
            "codes": codes,
            "erreurs": {k: v for k, v in (r.get("errorDistribution") or {}).items() if k != "aborted due to deadline"},
            "connexions": connexions,
            "secondes": secondes,
        }
    texte = subprocess.run([AUTOCANNON, "-c", str(connexions), "-d", str(secondes), "-j", adresse], capture_output=True, text=True, check=True).stdout
    r = json.loads(texte)
    return {
        "outil": "autocannon",
        "requetes_par_s": r["requests"]["average"],
        "latence_ms": {"moyenne": r["latency"]["average"], "p50": r["latency"]["p50"], "p99": r["latency"]["p99"], "max": r["latency"]["max"]},
        "reponses_2xx": r["2xx"],
        "reponses_autres": r["non2xx"],
        "erreurs": r["errors"],
        "connexions": connexions,
        "secondes": secondes,
    }


def banc_http():
    if not OHA and not AUTOCANNON:
        return {"absent": "ni oha ni autocannon"}
    humalis = CONSTRUIT / "http-humalis"
    secret = secrets.token_hex(32)  # tiré à chaque lancement, jamais écrit sur le disque
    base_sqlite = CONSTRUIT / "http-base.sqlite"
    serveurs = {
        "Humalis (mémoire, limites par défaut)": ([NODE, "--enable-source-maps", "dist/src/demarrer.js"], humalis, {"JWT_SECRET": secret, "NODE_ENV": "production", "HUMALIS_ECOUTE": "127.0.0.1"}),
        "Humalis (mémoire, limite de débit levée)": ([NODE, "--enable-source-maps", "dist/src/demarrer.js"], humalis, {"JWT_SECRET": secret, "NODE_ENV": "production", "HUMALIS_ECOUTE": "127.0.0.1", "HUMALIS_LIMITE_API": "1000000000"}),
        "Humalis (SQLite, limite de débit levée)": ([NODE, "--enable-source-maps", "dist/src/demarrer.js"], humalis, {"JWT_SECRET": secret, "NODE_ENV": "production", "HUMALIS_ECOUTE": "127.0.0.1", "HUMALIS_LIMITE_API": "1000000000", "HUMALIS_BASE": str(base_sqlite)}),
        "JavaScript (Express 5 seul)": ([NODE, ICI / "http/js/express.mjs"], ICI, {"EXPRESS_DE": str(humalis), "NODE_ENV": "production"}),
        # À armes égales : Express 5 avec la même pile de sécurité que le serveur Humalis (pack saas-kit).
        "JavaScript (Express 5 + sécurité saas-kit)": ([NODE, ICI / "http/js/express-securite.mjs"], ICI, {"EXPRESS_DE": str(humalis), "NODE_ENV": "production", "JWT_SECRET": secret}),
        "JavaScript (node:http)": ([NODE, ICI / "http/js/node-http.mjs"], ICI, {}),
        "Python (http.server)": ([PYTHON, ICI / "http/python/serveur.py"], ICI, {}),
    }
    # Plusieurs exemplaires (module cluster) : Go emploie déjà tous les cœurs, Node un seul par processus.
    grappe = [NODE, ICI / "http/js/grappe.mjs"]
    n = str(EXEMPLAIRES)
    serveurs[f"Humalis (mémoire, limite de débit levée) × {n}"] = (grappe + [humalis / "dist/src/demarrer.js", humalis], ICI, {"JWT_SECRET": secret, "NODE_ENV": "production", "HUMALIS_ECOUTE": "127.0.0.1", "HUMALIS_LIMITE_API": "1000000000", "EXEMPLAIRES": n}, 100)
    serveurs[f"JavaScript (Express 5 + sécurité saas-kit) × {n}"] = (grappe + [ICI / "http/js/express-securite.mjs"], ICI, {"EXPRESS_DE": str(humalis), "NODE_ENV": "production", "JWT_SECRET": secret, "EXEMPLAIRES": n}, 100)
    serveurs[f"JavaScript (Express 5 seul) × {n}"] = (grappe + [ICI / "http/js/express.mjs"], ICI, {"EXPRESS_DE": str(humalis), "NODE_ENV": "production", "EXEMPLAIRES": n}, 100)
    serveurs[f"JavaScript (node:http) × {n}"] = (grappe + [ICI / "http/js/node-http.mjs"], ICI, {"EXEMPLAIRES": n}, 100)
    if GO:
        binaire = CONSTRUIT / "go-serveur"
        subprocess.run([GO, "build", "-o", binaire, ICI / "http/go/serveur.go"], check=True, env=ENV_GO)
        serveurs["Go (net/http)"] = ([binaire], ICI, {})
        serveurs["Go (net/http), 100 connexions"] = ([binaire], ICI, {}, 100)
    resultats = {}
    port = 3150
    duree = 5 if RAPIDE else 10
    for nom, (commande, dossier, env, *reste) in serveurs.items():
        connexions = reste[0] if reste else 50
        port += 1
        if base_sqlite.exists():
            base_sqlite.unlink()
        dire(f"  HTTP : {nom}")
        processus = subprocess.Popen([str(c) for c in commande], cwd=dossier, env={**os.environ, **env, "PORT": str(port)}, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
        adresse = f"http://127.0.0.1:{port}/api/messages"
        try:
            demarrage, corps = attendre(adresse, processus)
            memoire_repos = memoire_arbre(processus.pid)
            charge(adresse, 2, connexions)  # mise en route (le JIT de V8, les caches)
            r = charge(adresse, duree, connexions)
            r.update({"demarrage_s": demarrage, "corps": corps, "memoire_repos_octets": memoire_repos, "memoire_apres_charge_octets": memoire_arbre(processus.pid)})
            resultats[nom] = r
        finally:
            processus.send_signal(signal.SIGTERM)
            try:
                processus.wait(timeout=15)
            except subprocess.TimeoutExpired:
                processus.kill()
    return resultats


# ─── Écrire les résultats ────────────────────────────────────────────────────

def nb(valeur, decimales=1):
    """Un nombre à la française : espace entre les milliers, virgule décimale."""
    return f"{valeur:,.{decimales}f}".replace(",", " ").replace(".", ",")


def ms(secondes):
    return nb(secondes * 1000) if secondes is not None else "—"


def mo(octets):
    return nb(octets / 2**20) if octets else "—"


def ecrire_markdown(r):
    lignes = ["# Résultats des bancs", "", f"Mesurés le {r['date']} : {r['machine']['processeur']}, {r['machine']['coeurs']} cœurs, {r['machine']['memoire_go']} Go, {r['machine']['systeme']}.", ""]
    lignes += ["| Outil | Version |", "|---|---|"] + [f"| {k} | {v} |" for k, v in r["versions"].items()] + [""]
    if "compilation" in r:
        lignes += ["## Compilation, taille et lignes de code", "", "| Banc | Langage | Lignes | Compilation (ms) | Produit | Taille (Ko) |", "|---|---|---:|---:|---|---:|"]
        for banc, langages in r["compilation"].items():
            for langage, e in langages.items():
                if e.get("absent"):
                    lignes.append(f"| {banc} | {langage} | {e['lignes']} | absent | — | — |")
                    continue
                total = e["compilation_s"] + e.get("assemblage_s", 0)
                detail = f"{ms(total)} ({ms(e['compilation_s'])} + {ms(e['assemblage_s'])} assemblage)" if "assemblage_s" in e else ms(total)
                if "compilation_cache_s" in e:
                    detail += f" ; cache rempli : {ms(e['compilation_cache_s'])}"
                lignes.append(f"| {banc} | {langage} | {e['lignes']} | {detail} | `{e['produit']}` | {nb(e['octets_produit'] / 1024)} |")
        lignes.append("")
    if "tri" in r:
        for sorte, titre in [("standard", "Tri tout fait du langage"), ("fusion", "Même tri fusion écrit à la main")]:
            lignes += [f"## {titre}", "", "Temps du tri seul (mesuré par le programme ; \\* pour Humalis (C) : temps total moins celui du même programme qui lit sans trier), temps total du processus (lecture du fichier et démarrage compris), mémoire maximale.", ""]
            lignes += ["| Éléments | Langage | Tri (ms, médiane ± écart) | Total (ms, médiane) | Mémoire max (Mo) | Passages |", "|---:|---|---:|---:|---:|---:|"]
            for n, langages in r["tri"][sorte].items():
                for langage, e in sorted(langages.items(), key=lambda x: x[1]["calcul_ms"]["mediane"]):
                    c = e["calcul_ms"]
                    lignes.append(f"| {nb(int(n), 0)} | {langage} | {nb(c['mediane'])}{' *' if e.get('calcul_estime') else ''} ± {nb(c['ecart_type'])} | {ms(e['total_s']['mediane'])} | {mo(e['memoire_max_octets'])} | {c['passages']} |")
            lignes.append("")
    if "fib" in r:
        lignes += [f"## Fibonacci récursif ({r['fib_n']})", "", "| Langage | Calcul (ms, médiane ± écart) | Total (ms) | Mémoire max (Mo) |", "|---|---:|---:|---:|"]
        for langage, e in sorted(r["fib"].items(), key=lambda x: x[1]["calcul_ms"]["mediane"]):
            c = e["calcul_ms"]
            lignes.append(f"| {langage} | {nb(c['mediane'])}{' *' if e.get('calcul_estime') else ''} ± {nb(c['ecart_type'])} | {ms(e['total_s']['mediane'])} | {mo(e['memoire_max_octets'])} |")
        lignes.append("")
    for banc, titre in [("arbres", f"binary-trees ({r.get('arbres_n')})"), ("spectral", f"spectral-norm ({r.get('spectral_n')})")]:
        if banc not in r:
            continue
        lignes += [f"## {titre}", "", "| Langage | Calcul (ms, médiane ± écart) | Total (ms) | Mémoire max (Mo) | Résultat |", "|---|---:|---:|---:|---|"]
        for langage, e in sorted(r[banc].items(), key=lambda x: x[1]["calcul_ms"]["mediane"]):
            c = e["calcul_ms"]
            lignes.append(f"| {langage} | {nb(c['mediane'])}{' *' if e.get('calcul_estime') else ''} ± {nb(c['ecart_type'])} | {ms(e['total_s']['mediane'])} | {mo(e['memoire_max_octets'])} | {e['valeur']} |")
        lignes.append("")
    if any(e.get("calcul_estime") for banc in ("fib", "arbres", "spectral") for e in r.get(banc, {}).values()):
        lignes += ["\\* Humalis (C) écrit seulement son résultat : son calcul est estimé par son temps total moins le démarrage d'un programme C vide produit par Humalis, mesuré de la même façon.", ""]
    if "demarrage" in r:
        lignes += ["## Démarrage (« Bonjour »)", "", "| Langage | Total (ms, médiane ± écart) | Min | Max | hyperfine (ms, médiane ± écart) | Mémoire max (Mo) |", "|---|---:|---:|---:|---:|---:|"]
        for langage, e in sorted(r["demarrage"].items(), key=lambda x: x[1]["total_s"]["mediane"]):
            t = e["total_s"]
            h = e.get("hyperfine_s")
            selon_hyperfine = f"{ms(h['mediane'])} ± {ms(h['ecart_type'])}" if h else "—"
            lignes.append(f"| {langage} | {ms(t['mediane'])} ± {ms(t['ecart_type'])} | {ms(t['min'])} | {ms(t['max'])} | {selon_hyperfine} | {mo(e['memoire_max_octets'])} |")
        lignes.append("")
    if "http" in r and "absent" not in r["http"]:
        outil = next(iter(r["http"].values())).get("outil", "autocannon")
        lignes += [f"## Serveur HTTP (GET /api/messages, 50 connexions, {outil})", "", f"À armes égales : « Express 5 + sécurité saas-kit » a la même pile de sécurité que le serveur Humalis ; « × {EXEMPLAIRES} » : {EXEMPLAIRES} exemplaires (module cluster) et 100 connexions, Go emploie déjà tous les cœurs. La mémoire compte tous les exemplaires.", "", "| Serveur | Requêtes/s | Latence moyenne (ms) | p99 (ms) | Réponses non 2xx | Démarrage (ms) | Mémoire au repos (Mo) | Après la charge (Mo) |", "|---|---:|---:|---:|---:|---:|---:|---:|"]
        for nom, e in sorted(r["http"].items(), key=lambda x: -x[1]["requetes_par_s"]):
            lignes.append(f"| {nom} | {nb(e['requetes_par_s'], 0)} | {nb(e['latence_ms']['moyenne'], 2)} | {nb(e['latence_ms']['p99'], 2)} | {nb(e['reponses_autres'], 0)} | {ms(e['demarrage_s'])} | {mo(e['memoire_repos_octets'])} | {mo(e['memoire_apres_charge_octets'])} |")
        lignes.append("")
    return "\n".join(lignes)


def main():
    CONSTRUIT.mkdir(exist_ok=True)
    RESULTATS.mkdir(exist_ok=True)
    if not NODE or not HUMALIS.exists():
        raise SystemExit("Il faut Node et le compilateur construit (npm run build à la racine du dépôt).")
    resultats = {}
    # Un passage partiel (BANCS_SEUL) complète les résultats déjà écrits au lieu de les remplacer.
    if SEUL and (RESULTATS / "resultats.json").exists():
        resultats = json.loads((RESULTATS / "resultats.json").read_text())
    resultats.update({"date": time.strftime("%Y-%m-%d %H:%M"), "rapide": RAPIDE, "machine": machine(), "versions": versions(), "fib_n": FIB_N, "arbres_n": ARBRES_N, "spectral_n": SPECTRAL_N})
    dire("Compilation…")
    resultats["compilation"] = compiler_tout()
    bancs = [("tri", banc_tri), ("fib", banc_fib), ("arbres", lambda: banc_calcul("arbres", ARBRES_N)), ("spectral", lambda: banc_calcul("spectral", SPECTRAL_N)), ("demarrage", banc_demarrage), ("http", banc_http)]
    for nom, fonction in bancs:
        if SEUL and nom not in SEUL:
            continue
        dire(f"Banc : {nom}…")
        resultats[nom] = fonction()
        (RESULTATS / "resultats.json").write_text(json.dumps(resultats, ensure_ascii=False, indent=2))
    (RESULTATS / "resultats.json").write_text(json.dumps(resultats, ensure_ascii=False, indent=2))
    (RESULTATS / "resultats.md").write_text(ecrire_markdown(resultats) + "\n")
    dire(f"Écrit : {RESULTATS / 'resultats.md'}")


if __name__ == "__main__":
    main()
