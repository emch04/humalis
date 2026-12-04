import { describe, it, expect } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { adressesDuServeur } from '../src/cibles/desktop/projet.js';
import { programme } from './analyse/aide.js';

// Les défauts trouvés par la revue de code du 2026-10-29, gardés par un test chacun.
const application = (source: string) => {
  const { application, diagnostics } = compiler(source);
  expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  return application!;
};

describe('revue de code — corrections', () => {

  it('le relais desktop ne capture jamais la page d’accueil « / »', () => {
    const { relais } = adressesDuServeur(
      application(programme('page "accueil" :', '>variable x = []', '>quand la page se charge :', '>>envoyer requete vers "/" dans x', '>texte "ok"')),
    );
    expect(relais).toEqual(['/api', '/auth']);
  });
});
