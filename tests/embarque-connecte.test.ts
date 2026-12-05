import { describe, it, expect } from 'vitest';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync, existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { compiler } from '../src/compilateur.js';
import { genererMicrologiciel, verifierPourCarte } from '../src/cibles/carte/projet.js';
import { avecReperes, appliquerLignesHumalis } from '../src/cibles/lignes-humalis.js';
import { programme } from './analyse/aide.js';
import { dossierDEssai } from './aide-installation.js';
import { creerClesDeSignature, signerMicrologiciel, signerMicrologicielHybride } from '../src/embarque/signature.js';
import { generateKeyPairSync } from 'node:crypto';

// Le niveau 3 de l'embarqué (validé par le responsable le 1er déc. 2026) : le Wi-Fi, la messagerie (MQTT), le Bluetooth, les
// variables mémorisées dans la flash, le sommeil profond et les variables gardées pendant le sommeil.

const ccPresent = spawnSync(process.env.CC || 'cc', ['--version'], { encoding: 'utf8' }).status === 0;
const racine = dossierDEssai('embarque-connecte');
mkdirSync(racine, { recursive: true });
const e = ' ';
const premiereErreur = (source: string) => compiler(source).diagnostics.filter((d) => d.gravite === 'erreur').map((d) => `${d.ligne} : ${d.message}`)[0] ?? '';

function simuler(source: string, scenario: string) {
  const r = compiler(source);
  expect(r.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => `${d.ligne} : ${d.message}`)).toEqual([]);
  expect(verifierPourCarte(r.application!, 'm.humalis')).toEqual([]);
  const dossier = mkdtempSync(join(racine, 'sim-'));
  const produits = avecReperes(() => genererMicrologiciel(r.application!, { nom: 'm', source: 'm.humalis', simulee: true }));
  for (const [chemin, contenu] of appliquerLignesHumalis(produits, { fichiers: ['m.humalis'], versLesSources: '..', dossierAbsolu: dossier, lire: () => source })) {
    mkdirSync(join(dossier, chemin, '..'), { recursive: true });
    writeFileSync(join(dossier, chemin), contenu);
  }
  // La mise à jour hybride : la vérification ML-DSA-65 (mldsa-native) entre dans la carte simulée, comme dans la vraie.
  const maj = produits.has('hm-mldsa.c') ? ['-DHC_AVEC_OTA', '-I.', 'hm-mldsa.c'] : [];
  const cc = spawnSync(process.env.CC || 'cc', ['-O1', '-g', '-std=c11', '-pthread', '-Wall', '-Wextra', '-DH_CARTE', '-DH_CARTE_SIMULEE', '-o', 'micrologiciel', 'programme.c', 'humalis.c', 'carte-simulee.c', ...maj, '-lm'], { cwd: dossier, encoding: 'utf8' });
  expect(cc.stderr).not.toMatch(/warning|error/);
  writeFileSync(join(dossier, 'scenario.txt'), scenario);
  return spawnSync(join(dossier, 'micrologiciel'), ['scenario.txt'], { cwd: dossier, encoding: 'utf8', timeout: 30_000 });
}

const STATION = [
  'branchements :',
  '>led sur la broche 2 en sortie',
  '>bouton sur la broche 0 en entree, tiree vers le haut',
  '',
  'variable reseau = "Atelier" avec memorisee en secret',
  'variable cle_reseau = "" avec memorisee en secret',
  'variable intervalle = 30 avec memorisee',
  'variable temperature = 21,5',
  'variable reveils = 0 gardee pendant le sommeil',
  '',
  'messagerie "mqtts://messages.exemple:8883" :',
  '>quand un message arrive sur "station/commandes" :',
  '>>afficher "commande : {message}"',
  '>>si message est egal a "dors" :',
  '>>>dormir 2 secondes',
  '',
  'bluetooth "Station" :',
  '>service "181A" :',
  '>>caracteristique temperature "2A6E" en lecture et en notification',
  '>>caracteristique intervalle "2A21" en lecture et en ecriture',
  '>>caracteristique reseau "FF01" en ecriture',
  '',
  'quand le wifi se coupe :',
  '>eteindre led',
  '',
  'quand le wifi revient :',
  '>allumer led',
  '',
  'tache mesure toutes les 1 seconde :',
  '>publier temperature sur "station/mesures"',
  '>notifier temperature',
  '',
  'micrologiciel pour "esp32-s3" :',
  '>changer reveils par reveils + 1',
  '>afficher "réveil n° {reveils}, intervalle {intervalle} s, réseau {reseau}"',
  '>se connecter au wifi reseau avec cle_reseau',
];

describe('le niveau 3 : les règles', () => {
  it('un micrologiciel connecté se lit, s’analyse et donne sa RI', () => {
    const r = compiler(programme(...STATION));
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => `${d.ligne} : ${d.message}`)).toEqual([]);
    const m = r.application!.micrologiciel!;
    expect(m.messagerie!.abonnements.map((a) => a.sujet)).toEqual(['station/commandes']);
    expect(m.bluetooth!.services[0]!.caracteristiques.map((c) => [c.variable, c.uuid, c.lecture, c.ecriture, c.notification])).toEqual([
      ['temperature', '2A6E', true, false, true],
      ['intervalle', '2A21', true, true, false],
      ['reseau', 'FF01', false, true, false],
    ]);
    expect(m.variables.filter((v) => v.memorisee).map((v) => [v.nom, v.sorte, v.secret ?? false])).toEqual([['reseau', 'texte', true], ['cle_reseau', 'texte', true], ['intervalle', 'nombre', false]]);
    expect(m.variables.find((v) => v.nom === 'reveils')!.gardee).toBe(true);
    expect(m.evenements.map((x) => x.genre)).toEqual(['wifi', 'wifi']);
  });

  it('les actions connectées ont ce qu’il leur faut', () => {
    const sans = (l: string) => programme('branchements :', '>led sur la broche 2 en sortie', '>bouton sur la broche 0 en entree', '>sonde sur la broche 4 en analogique', '', 'variable t = 0', '', 'tache t1 :', `>${l}`, '', 'micrologiciel pour "esp32-s3" :', '>allumer led');
    expect(premiereErreur(sans('publier t sur "a/b"'))).toContain('« publier » envoie à la messagerie : déclarez-la');
    expect(premiereErreur(sans('notifier t'))).toContain('« notifier t » prévient le téléphone qui écoute une caractéristique Bluetooth');
    expect(premiereErreur(sans('dormir 10 metres'))).toContain('« dormir » attend une durée écrite avec son unité');
    expect(premiereErreur(sans('dormir jusqu\'a ce que led descende'))).toContain('la carte se réveille par une entrée ; « led » est une sortie');
    expect(premiereErreur(sans('se connecter au wifi 3 avec "x"'))).toContain('le nom du réseau Wi-Fi est un texte');
    expect(premiereErreur(programme('branchements :', '>led sur la broche 2 en sortie', '', 'variable compte = 0 avec partagee', '', 'micrologiciel pour "esp32-s3" :', '>allumer led'))).toContain('une variable de la carte n\'est pas partagée entre des pages');
    expect(premiereErreur(programme('branchements :', '>led sur la broche 2 en sortie', '', 'messagerie "http://x" :', '>quand un message arrive sur "a" :', '>>allumer led', '', 'micrologiciel pour "esp32-s3" :', '>allumer led'))).toContain('commence par mqtt:// ou mqtts://');
    expect(premiereErreur(programme('branchements :', '>led sur la broche 2 en sortie', '', 'bluetooth "B" :', '>service "181A" :', '>>caracteristique inconnue "2A6E" en lecture', '', 'micrologiciel pour "esp32-s3" :', '>allumer led'))).toContain('la caractéristique « inconnue » montre une variable de la carte');
    expect(premiereErreur(programme('branchements :', '>led sur la broche 2 en sortie', '', 'quand led monte :', '>publier 1 sur "a"', '', 'micrologiciel pour "esp32-s3" :', '>allumer led'))).toBeTruthy();
  });
});

describe.skipIf(!ccPresent)('le niveau 3 sur la carte simulée', { timeout: 60_000 }, () => {
  it('Wi-Fi, messagerie, Bluetooth, flash, sommeil profond et réveil', () => {
    const r = simuler(
      programme(...STATION),
      [
        '500 ms : bluetooth ecrit intervalle = 45',
        '1500 ms : wifi se coupe',
        '1800 ms : wifi revient',
        '2200 ms : messagerie station/commandes recoit "bonjour"',
        '2500 ms : messagerie station/commandes recoit "dors"',
        'fin a 6 secondes',
        '',
      ].join('\n'),
    );
    expect(r.stderr).toBe('');
    // Un nombre publié part avec un point (21.5) : d'autres programmes le lisent.
    const mesure = (t: number) => [`[${t} ms] messagerie → station/mesures : 21.5`, `[${t} ms] bluetooth → temperature : 66 08`];
    expect(r.stdout).toBe(
      [
        '[0 ms] bluetooth : « Station » visible',
        '[0 ms] réveil n° 1, intervalle 30 s, réseau Atelier',
        '[0 ms] wifi : connecté à « Atelier »',
        '[0 ms] messagerie : connectée à mqtts://messages.exemple:8883',
        ...mesure(0),
        '[500 ms] bluetooth ← intervalle',
        ...mesure(1000),
        '[1500 ms] wifi : coupé (« Atelier »)',
        '[1500 ms] led : bas',
        '[1800 ms] wifi : revenu (« Atelier »)',
        '[1800 ms] messagerie : connectée à mqtts://messages.exemple:8883',
        '[1800 ms] led : haut',
        ...mesure(2000),
        '[2200 ms] messagerie ← station/commandes : bonjour',
        '[2200 ms] commande : bonjour',
        '[2500 ms] messagerie ← station/commandes : dors',
        '[2500 ms] commande : dors',
        '[2500 ms] la carte dort 2000 ms',
        '[4500 ms] réveil',
        '[4500 ms] bluetooth : « Station » visible',
        '[4500 ms] réveil n° 2, intervalle 45 s, réseau Atelier',
        '[4500 ms] wifi : connecté à « Atelier »',
        '[4500 ms] messagerie : connectée à mqtts://messages.exemple:8883',
        ...mesure(4500),
        ...mesure(5500),
        '[6000 ms] fin de la simulation',
        '',
      ].join('\n'),
    );
  });

  it('la messagerie se relie après le Wi-Fi, pas avant', () => {
    const r = simuler(
      programme(
        'branchements :', '>led sur la broche 2 en sortie', '',
        'messagerie "mqtts://messages.exemple:8883" :', '>quand un message arrive sur "station/commandes" :', '>>afficher message', '',
        'tache reseau_wifi toutes les 1 seconde :', '>se connecter au wifi "Atelier" avec "cle"', '',
        'micrologiciel pour "esp32-s3" :', '>afficher "prête"',
      ),
      '500 ms : messagerie station/commandes recoit "recu"\nfin a 1500 ms\n',
    );
    expect(r.stdout).toBe(
      ['[0 ms] prête', '[0 ms] wifi : connecté à « Atelier »', '[0 ms] messagerie : connectée à mqtts://messages.exemple:8883', '[500 ms] messagerie ← station/commandes : recu', '[500 ms] recu', '[1000 ms] wifi : connecté à « Atelier »', '[1500 ms] fin de la simulation', ''].join('\n'),
    );
  });

  it('publier hors connexion : le message attend en file et part dès que la messagerie se relie', () => {
    const r = simuler(
      programme(
        'branchements :', '>led sur la broche 2 en sortie', '',
        'messagerie "mqtts://messages.exemple:8883" :', '>quand un message arrive sur "station/commandes" :', '>>afficher message', '',
        'tache mesure toutes les 1 seconde :', '>publier 7 sur "station/mesures"', '',
        'micrologiciel pour "esp32-s3" :', '>publier "en route" sur "station/etat"', '>se connecter au wifi "Atelier" avec "cle"',
      ),
      ['1500 ms : wifi se coupe', '2500 ms : wifi revient', 'fin a 3500 ms', ''].join('\n'),
    );
    expect(r.stderr).toBe('');
    expect(r.stdout).toBe(
      [
        '[0 ms] wifi : connecté à « Atelier »',
        '[0 ms] messagerie : connectée à mqtts://messages.exemple:8883',
        '[0 ms] messagerie → station/etat : en route',
        '[0 ms] messagerie → station/mesures : 7',
        '[1000 ms] messagerie → station/mesures : 7',
        '[1500 ms] wifi : coupé (« Atelier »)',
        '[2500 ms] wifi : revenu (« Atelier »)',
        '[2500 ms] messagerie : connectée à mqtts://messages.exemple:8883',
        '[2500 ms] messagerie → station/mesures : 7',
        '[3000 ms] messagerie → station/mesures : 7',
        '[3500 ms] fin de la simulation',
        '',
      ].join('\n'),
    );
  });

  describe('la mise à jour signée en hybride, jouée par la carte simulée', () => {
    const dossier = mkdtempSync(join(racine, 'maj-'));
    const { privee, priveeMlDsa, publique } = creerClesDeSignature(join(dossier, 'cles'));
    const cles = { privee: readFileSync(privee, 'utf8'), priveeMlDsa: readFileSync(priveeMlDsa, 'utf8') };
    const cle = readFileSync(publique, 'utf8').trim().split('\n').join(' ');
    const version = Buffer.alloc(4096, 0x2a);
    const ecrire = (nom: string, f: Buffer) => {
      writeFileSync(join(dossier, nom), f);
      return join(dossier, nom);
    };
    const v2 = ecrire('v2.bin', signerMicrologicielHybride(version, { ...cles, version: 2 }));
    const abimee = signerMicrologicielHybride(version, { ...cles, version: 2 });
    abimee[60] = abimee[60]! ^ 1;
    ecrire('abimee.bin', abimee);
    const source = (validee: boolean) =>
      programme(
        'branchements :', '>led sur la broche 2 en sortie', '',
        'variable demarrages = 0 gardee pendant le sommeil',
        'variable tentee = faux', '',
        // Une seule tentative, au premier démarrage.
        'tache maj toutes les 1 seconde :',
        '>si demarrages est egal a 1 et tentee est faux :',
        '>>changer tentee par vrai',
        '>>essayer :',
        `>>>mettre a jour depuis "https://maj.exemple/station.signe.bin" signee par "${cle}"`,
        '>>si erreur :',
        '>>>afficher "refusée : {raison}"',
        '',
        'micrologiciel pour "esp32-s3" :',
        '>changer demarrages par demarrages + 1',
        '>afficher "démarrage n° {demarrages}"',
        '>se connecter au wifi "Atelier" avec "cle"',
        ...(validee ? ['>valider la mise a jour'] : []),
        '>si demarrages est egal a 2 :',
        '>>dormir 100 millisecondes',
      );

    it('les deux signatures vérifiées : installée, la carte redémarre et la nouvelle version se valide', () => {
      const r = simuler(source(true), [`0 ms : serveur "https://maj.exemple/station.signe.bin" sert "${v2}"`, 'fin a 1500 ms', ''].join('\n'));
      expect(r.stderr).toBe('');
      expect(r.stdout).toBe(
        [
          '[0 ms] démarrage n° 1',
          '[0 ms] wifi : connecté à « Atelier »',
          '[0 ms] mise à jour 2 téléchargée, signatures ECDSA et ML-DSA-65 vérifiées : la carte redémarre sur la nouvelle version',
          '[0 ms] redémarrage',
          '[0 ms] démarrage n° 2',
          '[0 ms] wifi : connecté à « Atelier »',
          '[0 ms] mise à jour validée',
          '[0 ms] la carte dort 100 ms',
          '[100 ms] réveil',
          '[100 ms] démarrage n° 3',
          '[100 ms] wifi : connecté à « Atelier »',
          '[1500 ms] fin de la simulation',
          '',
        ].join('\n'),
      );
    });

    it('non validée avant le redémarrage suivant : la carte revient à l’ancienne version', () => {
      const r = simuler(source(false), [`0 ms : serveur "https://maj.exemple/station.signe.bin" sert "${v2}"`, 'fin a 1500 ms', ''].join('\n'));
      expect(r.stdout).toContain('[100 ms] réveil\n[100 ms] la nouvelle version n\'a pas été validée : retour à l\'ancienne\n[100 ms] démarrage n° 3');
    });

    it('un fichier abîmé ou une adresse que le serveur ne sert pas : refusés, rien n’est installé', () => {
      const r = simuler(source(true), [`0 ms : serveur "https://maj.exemple/station.signe.bin" sert "${join(dossier, 'abimee.bin')}"`, 'fin a 1500 ms', ''].join('\n'));
      expect(r.stdout).toBe(['[0 ms] démarrage n° 1', '[0 ms] wifi : connecté à « Atelier »', '[0 ms] refusée : la mise à jour depuis « https://maj.exemple/station.signe.bin » n\'a pas eu lieu : la signature ECDSA ne correspond pas : le micrologiciel est refusé.', '[1500 ms] fin de la simulation', ''].join('\n'));
      const sans = simuler(source(true), 'fin a 1500 ms\n');
      expect(sans.stdout).toContain('n\'a pas eu lieu : le serveur ne répond pas.');
    });

    it('essais d’attaque : à moitié signée, plus ancienne, la même, classique ; l’anti-retour ne retient qu’une version validée', () => {
      const moitie = signerMicrologicielHybride(version, { ...cles, version: 3 });
      moitie.fill(0, moitie.length - 3309);
      const sansMlDsa = signerMicrologicielHybride(version, { ...cles, version: 3 }).subarray(0, version.length + 46 + 64);
      const v1 = signerMicrologicielHybride(version, { ...cles, version: 1 });
      const classique = signerMicrologiciel(version, cles.privee);
      const adresses: [string, string][] = [
        ['v2', v2],
        ['moitie', ecrire('moitie.bin', moitie)],
        ['sans', ecrire('sans.bin', sansMlDsa)],
        ['v1', ecrire('v1.bin', v1)],
        ['classique', ecrire('classique.bin', classique)],
      ];
      const cleEc = readFileSync(publique, 'utf8').split(/(?=-----BEGIN PUBLIC KEY-----)/)[0]!.trim().split('\n').join(' ');
      const essai = (adresse: string, texte = cle) => ['>>essayer :', `>>>mettre a jour depuis "https://maj.exemple/${adresse}" signee par "${texte}"`, '>>si erreur :', '>>>afficher "{raison}"'];
      const r = simuler(
        programme(
          'variable demarrages = 0 gardee pendant le sommeil',
          'variable tentee = faux', '',
          'tache maj toutes les 1 seconde :',
          '>si tentee est faux :',
          '>>changer tentee par vrai',
          '>>si demarrages est egal a 1 :',
          // Avant toute mise à jour hybride : à moitié signée, sans ML-DSA, classique avec la clé hybride ; puis la bonne.
          ...essai('moitie').map((l) => `>${l}`),
          ...essai('sans').map((l) => `>${l}`),
          ...essai('classique').map((l) => `>${l}`),
          ...essai('v2').map((l) => `>${l}`),
          '>>sinon :',
          // Après la version 2 validée : plus ancienne, la même, et l'ancien format même avec la clé ECDSA seule.
          ...essai('v1').map((l) => `>${l}`),
          ...essai('v2').map((l) => `>${l}`),
          ...essai('classique', cleEc).map((l) => `>${l}`),
          '',
          'micrologiciel pour "esp32-s3" :',
          '>changer demarrages par demarrages + 1',
          '>afficher "démarrage n° {demarrages}"',
          '>se connecter au wifi "Atelier" avec "cle"',
          '>valider la mise a jour',
        ),
        [...adresses.map(([a, f]) => `0 ms : serveur "https://maj.exemple/${a}" sert "${f}"`), 'fin a 1500 ms', ''].join('\n'),
      );
      expect(r.stderr).toBe('');
      const refus = (adresse: string, raison: string) => `refus : la mise à jour depuis « https://maj.exemple/${adresse} » n'a pas eu lieu : ${raison}`;
      const lignes = r.stdout.split('\n').map((l) => l.replace(/^\[\d+ ms\] /, '').replace(/^la mise à jour/, 'refus : la mise à jour'));
      expect(lignes).toEqual([
        'démarrage n° 1',
        'wifi : connecté à « Atelier »',
        refus('moitie', 'la signature ML-DSA-65 ne correspond pas : le micrologiciel est refusé.'),
        refus('sans', 'la longueur du fichier ne correspond pas à son en-tête : le micrologiciel est refusé.'),
        refus('classique', 'le fichier n\'est pas une mise à jour hybride (HMUP) : le micrologiciel est refusé.'),
        'mise à jour 2 téléchargée, signatures ECDSA et ML-DSA-65 vérifiées : la carte redémarre sur la nouvelle version',
        'redémarrage',
        'démarrage n° 2',
        'wifi : connecté à « Atelier »',
        'mise à jour validée',
        refus('v1', 'la version 1 est plus ancienne que celle de la carte (2) : le micrologiciel est refusé.'),
        refus('v2', 'la version 2 est déjà installée sur la carte.'),
        refus('classique', 'cette carte a déjà reçu une mise à jour hybride : elle n\'accepte plus une clé ECDSA seule.'),
        'fin de la simulation',
        '',
      ]);
    });

    it('une clé ECDSA seule (projet pas encore passé à l’hybride) : l’ancien format marche encore', () => {
      const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
      const ancienne = (publicKey.export({ type: 'spki', format: 'pem' }) as string).trim().split('\n').join(' ');
      const f = ecrire('ancien.bin', signerMicrologiciel(version, privateKey.export({ type: 'pkcs8', format: 'pem' }) as string));
      const r = simuler(source(true).replace(cle, ancienne), [`0 ms : serveur "https://maj.exemple/station.signe.bin" sert "${f}"`, 'fin a 500 ms', ''].join('\n'));
      expect(r.stdout).toContain('[0 ms] mise à jour téléchargée, signature vérifiée : la carte redémarre sur la nouvelle version\n[0 ms] redémarrage');
    });
  });

  it('dormir jusqu’à ce qu’une broche descende : la carte se réveille à l’appui', () => {
    const r = simuler(
      programme('branchements :', '>bouton sur la broche 0 en entree, tiree vers le haut', '', 'variable appuis = 0 gardee pendant le sommeil', '', 'micrologiciel pour "esp32-s3" :', '>afficher "éveillée ({appuis} appuis)"', '>changer appuis par appuis + 1', '>dormir jusqu\'a ce que bouton descende'),
      ['700 ms : bouton descend', '800 ms : bouton monte', '1900 ms : bouton descend', 'fin a 3 secondes', ''].join('\n'),
    );
    expect(r.stdout).toBe(
      [
        '[0 ms] éveillée (0 appuis)',
        '[0 ms] la carte dort jusqu\'à ce que la broche 0 descende',
        '[700 ms] réveil',
        '[700 ms] éveillée (1 appuis)',
        '[700 ms] la carte dort jusqu\'à ce que la broche 0 descende',
        '[1900 ms] réveil',
        '[1900 ms] éveillée (2 appuis)',
        '[1900 ms] la carte dort jusqu\'à ce que la broche 0 descende',
        '[3000 ms] fin de la simulation',
        '',
      ].join('\n'),
    );
  });
});

describe('le projet ESP-IDF dit ce que le micrologiciel connecté demande', () => {
  it('le chiffrement de la flash pour un secret (irréversible, non activé d’office), la version du client MQTT, la signature', () => {
    const r = compiler(programme(...STATION, '', 'tache maj toutes les 1 heure :', '>mettre a jour depuis "https://maj.exemple/station.bin" signee par "-----BEGIN PUBLIC KEY-----"'));
    const f = genererMicrologiciel(r.application!, { nom: 'station', source: 'm.humalis', simulee: false });
    expect(f.get('LISEZMOI.md')).toContain('**irréversible**');
    expect(f.get('LISEZMOI.md')).toContain('humalis signer cles');
    expect(f.get('main/idf_component.yml')).toContain('espressif/mqtt: "^1.1.0"');
    expect(f.get('sdkconfig.defaults')).not.toContain('FLASH_ENCRYPTION');
  });
});

describe('le niveau 3 dans ESP-IDF', () => {
  const idf = process.env.HUMALIS_ESP_IDF || process.env.IDF_PATH;
  it.skipIf(!idf || !existsSync(join(idf ?? '', 'tools', 'idf.py')))('le micrologiciel connecté se compile pour l’ESP32-S3', () => {
    const r = compiler(programme(...STATION, '', 'sommeil leger autorise', '', 'tache maj toutes les 1 heure :', '>mettre a jour depuis "https://maj.exemple/station.bin" signee par "-----BEGIN PUBLIC KEY-----"', '>valider la mise a jour'));
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const dossier = mkdtempSync(join(racine, 'idf-'));
    for (const [chemin, contenu] of genererMicrologiciel(r.application!, { nom: 'station', source: 'm.humalis', simulee: false })) {
      mkdirSync(join(dossier, chemin, '..'), { recursive: true });
      writeFileSync(join(dossier, chemin), contenu);
    }
    const script = `. "${idf}/export.sh" >/dev/null 2>&1 && idf.py set-target esp32s3 >/dev/null && idf.py build`;
    const fini = spawnSync('bash', ['-c', script], { cwd: dossier, encoding: 'utf8', timeout: 900_000, env: { ...process.env, IDF_TOOLS_PATH: process.env.IDF_TOOLS_PATH || `${process.env.HOME ?? ''}/.espressif` } });
    expect(fini.status, fini.stdout.slice(-5000) + fini.stderr.slice(-2000)).toBe(0);
    expect(existsSync(join(dossier, 'build', 'station.bin'))).toBe(true);
    // Deux emplacements pour la mise à jour, le retour en arrière, le sommeil léger automatique.
    expect(readFileSync(join(dossier, 'partitions.csv'), 'utf8')).toContain('ota_1');
    const reglages = readFileSync(join(dossier, 'sdkconfig'), 'utf8');
    for (const r of ['CONFIG_BOOTLOADER_APP_ROLLBACK_ENABLE=y', 'CONFIG_PM_ENABLE=y', 'CONFIG_BT_NIMBLE_ENABLED=y']) expect(reglages).toContain(r);
  }, 900_000);
});
