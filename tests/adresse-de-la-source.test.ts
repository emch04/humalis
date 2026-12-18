import { describe, expect, it } from 'vitest';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { verifierPourLeStatique } from '../src/cibles/statique/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { compiler } from '../src/compilateur.js';
import { erreurs, programme } from './analyse/aide.js';

/**
 * « adresse de la source "centrale" » : l'adresse de base de la source, telle que réglée pour la construction, pour l'écrire dans
 * une page (une commande curl à copier, par exemple). Rien de secret : seulement l'adresse.
 */
const PAGE = (ligne = '>texte "curl {adresse de la source "centrale"}/sante"') => programme('source "centrale" :', '>adresse "https://api.exemple.org"', '>jeton public "pk_public_123" dans l\'entete "x-cle"', '',
  'page "aide" :', '>titre "Aide"', '>calcul base = adresse de la source "centrale"', '>texte "Adresse : {base}"', ligne);
const app = (s: string) => compiler(s).application!;
const tout = (f: Map<string, unknown>, motif: RegExp) => [...f].filter(([n]) => motif.test(n)).map(([, c]) => String(c)).join('\n');
const options = { nom: 'Essai', source: 'a.humalis' };

describe('adresse de la source', () => {
  it('l’analyse : un texte ; une source inconnue est refusée', () => {
    expect(erreurs(PAGE())).toEqual([]);
    expect(erreurs(PAGE('>texte "{adresse de la source "autre"}"')).join('\n')).toContain('aucune source « autre »');
    expect(erreurs(PAGE('>calcul n = adresse de la source "centrale" + 1'))[0]).toBeDefined();
  });
  it('le web : l’adresse réglée à la construction (VITE_…), sinon celle du fichier ; le jeton n’entre pas dans la page', () => {
    const f = genererProjetMoteur(app(PAGE()), { nom: 'e', adresse: 'http://localhost', source: 'a.humalis' });
    expect(f.get('src/humalis/serveur.js') as string).toMatch(/export const ADRESSES_DES_SOURCES = \{ "centrale": import\.meta\.env\.VITE_[A-Z_]+ \?\? "https:\/\/api\.exemple\.org" \};/);
    const page = f.get('src/couches/aide.js') as string;
    expect(page).toContain('ADRESSES_DES_SOURCES["centrale"]');
    expect(page).not.toContain('pk_public_123');
  });
  it('Apple, Android et Windows : la configuration de la source', () => {
    expect(tout(genererProjetApple(app(PAGE()) as never, options).fichiers, /PageAide\.swift$/)).toContain('Sources.centrale.adresse');
    expect(tout(genererProjetAndroid(app(PAGE()) as never, options).fichiers, /PageAide\.kt$/)).toContain('Sources.centrale.adresse');
    expect(tout(genererProjetWindows(app(PAGE()) as never, options).fichiers, /PageAide\.cs$/)).toContain('Sources.Centrale.Adresse');
  });
  it('le site statique la refuse avec la page', () => {
    expect(verifierPourLeStatique(app(PAGE())).map((d) => d.message)).toContain('la page « aide » utilise « adresse de la source », qui n\'est pas encore produit pour le site statique. Compile-la pour le web.');
  });
});
