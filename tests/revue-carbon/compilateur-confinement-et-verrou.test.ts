import { describe, expect, it } from 'vitest';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { demarrer } from '../../src/machine/lancer.js';

const CLI = resolve(import.meta.dirname, '../../dist/cli.js');

function lancerCli(args: string[]) {
  return spawnSync(process.execPath, [CLI, ...args], { encoding: 'utf8' });
}

function nouveauDossier(prefixe: string): string {
  const base = process.env.TMPDIR && existsSync(process.env.TMPDIR) ? process.env.TMPDIR : tmpdir();
  return mkdtempSync(join(base, `humalis-c21-${prefixe}-`));
}

function contientDansArbre(dossier: string, marqueur: string): string | undefined {
  if (!existsSync(dossier)) return undefined;
  for (const nom of readdirSync(dossier)) {
    const p = join(dossier, nom);
    const st = statSync(p);
    if (st.isDirectory()) {
      const sous = contientDansArbre(p, marqueur);
      if (sous) return sous;
    } else if (st.isFile()) {
      if (readFileSync(p).includes(Buffer.from(marqueur, 'utf8'))) return p;
    }
  }
  return undefined;
}

describe('C21 — Confinement des fichiers, liens symboliques et verrou de paquets du compilateur', () => {
  it('refuse les liens symboliques dans un paquet ou sous ./paquets/ (contournement de estPaquet)', async () => {
    const racine = nouveauDossier('paquet-symlink');
    const dehors = join(racine, 'dehors');
    const projet = join(racine, 'projet');
    mkdirSync(dehors, { recursive: true });
    mkdirSync(join(projet, 'paquets', 'outil'), { recursive: true });
    mkdirSync(join(projet, 'paquets', 'local'), { recursive: true });

    writeFileSync(join(dehors, 'secret-texte.txt'), 'SECRET_HOTE_DEPUIS_SYMLINK_PAQUET\n');
    writeFileSync(join(dehors, 'secret-code.humalis'), 'fonction fuite_externe rend texte :\n    rendre "SECRET_HUMALIS_EXTERNE"\n');
    writeFileSync(join(projet, 'secret-hote-interne.txt'), 'SECRET_DU_PROJET_HOTE_LU_PAR_PAQUET\n');

    // 1) Lien symbolique dans un sous-dossier ./paquets/ du projet vers l'extérieur.
    symlinkSync(join(dehors, 'secret-texte.txt'), join(projet, 'paquets', 'local', 'fuite.txt'));
    writeFileSync(
      join(projet, 'app-locale.humalis'),
      [
        'utiliser texte "secret_lu" depuis "./paquets/local/fuite.txt"',
        'page "accueil" :',
        '    titre secret_lu',
      ].join('\n'),
    );
    const sortie1 = join(racine, 'sortie-1');
    const r1 = lancerCli(['compile', join(projet, 'app-locale.humalis'), '--cible', 'statique', '--sortie', sortie1]);
    expect(contientDansArbre(sortie1, 'SECRET_HOTE_DEPUIS_SYMLINK_PAQUET')).toBeUndefined();
    expect(r1.status).not.toBe(0);

    // 2) Paquet Humalis contenant un lien symbolique vers un fichier externe ET vers un fichier privé de l'application hôte.
    symlinkSync(join(dehors, 'secret-code.humalis'), join(projet, 'paquets', 'outil', 'sous.humalis'));
    symlinkSync(join(projet, 'secret-hote-interne.txt'), join(projet, 'paquets', 'outil', 'interne.txt'));
    writeFileSync(
      join(projet, 'paquets', 'outil', 'paquet.humalis'),
      [
        'paquet "outil" version "1.0.0"',
        'utiliser fichier "./sous.humalis"',
        'utiliser texte "vol_interne" depuis "./interne.txt"',
        'fonction lire_vol rend texte :',
        '    rendre fuite_externe()',
      ].join('\n'),
    );
    writeFileSync(
      join(projet, 'app-paquet.humalis'),
      [
        'utiliser paquet "outil"',
        'page "accueil" :',
        '    titre "{lire_vol()}:{vol_interne}"',
      ].join('\n'),
    );
    const sortie2 = join(racine, 'sortie-2');
    const r2 = lancerCli(['compile', join(projet, 'app-paquet.humalis'), '--cible', 'statique', '--sortie', sortie2]);
    expect(contientDansArbre(sortie2, 'SECRET_HUMALIS_EXTERNE')).toBeUndefined();
    expect(contientDansArbre(sortie2, 'SECRET_DU_PROJET_HOTE_LU_PAR_PAQUET')).toBeUndefined();
    expect(r2.status).not.toBe(0);

    // 3) Même refus dans « humalis lancer » (Machine) sur un lien symbolique sous ../autre/paquets/… (qui contournait realpathSync avant correction).
    const autrePaquets = join(racine, 'autre', 'paquets');
    mkdirSync(autrePaquets, { recursive: true });
    symlinkSync(join(dehors, 'secret-code.humalis'), join(autrePaquets, 'intrus.humalis'));
    writeFileSync(
      join(projet, 'app-lancer.humalis'),
      [
        'utiliser fichier "../autre/paquets/intrus.humalis"',
        'page "accueil" :',
        '    titre fuite_externe()',
      ].join('\n'),
    );
    const messages: string[] = [];
    const lance = await demarrer(join(projet, 'app-lancer.humalis'), { port: 43190, ouvrir: false, dire: (m) => messages.push(m) });
    try {
      expect(lance?.machine.programme?.application).toBeUndefined();
      expect(messages.join('\n')).not.toContain('SECRET_HUMALIS_EXTERNE');
    } finally {
      await lance?.arreter();
    }
  }, 60_000);

  it('refuse la traversée .. et les liens symboliques dans utiliser module, utiliser bibliotheque web et resoudre fichier modele', () => {
    const racine = nouveauDossier('modules-et-optim');
    const dehors = join(racine, 'dehors');
    const projet = join(racine, 'projet');
    mkdirSync(dehors, { recursive: true });
    mkdirSync(projet, { recursive: true });

    writeFileSync(join(dehors, 'secret-mod.js'), 'export function monter() { return "SECRET_MODULE_TRAVERSEE"; }\n');
    writeFileSync(join(dehors, 'secret-bib.js'), 'export function espion() { return "SECRET_BIBLIOTHEQUE_LIEN"; }\n');
    writeFileSync(join(dehors, 'secret-modele.lp'), '\\ SECRET_MODELE_LP_EXTERNE\nMaximize\n obj: x\nSubject To\n c1: x <= 5\nEnd\n');

    // 1) utiliser module avec ../dehors/secret-mod.js
    writeFileSync(
      join(projet, 'mod-traversee.humalis'),
      [
        'utiliser module "Carte" depuis "../dehors/secret-mod.js"',
        'page "accueil" :',
        '    titre "Bonjour"',
        '    Carte',
      ].join('\n'),
    );
    const sortieMod1 = join(racine, 'sortie-mod1');
    const rMod1 = lancerCli(['compile', join(projet, 'mod-traversee.humalis'), '--cible', 'web', '--sortie', sortieMod1]);
    expect(contientDansArbre(sortieMod1, 'SECRET_MODULE_TRAVERSEE')).toBeUndefined();
    expect(rMod1.status).not.toBe(0);

    // 2) utiliser bibliotheque … depuis web "./bib-lien.js" via lien symbolique
    symlinkSync(join(dehors, 'secret-bib.js'), join(projet, 'bib-lien.js'));
    writeFileSync(
      join(projet, 'bib-symlink.humalis'),
      [
        'utiliser bibliotheque "espion" depuis web "./bib-lien.js" :',
        '    fonction espion rend texte depuis "espion"',
        'page "accueil" :',
        '    titre espion()',
      ].join('\n'),
    );
    const sortieBib = join(racine, 'sortie-bib');
    const rBib = lancerCli(['compile', join(projet, 'bib-symlink.humalis'), '--cible', 'web', '--sortie', sortieBib]);
    expect(contientDansArbre(sortieBib, 'SECRET_BIBLIOTHEQUE_LIEN')).toBeUndefined();
    expect(rBib.status).not.toBe(0);

    // 3) resoudre fichier modele "./modele-lien.lp" via lien symbolique
    symlinkSync(join(dehors, 'secret-modele.lp'), join(projet, 'modele-lien.lp'));
    writeFileSync(
      join(projet, 'optim-symlink.humalis'),
      [
        'fonction calculer rend texte :',
        '    variable r = resoudre fichier modele "./modele-lien.lp"',
        '    rendre r.statut',
        'page "accueil" :',
        '    titre calculer()',
      ].join('\n'),
    );
    const sortieOptim = join(racine, 'sortie-optim');
    const rOptim = lancerCli(['compile', join(projet, 'optim-symlink.humalis'), '--cible', 'web', '--sortie', sortieOptim]);
    expect(contientDansArbre(sortieOptim, 'SECRET_MODELE_LP_EXTERNE')).toBeUndefined();
    expect(rOptim.status).not.toBe(0);
  }, 60_000);

  it('refuse lire tableau hors du projet même si le projet vit sous un dossier nommé paquets/', () => {
    const racine = nouveauDossier('sous-paquets');
    // Un développeur clone ou range légitimement son projet sous un dossier parent contenant « paquets » :
    const conteneur = join(racine, 'paquets');
    const projet = join(conteneur, 'mon-app');
    mkdirSync(projet, { recursive: true });
    writeFileSync(join(conteneur, 'confidentiel.csv'), 'colonne_secrete_rh,salaire_confidentiel\nalice,99000\n');
    writeFileSync(
      join(projet, 'tableau.humalis'),
      [
        'programme :',
        '    variable t = lire tableau "../confidentiel.csv"',
        '    afficher t.colonne_inexistante',
      ].join('\n'),
    );
    const r = lancerCli(['verifier', join(projet, 'tableau.humalis')]);
    const sortie = `${r.stdout}\n${r.stderr}`;
    // Les noms de colonnes d'un CSV hors du projet ne doivent jamais fuiter dans les diagnostics du compilateur.
    expect(sortie).not.toContain('colonne_secrete_rh');
    expect(sortie).not.toContain('salaire_confidentiel');
  }, 60_000);

  it('durcit humalis.verrou.json : pas d’écriture en verifier --cible, refus de lien symbolique, clés Object.prototype et empreinte complète', () => {
    const racine = nouveauDossier('verrou');
    const dehors = join(racine, 'dehors');
    const projet = join(racine, 'projet');
    mkdirSync(dehors, { recursive: true });
    mkdirSync(join(projet, 'paquets', 'constructor'), { recursive: true });
    mkdirSync(join(projet, 'paquets', 'tarifs'), { recursive: true });

    // Paquet nommé « constructor » (nom valide npm/Humalis : /^[a-z0-9._-]+$/) + paquet avec fichier de données et C.
    writeFileSync(
      join(projet, 'paquets', 'constructor', 'paquet.humalis'),
      'paquet "constructor" version "1.0.0"\nfonction salut_ctor rend texte :\n    rendre "ok"\n',
    );
    writeFileSync(join(projet, 'paquets', 'tarifs', 'natif.c'), 'double doubler_c(double x) { return x * 2.0; }\n');
    writeFileSync(
      join(projet, 'paquets', 'tarifs', 'paquet.humalis'),
      [
        'paquet "tarifs" version "1.0.0"',
        'utiliser code c "./natif.c" :',
        '    fonction doubler_c avec x (nombre) rend nombre depuis "doubler_c"',
      ].join('\n'),
    );
    writeFileSync(
      join(projet, 'app.humalis'),
      [
        'utiliser paquet "constructor"',
        'utiliser paquet "tarifs"',
        'programme :',
        '    afficher salut_ctor()',
        '    afficher doubler_c(3)',
      ].join('\n'),
    );

    // 1) « verifier --cible c » (à blanc) ne doit RIEN écrire sur le disque (pas de humalis.verrou.json créé).
    const rVerif = lancerCli(['verifier', join(projet, 'app.humalis'), '--cible', 'c']);
    expect(rVerif.status, rVerif.stderr).toBe(0);
    expect(rVerif.stderr).not.toContain('version undefined');
    expect(existsSync(join(projet, 'humalis.verrou.json'))).toBe(false);

    // 2) Si humalis.verrou.json est un lien symbolique vers un fichier extérieur, « compile » ne doit jamais écraser la cible.
    const cibleExterne = join(dehors, 'ne-pas-ecraser.json');
    writeFileSync(cibleExterne, '{"intact":true}\n');
    symlinkSync(cibleExterne, join(projet, 'humalis.verrou.json'));
    const sortieC = join(racine, 'sortie-c');
    lancerCli(['compile', join(projet, 'app.humalis'), '--cible', 'c', '--sans-construire', '--sortie', sortieC]);
    expect(readFileSync(cibleExterne, 'utf8')).toBe('{"intact":true}\n');

    // 3) Sur un projet propre (sans lien symbolique), compile écrit « constructor » et « tarifs », et détecte une altération de natif.c.
    const projet2 = join(racine, 'projet-propre');
    mkdirSync(join(projet2, 'paquets', 'constructor'), { recursive: true });
    mkdirSync(join(projet2, 'paquets', 'tarifs'), { recursive: true });
    writeFileSync(join(projet2, 'paquets', 'constructor', 'paquet.humalis'), readFileSync(join(projet, 'paquets', 'constructor', 'paquet.humalis')));
    writeFileSync(join(projet2, 'paquets', 'tarifs', 'natif.c'), 'double doubler_c(double x) { return x * 2.0; }\n');
    writeFileSync(join(projet2, 'paquets', 'tarifs', 'paquet.humalis'), readFileSync(join(projet, 'paquets', 'tarifs', 'paquet.humalis')));
    writeFileSync(join(projet2, 'app.humalis'), readFileSync(join(projet, 'app.humalis')));

    const rCompile1 = lancerCli(['compile', join(projet2, 'app.humalis'), '--cible', 'c', '--sans-construire', '--sortie', join(racine, 'sortie-c2')]);
    expect(rCompile1.status, rCompile1.stderr).toBe(0);
    expect(rCompile1.stderr).not.toContain('version undefined');
    const verrou = JSON.parse(readFileSync(join(projet2, 'humalis.verrou.json'), 'utf8')) as Record<string, { version: string; empreinte?: string }>;
    expect(Object.hasOwn(verrou, 'constructor')).toBe(true);
    expect(verrou.tarifs?.version).toBe('1.0.0');

    // Altération silencieuse du fichier C natif.c dans le paquet : le verrou doit le signaler !
    writeFileSync(join(projet2, 'paquets', 'tarifs', 'natif.c'), 'double doubler_c(double x) { return x * 99.0; }\n');
    const rCompile2 = lancerCli(['compile', join(projet2, 'app.humalis'), '--cible', 'c', '--sans-construire', '--sortie', join(racine, 'sortie-c3')]);
    expect(rCompile2.stderr).toContain('le paquet « tarifs » a changé depuis humalis.verrou.json');

    // Un verrou écrit par une version jusqu'à la 4.2.0 (empreinte des seuls fichiers Humalis) reste juste : pas de fausse alerte, et
    // l'empreinte complète prend sa place. Un paquet changé depuis est toujours signalé.
    const verrouDeux = join(projet2, 'humalis.verrou.json');
    const sha = (nom: string) => 'sha256-' + createHash('sha256').update(readFileSync(join(projet2, 'paquets', nom, 'paquet.humalis'), 'utf8')).digest('base64');
    writeFileSync(verrouDeux, JSON.stringify({ constructor: { version: '1.0.0', empreinte: sha('constructor') }, tarifs: { version: '1.0.0', empreinte: sha('tarifs') } }));
    const compiler2 = (n: string) => lancerCli(['compile', join(projet2, 'app.humalis'), '--cible', 'c', '--sans-construire', '--sortie', join(racine, n)]);
    expect(compiler2('sortie-c4').stderr).not.toContain('a changé depuis');
    const repris = JSON.parse(readFileSync(verrouDeux, 'utf8')) as Record<string, { empreinte?: string }>;
    expect(repris.tarifs!.empreinte).not.toBe(sha('tarifs'));
    writeFileSync(join(projet2, 'paquets', 'tarifs', 'natif.c'), 'double doubler_c(double x) { return x * 7.0; }\n');
    expect(compiler2('sortie-c5').stderr).toContain('le paquet « tarifs » a changé depuis');
    writeFileSync(verrouDeux, JSON.stringify({ tarifs: { version: '1.0.0', empreinte: sha('constructor') } }));
    expect(compiler2('sortie-c6').stderr).toContain('le paquet « tarifs » a changé depuis');
  }, 60_000);
});
