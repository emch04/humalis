import { describe, expect, it } from 'vitest';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { crc32, deflateSync } from 'node:zlib';
import { compiler } from '../../src/compilateur.js';
import { genererProjetGodot } from '../../src/cibles/godot/projet.js';

const godot = process.env.HUMALIS_GODOT ?? process.env.GODOT ?? 'godot';

function pngMinimal(): Buffer {
  const bloc = (type: string, contenu: Buffer) => {
    const b = Buffer.alloc(12 + contenu.length);
    b.writeUInt32BE(contenu.length, 0);
    b.write(type, 4, 'latin1');
    contenu.copy(b, 8);
    b.writeUInt32BE(crc32(b.subarray(4, 8 + contenu.length)) >>> 0, 8 + contenu.length);
    return b;
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(2, 0);
  ihdr.writeUInt32BE(2, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const idat = deflateSync(Buffer.alloc(2 * (1 + 2 * 4)));
  return Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), bloc('IHDR', ihdr), bloc('IDAT', idat), bloc('IEND', Buffer.alloc(0))]);
}

describe('revue 4.1.0 — Godot, constat 11 : exclusion des secrets et fichiers étrangers du projet lors de l’export .pck', () => {
  it('n’embarque ni secrets JSON, ni clés de signature, ni fichiers .env/.humalis dans l’archive .pck exportée par Godot, tout en gardant les médias légitimes', () => {
    const dossier = mkdtempSync(join(tmpdir(), 'humalis-r410-g11-'));
    try {
      const png = pngMinimal();
      const r = compiler(`page "jeu" :
    titre "Jeu"
    scene "monde" de 320 par 240 avec description "Jeu" :
        image "passage-secret.png" a 10, 10 de 16 par 16
`);
      expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
      const projet = genererProjetGodot(r.application!, {
        nom: 'jeu',
        source: 'jeu.humalis',
        medias: new Map([['passage-secret.png', { octets: png.length, genre: 'image', contenu: png.toString('base64') }]]),
      });
      for (const [chemin, contenu] of projet.fichiers) {
        const dest = join(dossier, chemin);
        mkdirSync(join(dest, '..'), { recursive: true });
        if (typeof contenu === 'string') writeFileSync(dest, contenu, 'utf8');
        else writeFileSync(dest, Buffer.from(contenu.base64, 'base64'));
      }

      // Fichiers sensibles ou de développement posés dans le dossier du projet avant export
      mkdirSync(join(dossier, 'modeles'), { recursive: true });
      writeFileSync(join(dossier, 'modeles/placements.json'), '{"temoin":"PLACEMENTS_3D_LEGITIMES_410"}\n');
      // Des noms ordinaires qui contiennent « cle », « key », « auth » ou « config » : ils restent dans le jeu.
      for (const nom of ['obstacles', 'articles', 'monkey', 'author', 'config-niveaux']) writeFileSync(join(dossier, `modeles/${nom}.json`), `{"temoin":"LEGITIME_${nom}_410"}`);
      writeFileSync(join(dossier, 'modeles/ma_cle.json'), '{"cle":"CLE_SOULIGNEE_410"}');
      writeFileSync(join(dossier, 'modeles/api-key.json'), '{"cle":"CLE_ANGLAISE_410"}');
      writeFileSync(join(dossier, 'secrets.json'), '{"api_key":"CLE_API_CONFIDENTIELLE_410"}');
      writeFileSync(join(dossier, 'cles-api.json'), '{"cle":"CLE_FRANCAISE_410"}');
      writeFileSync(join(dossier, 'jetons.json'), '{"jeton":"JETON_FRANCAIS_410"}');
      writeFileSync(join(dossier, 'credentials.json'), '{"private_key":"CLE_PRIVEE_OAUTH_410"}');
      writeFileSync(join(dossier, 'google-services.json'), '{"client_secret":"SECRET_FIREBASE_410"}');
      writeFileSync(join(dossier, 'package.json'), '{"name":"interne","token":"JETON_NPM_410"}');
      writeFileSync(join(dossier, 'production.env'), 'MOT_DE_PASSE_BDD=SECRET_ENV_410\n');
      writeFileSync(join(dossier, '.env'), 'JETON_DOTENV=SECRET_DOTENV_410\n');
      writeFileSync(join(dossier, 'AuthKey_TEST.p8'), 'CLE_APPLE_ASC_410');
      writeFileSync(join(dossier, 'serveur.pem'), 'CLE_TLS_PEM_410');
      writeFileSync(join(dossier, 'envoi.keystore'), 'CLE_ANDROID_KEYSTORE_410');
      writeFileSync(join(dossier, 'jeu.humalis'), '# commentaire source SECRET_SOURCE_HUMALIS_410\n');

      const imp = spawnSync(godot, ['--headless', '--path', dossier, '--import'], {
        encoding: 'utf8',
        timeout: 120_000,
      });
      expect(imp.status, `${imp.stdout}\n${imp.stderr}`).toBe(0);

      const pckChemin = join(dossier, 'exports/web/jeu.pck');
      mkdirSync(join(dossier, 'exports/web'), { recursive: true });
      const exp = spawnSync(godot, ['--headless', '--path', dossier, '--export-pack', 'Web', pckChemin], {
        encoding: 'utf8',
        timeout: 120_000,
      });
      expect(exp.status, `${exp.stdout}\n${exp.stderr}`).toBe(0);

      const pckTexte = readFileSync(pckChemin).toString('latin1');
      for (const marqueur of [
        'CLE_API_CONFIDENTIELLE_410',
        'CLE_FRANCAISE_410',
        'CLE_SOULIGNEE_410',
        'CLE_ANGLAISE_410',
        'JETON_FRANCAIS_410',
        'CLE_PRIVEE_OAUTH_410',
        'SECRET_FIREBASE_410',
        'JETON_NPM_410',
        'SECRET_ENV_410',
        'SECRET_DOTENV_410',
        'CLE_APPLE_ASC_410',
        'CLE_TLS_PEM_410',
        'CLE_ANDROID_KEYSTORE_410',
        'SECRET_SOURCE_HUMALIS_410',
      ]) {
        expect(pckTexte).not.toContain(marqueur);
      }
      // Essai négatif : l'image légitime (« passage-secret.png ») et modeles/placements.json sont bien conservés dans le .pck
      expect(pckTexte).toContain('images/passage-secret.png');
      expect(pckTexte).toContain('PLACEMENTS_3D_LEGITIMES_410');
      for (const nom of ['obstacles', 'articles', 'monkey', 'author', 'config-niveaux']) expect(pckTexte).toContain(`LEGITIME_${nom}_410`);
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  }, 180_000);
});
