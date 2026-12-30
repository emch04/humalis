import { describe, expect, it } from 'vitest';
import { compiler as compilerSource } from '../../src/compilateur.js';
import { genererProjetStatique } from '../../src/cibles/statique/projet.js';
import { genererProjetMoteur } from '../../src/cibles/moteur/projet.js';

/** Extrait le CSS hors des littéraux chaînes CSS ('…' ou "…") et des commentaires /* … *\/. */
function horsChainesEtCommentairesCss(css: string): string {
  return css.replace(
    /\/\*[\s\S]*?\*\/|'(?:[^'\\\r\n\f]|\\[\s\S])*'|"(?:[^"\\\r\n\f]|\\[\s\S])*"/g,
    (m) => (m.startsWith('/') ? '' : "''"),
  );
}

describe('C18 — Sortie de chaîne CSS font-family dans le thème web/statique/desktop', () => {
  it('empêche un antislash final ou un saut de ligne dans le nom de police de sortir de font-family', () => {
    // Dans le code source Humalis, un antislash qui ne précède pas « " » est gardé tel quel :
    // « \' » dans la chaîne Humalis donne un antislash suivi d'une apostrophe, que nomPolice()
    // transforme en « \\' » (antislash échappé + fin de chaîne CSS !).
    const code = [
      'theme :',
      String.raw`    police texte "MaPolice\'; } body { background-image: url(https://attaquant.test/fuite); } /*" depuis "./p.woff2"`,
      '    police code "*/ Mono"',
      '',
      'page "accueil" :',
      '    titre "Bonjour"',
    ].join('\n');
    const { application, diagnostics } = compilerSource(code);
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);

    const polices = new Map([['./p.woff2', 'AAAA']]);
    const statique = genererProjetStatique(application!, { nom: 'site', source: 'site.humalis', polices });
    const cssStatique = statique.get('humalis/styles.css')!;
    const horsChainesStatique = horsChainesEtCommentairesCss(cssStatique);
    expect(horsChainesStatique).not.toContain('attaquant.test');

    const moteur = genererProjetMoteur(application!, { nom: 'site', source: 'site.humalis', polices });
    const cssMoteur = moteur.get('src/humalis/styles.css')!;
    const horsChainesMoteur = horsChainesEtCommentairesCss(cssMoteur);
    expect(horsChainesMoteur).not.toContain('attaquant.test');
  });
});
