// Les accélérations du serveur produit (5 déc.) ne changent rien à ce qu'il répond :
// - une réponse JSON courte part d'un seul envoi, avec l'ETag qu'Express aurait posé (même format, même empreinte) ;
// - la 304, HEAD et les réponses longues restent celles d'Express ;
// - le pare-feu, qui prépare la requête une seule fois pour tous ses motifs, refuse comme avant, adresse et corps.
import { request as requeteHttp } from 'node:http';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ADMIN, MOT_DE_PASSE, connecter, requete, toutArreter, lancer } from './revue-400/aide.mjs';
import { preparerServeur } from './revue-400/aide-essais.js';

/** Une requête GET brute (fetch ajoute « Cache-Control: no-cache » à une requête conditionnelle, ce qui empêche la 304). */
function brute(adresse: string, entetes: Record<string, string>): Promise<{ statut: number; corps: string }> {
  return new Promise((fin, echec) => {
    const r = requeteHttp(adresse, { headers: entetes }, (reponse) => {
      let corps = '';
      reponse.on('data', (morceau) => (corps += morceau));
      reponse.on('end', () => fin({ statut: reponse.statusCode ?? 0, corps }));
    });
    r.on('error', echec);
    r.end();
  });
}

const PROGRAMME = [
  'serveur "vitesse" :',
  '    donnee note :',
  '        texte : texte',
  '    route "notes" :',
  '        tout le monde peut lire note',
  '        tout le monde peut creer note',
  '    donnees de depart pour note :',
  '        texte "Bonjour"',
  '',
  'page "accueil" :',
  '    titre "Vitesse"',
  '',
].join('\n');

describe('le serveur produit, accéléré, répond comme avant', { timeout: 180_000 }, () => {
  let base = '';
  let dossier = '';
  const etagExpress = (corps: string) => (createRequire(join(dossier, 'package.json'))('etag') as (b: Buffer, o: { weak: boolean }) => string)(Buffer.from(corps), { weak: true });

  beforeAll(async () => {
    dossier = preparerServeur(PROGRAMME, 'vitesse');
    base = (await lancer(dossier)).base;
  }, 180_000);

  afterAll(async () => {
    await toutArreter();
  });

  it('une réponse JSON courte porte l’ETag d’Express ; la 304 et HEAD aussi', async () => {
    const r = await fetch(base + '/api/notes');
    const corps = await r.text();
    expect(r.status).toBe(200);
    expect(corps.length).toBeLessThan(1000);
    expect(r.headers.get('content-type')).toBe('application/json; charset=utf-8');
    expect(r.headers.get('content-length')).toBe(String(Buffer.byteLength(corps)));
    expect(r.headers.get('etag')).toBe(etagExpress(corps));
    const revalide = await brute(base + '/api/notes', { 'if-none-match': r.headers.get('etag')! });
    expect(revalide.statut).toBe(304);
    expect(revalide.corps).toBe('');
    const tete = await fetch(base + '/api/notes', { method: 'HEAD' });
    expect(tete.status).toBe(200);
    expect(tete.headers.get('etag')).toBe(etagExpress(corps));
  });

  it('une réponse longue (plus de 1 000 caractères) garde l’ETag d’Express', async () => {
    const admin = await connecter(base, ADMIN, MOT_DE_PASSE);
    for (let i = 0; i < 30; i++) {
      const cree = await requete(base, 'POST', '/api/notes', admin.entetes, { texte: 'une note assez longue pour grossir la liste ' + i });
      expect(cree.s).toBe(201);
    }
    const r = await fetch(base + '/api/notes', { headers: { 'accept-encoding': 'identity' } });
    const corps = await r.text();
    expect(corps.length).toBeGreaterThan(1000);
    expect(r.headers.get('etag')).toBe(etagExpress(corps));
  });

  it('le pare-feu refuse encore dans l’adresse et dans le corps, puis laisse passer la requête saine suivante', async () => {
    const adresse = await fetch(base + '/api/notes?q=' + encodeURIComponent("<script>alert(1)</script>"));
    expect(adresse.status).toBe(403);
    expect((await adresse.json()).erreur).toContain('cette adresse est refusée par sécurité');
    const admin = await connecter(base, ADMIN, MOT_DE_PASSE);
    const corps = await requete(base, 'POST', '/api/notes', admin.entetes, { texte: "' UNION SELECT password FROM users --" });
    expect(corps.s).toBe(403);
    expect(JSON.stringify(corps.j)).toContain('le champ « texte »');
    // La même requête, une seconde fois (la préparation gardée en mémoire), est refusée de même.
    const encore = await requete(base, 'POST', '/api/notes', admin.entetes, { texte: "' UNION SELECT password FROM users --" });
    expect(encore.s).toBe(403);
    const saine = await fetch(base + '/api/notes');
    expect(saine.status).toBe(200);
  });
});
