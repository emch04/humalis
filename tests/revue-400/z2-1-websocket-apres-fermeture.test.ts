import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { execFileSync, spawn, type ChildProcess } from 'node:child_process';
import { existsSync, mkdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { connect, type Socket } from 'node:net';
import { dirname, join } from 'node:path';
import { compiler } from '../../src/compilateur.js';
import { genererProjetServeur } from '../../src/cibles/serveur/projet.js';
import { fichiersEntree } from '../../src/cibles/serveur/entree.js';
import { dossierDEssai, installerSiBesoin } from '../aide-installation.js';
import { attendrePret, portsLibres } from '../aide-ports.js';

/**
 * R400-Z2-1 : après que le serveur a fermé une connexion WebSocket (faute de protocole 1002/1003/1007/1009, ou coupure
 * applicative 1008 pour dépassement de file), aucune trame envoyée ensuite sur la même connexion TCP semi-ouverte ne
 * doit être exécutée ni provoquer d'écriture après socket.end(). Essayé contre deux services lancés par « npm start »
 * en production, en direct et à travers le relais « entree ».
 */
const SOURCE = `serveur "comptes" :
    roles joueur
    donnee profil :
        nom : texte
    route "profils" :
        tout le monde peut lire profil

serveur "jeu" :
    comptes du serveur "comptes"
    donnee coup :
        texte : texte
    route "coups" :
        tout le monde peut lire coup
    websocket "table" pour tous :
        quand un message arrive :
            creer coup avec texte = message.texte
            envoyer "ok:{message.texte}" au client
    salon "arene" jusqu'a 4 joueurs a 20 envois par seconde
    quand un evenement "point" arrive dans "arene" :
        creer coup avec texte = evenement.marque
        envoyer evenement "point-ok" avec fiche avec marque evenement.marque au salon

page "accueil" :
    variable info = ""
    titre "Accueil"
    texte "{info}"
    bouton "Jouer"
    quand l'utilisateur clique sur "Jouer" :
        rejoindre le salon "arene"
        envoyer evenement "point" avec fiche avec marque "un" au salon
    quand un evenement "point-ok" arrive :
        changer info par evenement.marque
`;

/** Fabrique une trame WebSocket masquée (client → serveur). */
function trameClient(code: number, contenu: Buffer | string, finale = true): Buffer {
  const donnees = Buffer.isBuffer(contenu) ? contenu : Buffer.from(contenu, 'utf8');
  const cle = Buffer.from([0x12, 0x34, 0x56, 0x78]);
  const n = donnees.length;
  const entete = n < 126
    ? Buffer.from([(finale ? 0x80 : 0) | code, 0x80 | n])
    : Buffer.from([(finale ? 0x80 : 0) | code, 0x80 | 126, (n >> 8) & 0xff, n & 0xff]);
  const masquees = Buffer.alloc(n);
  for (let i = 0; i < n; i++) masquees[i] = donnees[i]! ^ cle[i & 3]!;
  return Buffer.concat([entete, cle, masquees]);
}

/**
 * Ouvre une vraie connexion TCP semi-ouverte (`allowHalfOpen: true`), comme un client offensif qui ne renvoie pas son
 * FIN quand le serveur appelle `socket.end()` après une trame Close (fenêtre de 5 s avant `terminer()`).
 */
function ouvrirBrut(baseHttp: string, chemin: string): Promise<{ socket: Socket; recus: Buffer[] }> {
  const { hostname, port } = new URL(baseHttp);
  return new Promise((ok, echec) => {
    const socket = connect({ host: hostname, port: Number(port), allowHalfOpen: true }, () => {
      socket.write(
        `GET ${chemin} HTTP/1.1\r\n` +
        `Host: ${hostname}:${port}\r\n` +
        `Upgrade: websocket\r\n` +
        `Connection: Upgrade\r\n` +
        `Sec-WebSocket-Version: 13\r\n` +
        `Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\n\r\n`,
      );
    });
    let enteteLue = false;
    let tampon = Buffer.alloc(0);
    const recus: Buffer[] = [];
    socket.on('data', (morceau: Buffer) => {
      if (enteteLue) {
        recus.push(Buffer.from(morceau));
        return;
      }
      tampon = Buffer.concat([tampon, morceau]);
      const fin = tampon.indexOf('\r\n\r\n');
      if (fin === -1) return;
      const premiereLigne = tampon.subarray(0, fin).toString('latin1').split('\r\n')[0] ?? '';
      if (!premiereLigne.includes('101')) {
        socket.destroy();
        echec(new Error(`statut inattendu : ${premiereLigne}`));
        return;
      }
      enteteLue = true;
      const reste = tampon.subarray(fin + 4);
      if (reste.length > 0) recus.push(Buffer.from(reste));
      ok({ socket, recus });
    });
    socket.on('error', () => undefined);
  });
}

/** Décode les codes d'opérations reçus du serveur (non masqués). */
function tramesDuServeur(morceaux: Buffer[]): { code: number; donnees: Buffer }[] {
  const tout = Buffer.concat(morceaux);
  const liste: { code: number; donnees: Buffer }[] = [];
  let p = 0;
  while (p + 2 <= tout.length) {
    const code = tout[p]! & 0x0f;
    let n = tout[p + 1]! & 0x7f;
    let d = p + 2;
    if (n === 126) {
      if (p + 4 > tout.length) break;
      n = tout.readUInt16BE(p + 2);
      d = p + 4;
    } else if (n === 127) {
      if (p + 10 > tout.length) break;
      n = Number(tout.readBigUInt64BE(p + 2));
      d = p + 10;
    }
    if (d + n > tout.length) break;
    liste.push({ code, donnees: tout.subarray(d, d + n) });
    p = d + n;
  }
  return liste;
}

const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

describe('R400-Z2-1 — aucune trame exécutée après fermeture serveur du WebSocket (production, direct et relais)', () => {
  const dossier = dossierDEssai('humalis-r400-z2-1');
  const enfants: ChildProcess[] = [];
  let adresseDirecte = '';
  let adresseRelais = '';

  beforeAll(async () => {
    const { generateKeyPairSync } = await import('node:crypto');
    const { application, diagnostics } = compiler(SOURCE);
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    for (const s of application!.serveurs) {
      const ici = join(dossier, s.nom);
      for (const sous of ['src', 'dist', 'tests', 'scripts']) rmSync(join(ici, sous), { recursive: true, force: true });
      for (const [chemin, contenu] of genererProjetServeur(s, { nom: s.nom, source: 'projet.humalis' })) {
        mkdirSync(dirname(join(ici, chemin)), { recursive: true });
        writeFileSync(join(ici, chemin), contenu);
      }
    }
    for (const [chemin, contenu] of fichiersEntree(application!.serveurs)) {
      mkdirSync(dirname(join(dossier, 'entree', chemin)), { recursive: true });
      writeFileSync(join(dossier, 'entree', chemin), contenu);
    }
    installerSiBesoin(join(dossier, 'comptes'));
    if (!existsSync(join(dossier, 'jeu', 'node_modules'))) {
      symlinkSync(join(dossier, 'comptes', 'node_modules'), join(dossier, 'jeu', 'node_modules'));
    }
    for (const s of application!.serveurs) {
      execFileSync('npm', ['run', 'build', '--silent'], { cwd: join(dossier, s.nom), stdio: 'pipe' });
    }

    const ports = await portsLibres(3);
    const encodage = { privateKeyEncoding: { type: 'pkcs8', format: 'pem' }, publicKeyEncoding: { type: 'spki', format: 'pem' } } as const;
    const paireEc = () => generateKeyPairSync('ec', { namedCurve: 'P-256', ...encodage });
    const double = () => {
      const ec = paireEc();
      const ml = generateKeyPairSync('ml-dsa-65', encodage);
      return {
        privee: [ec.privateKey, ml.privateKey].map((x) => Buffer.from(x).toString('base64')).join(','),
        publique: [ec.publicKey, ml.publicKey].map((x) => Buffer.from(x).toString('base64')).join(','),
      };
    };
    const jetons = paireEc();
    const clesComptes = double();
    const clesJeu = double();
    const { NODE_ENV: _retire, ...baseEnv } = process.env;
    void _retire;
    const commun = {
      ...baseEnv,
      NODE_ENV: 'production',
      HUMALIS_ECOUTE: '127.0.0.1',
      HUMALIS_LIMITE_API: '100000',
      HUMALIS_SERVICE_COMPTES: `http://127.0.0.1:${ports[0]}`,
      HUMALIS_SERVICE_JEU: `http://127.0.0.1:${ports[1]}`,
      HUMALIS_SERVICE_COMPTES_CLE: clesComptes.publique,
      HUMALIS_SERVICE_JEU_CLE: clesJeu.publique,
      HUMALIS_COMPTES_CLE_PUBLIQUE: Buffer.from(jetons.publicKey).toString('base64'),
    };
    const configs: [string, number, Record<string, string>][] = [
      ['comptes', ports[0]!, { ...commun, HUMALIS_RELAIS: '1', JWT_SECRET: 's'.repeat(40), HUMALIS_COMPTES_CLE_PRIVEE: Buffer.from(jetons.privateKey).toString('base64'), HUMALIS_SERVICE_CLE_PRIVEE: clesComptes.privee }],
      ['jeu', ports[1]!, { ...commun, HUMALIS_RELAIS: '1', JWT_SECRET: 's'.repeat(40), HUMALIS_SERVICE_CLE_PRIVEE: clesJeu.privee }],
      ['entree', ports[2]!, commun],
    ];
    const prets: Promise<void>[] = [];
    for (const [nom, port, env] of configs) {
      const e = spawn('npm', ['start', '--silent'], { cwd: join(dossier, nom), detached: true, env: { ...env, PORT: String(port) } });
      enfants.push(e);
      prets.push(attendrePret(e, nom));
    }
    await Promise.all(prets);
    adresseDirecte = `http://127.0.0.1:${ports[1]}`;
    adresseRelais = `http://127.0.0.1:${ports[2]}`;
  }, 180_000);

  afterAll(async () => {
    for (const signal of ['SIGTERM', 'SIGKILL'] as const) {
      for (const e of enfants) {
        try { if (e.pid) process.kill(-e.pid, signal); } catch { /* déjà arrêté */ }
      }
      await pause(300);
    }
  });

  const coupsEnregistres = async (): Promise<string[]> => {
    const r = await fetch(`${adresseRelais}/api/coups`);
    expect(r.status).toBe(200);
    return ((await r.json()) as { texte: string }[]).map((c) => c.texte);
  };

  it('un message légitime est bien enregistré et renvoyé (témoin)', async () => {
    const { socket, recus } = await ouvrirBrut(adresseRelais, '/ws/table');
    socket.write(trameClient(0x1, 'coup-legitime'));
    await pause(120);
    socket.destroy();
    const reponses = tramesDuServeur(recus).filter((t) => t.code === 0x1).map((t) => t.donnees.toString('utf8'));
    expect(reponses).toContain('ok:coup-legitime');
    expect(await coupsEnregistres()).toContain('coup-legitime');
  });

  it('après une faute de protocole (binaire 1003, trop grand 1009, UTF-8 invalide 1007), les paquets suivants sont ignorés', async () => {
    for (const [etiquette, base] of [['direct', adresseDirecte], ['relais', adresseRelais]] as const) {
      // 1. Trame binaire interdite (1003), suivie dans un second paquet d'un texte et d'un ping.
      const binaire = await ouvrirBrut(base, '/ws/table');
      binaire.socket.write(trameClient(0x2, Buffer.from([1, 2, 3])));
      await pause(60);
      expect(tramesDuServeur(binaire.recus).some((t) => t.code === 0x8)).toBe(true);
      const avantPing = tramesDuServeur(binaire.recus).filter((t) => t.code === 0xa).length;
      binaire.socket.write(trameClient(0x1, `apres-binaire-${etiquette}`));
      binaire.socket.write(trameClient(0x9, 'ping'));
      await pause(100);
      expect(tramesDuServeur(binaire.recus).filter((t) => t.code === 0xa).length).toBe(avantPing);
      binaire.socket.destroy();

      // 2. Message fragmenté dépassant 64 Kio (1009), suivi d'une trame texte valide.
      const geant = await ouvrirBrut(base, '/ws/table');
      geant.socket.write(Buffer.concat([trameClient(0x1, 'a'.repeat(40_000), false), trameClient(0x0, 'b'.repeat(30_000), true)]));
      await pause(60);
      geant.socket.write(trameClient(0x1, `apres-geant-${etiquette}`));
      await pause(100);
      geant.socket.destroy();

      // 3. UTF-8 invalide (1007), suivi d'une trame texte valide.
      const utf8 = await ouvrirBrut(base, '/ws/table');
      utf8.socket.write(trameClient(0x1, Buffer.from([0xff, 0xfe, 0xfd])));
      await pause(60);
      utf8.socket.write(trameClient(0x1, `apres-utf8-${etiquette}`));
      await pause(100);
      utf8.socket.destroy();
      // 4. Dans le MÊME paquet TCP, une trame binaire suivie immédiatement d'un texte valide.
      const collees = await ouvrirBrut(base, '/ws/table');
      collees.socket.write(Buffer.concat([trameClient(0x2, Buffer.from([7])), trameClient(0x1, `colle-apres-binaire-${etiquette}`)]));
      await pause(80);
      collees.socket.destroy();
    }

    const coups = await coupsEnregistres();
    for (const interdit of [
      'apres-binaire-direct', 'apres-binaire-relais',
      'apres-geant-direct', 'apres-geant-relais',
      'apres-utf8-direct', 'apres-utf8-relais',
      'colle-apres-binaire-direct', 'colle-apres-binaire-relais',
    ]) {
      expect(coups).not.toContain(interdit);
    }
  });

  it('après une coupure applicative (1008 trop de messages) ou dans un salon, aucun message ultérieur ne passe', async () => {
    const rafale = await ouvrirBrut(adresseDirecte, '/ws/table');
    const lot = Buffer.concat(Array.from({ length: 105 }, (_, i) => trameClient(0x1, `lot-${i}`)));
    rafale.socket.write(lot);
    await pause(80);
    expect(tramesDuServeur(rafale.recus).some((t) => t.code === 0x8)).toBe(true);
    // La file est redescendue sous 100 : le client déjà coupé tente d'écrire encore sur la même connexion semi-ouverte.
    rafale.socket.write(trameClient(0x1, 'apres-coupure-1008'));
    await pause(80);
    rafale.socket.destroy();

    const salon = await ouvrirBrut(adresseDirecte, '/humalis/salons/arene');
    salon.socket.write(trameClient(0x2, Buffer.from([9, 9])));
    await pause(60);
    salon.socket.write(trameClient(0x1, JSON.stringify({ t: 'entrer', mode: 'creer' })));
    salon.socket.write(trameClient(0x1, JSON.stringify({ t: 'ev', n: 'point', d: { marque: 'salon-apres-faute' }, s: 1 })));
    await pause(80);
    salon.socket.destroy();

    const coups = await coupsEnregistres();
    expect(coups).not.toContain('apres-coupure-1008');
    expect(coups).not.toContain('salon-apres-faute');
  });
});
