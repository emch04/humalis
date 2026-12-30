import { stripTypeScriptTypes } from 'node:module';
import { describe, expect, it } from 'vitest';
import { genererProjetServeur } from '../src/cibles/serveur/projet.js';
import { compiler } from './aide-qualite.js';

// « Tout déconnecter » (ou un nouveau mot de passe) pendant qu'un voleur renouvelle sa session sans arrêt. Une base ne
// montre une révocation qu'une fois validée, et la révocation ne touche que les lignes vues à son départ : le jeton
// enregistré entre-temps naissait vivant. Mesuré sur PostgreSQL avant la correction : 60 sessions volées sur 60 survivaient.

const PROGRAMME = `serveur "coffre" :
    donnee note par compte :
        contenu : texte

    route "notes" :
        connecte peut lire note
        connecte peut creer note

page "accueil" :
    titre "Accueil"
`;

interface Ligne { id: string; familyId: string; userId: string; hash: string; revokedAt: number | null; consumedAt: number | null }
interface Magasin {
  save(l: Ligne): Promise<unknown>;
  findByHash(h: string): Promise<Ligne | null>;
  markConsumed(id: string, at: number): Promise<unknown>;
  revokeAllForUser(u: string, at: number): Promise<unknown>;
  familleRevoquee(f: string): Promise<boolean>;
}
const charger = async () => {
  const code = genererProjetServeur(compiler(PROGRAMME).application!.serveurs[0]!, { nom: 'coffre', source: 'coffre.humalis' }).get('src/humalis/renouvellements.ts')!;
  const js = stripTypeScriptTypes(code, { mode: 'transform' }).replace(/^import .*$/gm, '');
  return (await import(`data:text/javascript;base64,${Buffer.from(js).toString('base64')}`)) as { creerMagasinMemoire(): Magasin; plafonner(m: Magasin, o: object): Magasin };
};
const pause = (ms: number) => new Promise((ok) => setTimeout(ok, ms));

const ligne = (id: string, familyId: string, userId: string): Ligne & { createdAt: number; expiresAt: number } =>
  ({ id, familyId, userId, hash: `h-${id}`, createdAt: 0, expiresAt: 1e9, consumedAt: null, revokedAt: null });

describe('révocation pendant un renouvellement', () => {
  it('le jeton né pendant « tout révoquer » est révoqué avec sa famille, pas la session d’une autre personne', async () => {
    const { creerMagasinMemoire, plafonner } = await charger();
    const memoire = creerMagasinMemoire();
    // Comme une base : la révocation écrit à la fin les seules lignes vues à son départ.
    const base: Magasin = {
      ...memoire,
      revokeAllForUser: async (_u, at) => {
        const vue = (await memoire.findByHash('h-a'))!;
        await pause(20);
        await memoire.save({ ...vue, consumedAt: 1, revokedAt: at });
      },
    };
    const magasin = plafonner(base, { maximumMs: 1e9, horloge: () => 1000 });
    await magasin.save(ligne('a', 'f1', 'u1'));
    await magasin.save(ligne('z', 'f2', 'u2'));
    const revocation = magasin.revokeAllForUser('u1', 1000);
    await pause(5);
    await magasin.markConsumed('a', 1000);
    await magasin.save(ligne('b', 'f1', 'u1'));
    await revocation;
    expect((await memoire.findByHash('h-b'))!.revokedAt).toBeNull();
    expect((await magasin.findByHash('h-b'))!.revokedAt).toBe(1000);
    expect((await magasin.findByHash('h-z'))!.revokedAt).toBeNull();
  });
});
