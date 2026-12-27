import { beforeAll, describe, expect, it } from 'vitest';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { rapportJson } from '../src/analyse/json';
import { correctionDe } from '../src/analyse/corrections';
import { compiler } from '../src/compilateur';

/**
 * « humalis verifier --json » et « humalis compile --json » (17 novembre 2026) : la forme du rapport, stable, pour les
 * agents d'IA. La sortie standard ne porte que le JSON ; le code de sortie ne change pas.
 */
const dossier = mkdtempSync(join(tmpdir(), 'humalis-json-'));
const fichier = (nom: string, source: string) => {
  const chemin = join(dossier, nom);
  writeFileSync(chemin, source);
  return chemin;
};
// La commande, construite à part (dist n'est pas touché).
const construite = join(dossier, 'humalis');
beforeAll(() => {
  const tsc = spawnSync(process.execPath, ['node_modules/typescript/bin/tsc', '--outDir', construite], { encoding: 'utf8' });
  expect(tsc.status, tsc.stdout + tsc.stderr).toBe(0);
}, 300_000);
const humalis = (...args: string[]) => spawnSync(process.execPath, [join(construite, 'cli.js'), ...args], { encoding: 'utf8' });
const BON = 'page "accueil" :\n    titre "Accueil"\n';
const SERVEUR = (lignes: string) => `serveur "boutique" :\n${lignes}    donnee note :\n        texte : texte\n    route "notes" :\n        tout le monde peut lire note\n        seul admin peut modifier note\n\npage "accueil" :\n    titre "Accueil"\n`;

describe('la traduction en direct', () => {
  const evenements = (f: string) => readFileSync(f, 'utf8').trim().split('\n').map((l) => JSON.parse(l) as Record<string, any>);
  const PAGES = 'utiliser fichier "./direct-b.humalis"\n\npage "accueil" :\n    variable total = 0\n    bouton "Ajouter"\n    quand l\'utilisateur clique sur "Ajouter" :\n        changer total par total + 1\n';

  it('chaque page s’annonce avec la ligne Humalis de son code, dans l’ordre, et le projet reste le même', () => {
    fichier('direct-b.humalis', 'page "seconde" :\n    bouton "Aller"\n    quand l\'utilisateur clique sur "Aller" :\n        rediriger vers "accueil"\n');
    const principal = fichier('direct-a.humalis', PAGES), direct = join(dossier, 'direct.jsonl');
    const avec = humalis('compile', principal, '--cible', 'apple', '--sortie', join(dossier, 'direct-avec'), '--direct', direct);
    expect(avec.status, avec.stderr).toBe(0);
    const e = evenements(direct);
    expect([e[0]!.etape, e.at(-1)!.etape]).toEqual(['debut', 'fini']);
    expect(e[0]!.pages).toEqual(['accueil', 'seconde']);
    expect(e[0]!.sources.map((s: { nom: string }) => s.nom)).toEqual(['direct-a.humalis', 'direct-b.humalis']);
    const fichiers = e.filter((x) => x.etape === 'fichier');
    expect(fichiers.map((f) => f.fichier)).toEqual(['Pages/PageAccueil.swift', 'Pages/PageSeconde.swift']);
    // La ligne du code qui ajoute vient de la ligne 7 du premier fichier ; l'autre, de la ligne 4 du second.
    const [accueil, seconde] = fichiers as [Record<string, any>, Record<string, any>];
    const lignes = accueil.code.split('\n') as string[];
    expect(accueil.lignes).toHaveLength(lignes.length);
    expect(accueil.lignes[lignes.findIndex((l) => /total.*\+/.test(l))]).toBe(7);
    expect(seconde.lignes).toContain(1_000_004);
    expect(e.every((x, i) => i === 0 || x.ms >= e[i - 1]!.ms)).toBe(true);
    const sans = humalis('compile', principal, '--cible', 'apple', '--sortie', join(dossier, 'direct-sans'));
    expect(sans.status, sans.stderr).toBe(0);
    const page = (d: string) => readFileSync(join(dossier, d, readdirSync(join(dossier, d)).find((f) => existsSync(join(dossier, d, f, 'Pages')))!, 'Pages/PageAccueil.swift'), 'utf8');
    expect(page('direct-avec')).toBe(page('direct-sans'));
  });

  it('un brouillon retiré ne s’annonce pas : ce qui est annoncé est ce qui est écrit', () => {
    fichier('direct.css', '.tuile { color: #112233 }\n');
    const legende = 'composant "Legende" :\n    parametre nom\n    texte nom avec style "tuile"\n\n', dessinee = 'page "accueil" dessinee pour 1440 par 900 :\n    titre "Accueil"\n    Legende avec nom "Une"\n';
    // Appelée par une page dessinée seulement, puis aussi par une page ordinaire : là, la vue ordinaire reste.
    for (const [nom, suite, gardee] of [['seule', '', false], ['deux', '\npage "fiche" :\n    titre "Fiche"\n    Legende avec nom "Deux"\n', true]] as const) {
      const principal = fichier(`direct-${nom}.humalis`, `utiliser style "./direct.css"\n\n${legende}${dessinee}${suite}`), direct = join(dossier, `${nom}.jsonl`), sortie = join(dossier, `sortie-${nom}`);
      const r = humalis('compile', principal, '--cible', 'apple', '--sortie', sortie, '--direct', direct);
      expect(r.status, r.stderr).toBe(0);
      const app = join(sortie, readdirSync(sortie).find((f) => existsSync(join(sortie, f, 'Pages')))!);
      const ecrits = ['Composants', 'Pages'].filter((d) => existsSync(join(app, d))).flatMap((d) => readdirSync(join(app, d)).map((f) => `${d}/${f}`)).sort();
      expect(evenements(direct).filter((e) => e.etape === 'fichier').map((e) => e.fichier).sort()).toEqual(ecrits);
      expect(ecrits.includes('Composants/ComposantLegende.swift')).toBe(gardee);
    }
  });

  it('« --direct » sans fichier se dit, et rien n’est écrit', () => {
    const principal = fichier('direct-d.humalis', BON), sortie = join(dossier, 'direct-d');
    for (const suite of [['--direct'], ['--direct', '--mesurer']]) {
      const r = humalis('compile', principal, '--cible', 'apple', '--sortie', sortie, ...suite);
      expect(r.status).toBe(2);
      expect(r.stderr).toContain('--direct attend un fichier');
    }
    expect(existsSync(sortie)).toBe(false);
  });

  it('un fichier qui n’est pas un direct n’est pas remplacé', () => {
    const principal = fichier('direct-c.humalis', BON), notes = fichier('notes.txt', 'mes notes');
    const r = humalis('compile', principal, '--cible', 'apple', '--sortie', join(dossier, 'direct-c'), '--direct', notes);
    expect(r.status).toBe(2);
    expect(r.stderr).toContain("n'a pas été remplacé");
    expect(readFileSync(notes, 'utf8')).toBe('mes notes');
  });
});

describe('le rapport JSON', () => {
  it('un programme juste : ok, aucun diagnostic, code de sortie 0, rien d’autre sur la sortie standard', () => {
    const r = humalis('verifier', fichier('bon.humalis', BON), '--json');
    expect(r.status).toBe(0);
    expect(JSON.parse(r.stdout)).toEqual({ version: 1, fichier: 'bon.humalis', ok: true, diagnostics: [] });
  });

  it('une erreur : chaque clé, son type ; le code de sortie reste 1', () => {
    const r = humalis('verifier', fichier('faux.humalis', 'page "accueil" :\n    titre "Accueil\n'), '--json');
    expect(r.status).toBe(1);
    const rapport = JSON.parse(r.stdout);
    expect(rapport).toMatchObject({ version: 1, fichier: 'faux.humalis', ok: false });
    expect(rapport.diagnostics).toHaveLength(1);
    const [d] = rapport.diagnostics;
    expect(Object.keys(d).sort()).toEqual(['code', 'colonne', 'fichier', 'gravite', 'ligne', 'message']);
    expect(d).toMatchObject({ fichier: 'faux.humalis', ligne: 2, gravite: 'erreur' });
    expect(d.code).toMatch(/^HUM-\d{4}$/);
    expect(typeof d.colonne).toBe('number');
    expect(d.message).toContain('guillemet');
    // Sans --json, la sortie texte ne change pas, et rien ne part sur la sortie standard.
    const texte = humalis('verifier', join(dossier, 'faux.humalis'));
    expect(texte.status).toBe(1);
    expect(texte.stdout).toBe('');
    expect(texte.stderr).toContain('Erreur, ligne 2 :');
  });

  it('un nom mal écrit : la correction, et la colonne inconnue vaut null', () => {
    const r = humalis('verifier', fichier('nom.humalis', 'page "accueil" :\n    variable prix = 3\n    titre "Prix"\n    texte "{prx}"\n'), '--json');
    const d = JSON.parse(r.stdout).diagnostics.find((x: { gravite: string }) => x.gravite === 'erreur');
    expect(d.colonne).toBeNull();
    expect(d.correction).toEqual({ remplace: 'prx', par: 'prix' });
  });

  it('une ancienne forme : un avertissement, sa correction, et ok reste vrai', () => {
    const r = humalis('compile', fichier('ancien.humalis', SERVEUR('    ia par anthropic\n    connecte peut demander a ia\n')), '--cible', 'serveur', '--sortie', join(dossier, 'sortie'), '--json');
    expect(r.status).toBe(0);
    const rapport = JSON.parse(r.stdout);
    expect(rapport.ok).toBe(true);
    expect(rapport.diagnostics[0]).toMatchObject({ gravite: 'avertissement', correction: { remplace: 'ia par anthropic', par: 'ia' } });
    expect(r.stderr).toContain('Serveur écrit dans');
  });

  it('« ok » suit le code de sortie, « --exigeant » compris (il durcit les avertissements de qualité)', () => {
    for (const chemin of ['bon.humalis', 'faux.humalis', 'ancien.humalis']) {
      const r = humalis('verifier', join(dossier, chemin), '--exigeant', '--json');
      expect(JSON.parse(r.stdout).ok, chemin).toBe(r.status === 0);
    }
  }, 30_000); // trois lancements de la commande : 30 s sous une forte charge
});

describe('les messages de la commande et la publication', () => {
  it('un fichier introuvable : un diagnostic du rapport, avec sa ligne et son code ; le texte ne change pas', () => {
    const chemin = fichier('style.humalis', 'utiliser style "./absent.css"\n\npage "accueil" :\n    titre "Accueil"\n');
    const r = humalis('compile', chemin, '--cible', 'web', '--sortie', join(dossier, 'web'), '--json');
    expect(r.status).toBe(1);
    const d = JSON.parse(r.stdout).diagnostics.find((x: { message: string }) => x.message.includes('absent.css'));
    expect(d).toMatchObject({ fichier: 'style.humalis', ligne: 1, gravite: 'erreur', code: 'HUM-0764' });
    const texte = humalis('compile', chemin, '--cible', 'web', '--sortie', join(dossier, 'web'));
    expect(texte.stdout).toBe('');
    expect(texte.stderr).toContain('Erreur, ligne 1 : le fichier de style « ./absent.css » est introuvable');
  });

  it('un avertissement de publication devient une erreur avec --exigeant', () => {
    const site = fichier('site.humalis', 'site :\n    nom "Le Fleuve"\n    logo "./logo.svg"\n\npage "accueil" :\n    titre "Le Fleuve"\n    texte "Court."\n');
    const doux = JSON.parse(humalis('verifier', site, '--json').stdout);
    expect(doux.ok).toBe(true);
    expect(doux.diagnostics[0]).toMatchObject({ gravite: 'avertissement', code: expect.stringMatching(/^HUM-/) });
    const r = humalis('verifier', site, '--exigeant', '--json');
    expect(r.status).toBe(1);
    expect(JSON.parse(r.stdout).diagnostics[0].gravite).toBe('erreur');
  });
});

describe('les corrections : seulement quand elles sont sûres', () => {
  it('l’indentation : un espace de trop ou de moins ; à deux espaces près, rien', () => {
    expect(correctionDe('indentation incohérente : 3 espaces trouvés, un multiple de 4 est attendu')).toEqual({ remplace: '   ', par: '    ' });
    expect(correctionDe('indentation incohérente : 5 espaces trouvés, un multiple de 4 est attendu')).toEqual({ remplace: '     ', par: '    ' });
    expect(correctionDe('indentation incohérente : 6 espaces trouvés, un multiple de 4 est attendu')).toBeUndefined();
    expect(correctionDe('tabulation interdite : utilisez 4 espaces par niveau')).toEqual({ remplace: '\t', par: '    ' });
  });

  it('un message sans correction connue n’en a pas', () => {
    const { diagnostics } = compiler('page "accueil" :\n    bouton "Ok"\n    quand l\'utilisateur clique sur "Ok" :\n        afficher "x"\n    titre 3 + "a"\n');
    for (const d of rapportJson(diagnostics, 'a.humalis').diagnostics) if (!/Peut-être/.test(d.message)) expect(d.correction).toBeUndefined();
    expect(correctionDe('le texte utilise {prix *}, que Humalis ne sait pas lire')).toBeUndefined();
  });

  it('une suggestion que proposerNom n’a pas faite n’est pas une correction', () => {
    expect(correctionDe('« inconnu » n’existe pas. Peut-être « ailleurs » ?')).toBeUndefined();
  });
});

process.on('exit', () => rmSync(dossier, { recursive: true, force: true }));
