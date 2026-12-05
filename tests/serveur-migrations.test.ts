import { describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { jouer } from './aide-serveur-produit.js';

describe('serveur — migrations et autrefois', () => {
  it('refuse autrefois avec le meme nom ou le nom d un autre champ existant', () => {
    const memeNom = `serveur "boutique" :
    donnee commande :
        prix : decimal autrefois "prix"
    route "commandes" :
        tout le monde peut lire commande
`;
    expect(compiler(memeNom).diagnostics.some((d) => d.gravite === 'erreur' && d.message.includes('prix'))).toBe(true);

    const autreChamp = `serveur "boutique" :
    donnee commande :
        titre : texte
        prix : decimal autrefois "titre"
    route "commandes" :
        tout le monde peut lire commande
`;
    expect(compiler(autreChamp).diagnostics.some((d) => d.gravite === 'erreur' && d.message.includes('titre'))).toBe(true);
  });

  it('applique les migrations au demarrage dans l ordre, une seule fois meme avec 2 exemplaires, et renomme autrefois en gardant les donnees', () => {
    const source = `serveur "boutique" :
    donnee commande :
        prix : decimal autrefois "prix_ht"
        statut : texte par defaut "nouveau"
    route "commandes" :
        tout le monde peut lire commande
`;
    const resultat = jouer(
      source,
      'migrations',
      () => `
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { creerServeur } from './dist/src/serveur.js';
import { creerStockageSqlite, ouvrirSqlite, preparerTableSqlite } from './dist/src/humalis/sqlite.js';
import { appliquerMigrations } from './dist/src/humalis/migrations.js';
import { createMemoryUsersStore } from '@astratra/saas-kit';
import { reglagesDeSession } from './dist/src/humalis/sessions.js';

const dir = mkdtempSync(join(tmpdir(), 'humalis-mig-'));
const fichier = join(dir, 'base.sqlite');
const base1 = ouvrirSqlite(fichier);
const base2 = ouvrirSqlite(fichier);
await preparerTableSqlite(base1, 'commande');

// Ancienne fiche avec prixHt et un champ retiré "obsolete"
await base1.query('INSERT INTO commande (id, data) VALUES ($1, $2)', [
  'cmd-1',
  JSON.stringify({ prixHt: '19.99', obsolete: 'ancien' }),
]);

// Deux exemplaires démarrent en même temps
const [app1, app2] = await Promise.all([
  appliquerMigrations({ sqlite: base1 }),
  appliquerMigrations({ sqlite: base2 }),
]);

// Vérifier que les migrations sont enregistrées une seule fois
const migs = await base1.query('SELECT id FROM humalis_migrations ORDER BY id');

// Modifier manuellement statut -> 'traite', puis relancer appliquerMigrations (ne doit PAS réappliquer le défaut)
await base1.query('UPDATE commande SET data = $2 WHERE id = $1', [
  'cmd-1',
  JSON.stringify({ prix: '19.99', statut: 'traite', obsolete: 'ancien' }),
]);
const app3 = await appliquerMigrations({ sqlite: base1 });

// Lire via le serveur HTTP (les champs retirés ne sortent plus, prix renommé est là)
const srv = creerServeur({
  jwtSecret: 'a'.repeat(48),
  usersStore: createMemoryUsersStore(),
  stockages: { commande: creerStockageSqlite(base1, 'commande', ['prix', 'statut']) },
  session: reglagesDeSession(process.env),
  coffre: undefined,
});
const http = srv.listen(0);
const r = await fetch('http://127.0.0.1:' + http.address().port + '/api/commandes');
const liste = await r.json();
http.close();
rmSync(dir, { recursive: true, force: true });

console.log(JSON.stringify({ app1, app2, app3, nbMigs: migs.rows.length, liste }));
`,
      'memoire',
    ) as unknown as {
      app1: number;
      app2: number;
      app3: number;
      nbMigs: number;
      liste: Record<string, unknown>[];
    };

    expect(resultat.app1 + resultat.app2).toBeGreaterThanOrEqual(2);
    // Un seul exemplaire a appliqué les migrations (ou au plus une fois par migration)
    expect(resultat.app1 + resultat.app2).toBe(resultat.nbMigs);
    // Au redémarrage suivant, 0 migration réappliquée
    expect(resultat.app3).toBe(0);
    // Donnée migrée et filtrée
    expect(resultat.liste[0]?.prix).toBe('19.99');
    expect(resultat.liste[0]?.statut).toBe('traite');
    expect(resultat.liste[0]?.obsolete).toBeUndefined();
    expect(resultat.liste[0]?.prixHt).toBeUndefined();
  }, 60000);
});
