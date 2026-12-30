import { describe, expect, it } from 'vitest';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { compiler } from '../src/compilateur.js';

describe('cases à cocher et interrupteurs sous appearance: auto et en mode sombre (#50)', () => {
  it('adapte le fond d’une case décochée au mode sombre et dessine un vrai interrupteur système réactif', () => {
    const { application, diagnostics } = compiler([
      'theme :',
      '    mode sombre',
      '',
      'page "formulaires" dessinee pour 1280 par 820 :',
      '    variable actif = faux',
      '    case a cocher "Accepter"',
      '    case a cocher "Notifications" avec interrupteur',
      '    bouton "Son" avec enfonce si actif',
      '    quand l\'utilisateur clique sur "Son" :',
      '        changer actif par non actif',
    ].join('\n'));
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const r = genererProjetWindows(application!, { nom: 'Essai', source: 'a.humalis' } as never);
    const peindre = String(r.fichiers.get('Humalis/PeindreDessin.cs'));
    const dessin = String(r.fichiers.get('Humalis/Dessin.cs'));

    // 1) CaseTracee ne peint plus Brushes.White en dur en mode sombre : elle reçoit l'état sombre d'Apparence.Sombre.
    expect(peindre).not.toContain('if (!cochee) { dc.DrawRoundedRectangle(Brushes.White,');
    expect(peindre).toMatch(/class CaseTracee[\s\S]*?sombre/);
    expect(dessin).toMatch(/Case\([\s\S]*?Apparence\.Sombre/);

    // 2) Interrupteur dessiné et lecture de « sys » (appearance: auto) pour les interrupteurs et boutons « enfonce ».
    expect(peindre).toContain('public sealed class GlissiereTracee');
    expect(dessin).toContain('Systeme = B("sys")');
    expect(dessin).toMatch(/Interrupteur\([\s\S]*?GlissiereTracee/);
    expect(dessin).toMatch(/Bouton\([\s\S]*?Systeme[\s\S]*?GlissiereTracee/);
  });
});
