import { describe, it, expect } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererProjetServeur } from '../src/cibles/serveur/projet.js';
import { programme } from './analyse/aide.js';

// Le journal de sécurité du serveur produit : sous une attaque, chaque refus (401, 403, 429) écrivait un événement de huit
// lignes (250 Mo de journal en quarante secondes, défaut trouvé par les bancs du 1er décembre 2026). Le premier refus
// d'une adresse s'écrit tout de suite ; les suivants sont comptés et résumés en une ligne chaque minute.

const serveur = () => {
  const { application } = compiler(programme('serveur "salut" :', '>donnee message :', '>>texte : texte', '>route "messages" :', '>>tout le monde peut lire message'));
  return genererProjetServeur(application!.serveurs[0]!, { nom: 'salut', source: 'salut.humalis' }).get('src/serveur.ts')!;
};

describe('le journal de sécurité du serveur produit', () => {
  it('passe par un journal qui regroupe les refus répétés', () => {
    const code = serveur();
    expect(code).toContain('securityAudit: { log: journalDeSecurite }');
    expect(code).toContain("ecrireSecurite('security_event', details)");
    expect(code).toContain("ecrireSecurite('security_event_repeated'");
    expect(code).toContain('refusDeSecurite.size >= 10_000');
  });

  it('écrit le premier refus, compte les suivants, et les résume en une ligne', () => {
    const code = serveur();
    const debut = code.indexOf('const refusDeSecurite');
    const fin = code.indexOf('const serveur = createSaasApp(');
    const lignes: string[] = [];
    const minuteries: (() => void)[] = [];
    // Le morceau produit, en JavaScript : les types TypeScript retirés, console.warn et setInterval simulés.
    const morceau = code
      .slice(debut, fin)
      .replace(/new Map<[^>]*>>?\(\)/, 'new Map()')
      .replace(/let resumeDeSecurite: [^;]*;/, 'let resumeDeSecurite;')
      .replace(/\((\w+): string, (\w+): object\)/g, '($1, $2)')
      .replace(/ as Record<string, unknown>/g, '');
    const journal = new Function('console', 'setInterval', 'clearInterval', `${morceau}\nreturn journalDeSecurite;`)(
      { warn: (l: string) => lignes.push(l) },
      (f: () => void) => {
        minuteries.push(f);
        return { unref() {} };
      },
      () => undefined,
    ) as (e: string, d: object) => void;
    for (let i = 0; i < 1000; i++) journal('security_event', { status: 429, method: 'GET', path: '/api/messages', ip: '203.0.113.7', requestId: String(i) });
    expect(lignes).toHaveLength(1);
    expect(lignes[0]).toContain('security_event {"status":429');
    minuteries[0]!();
    expect(lignes).toHaveLength(2);
    expect(lignes[1]).toContain('security_event_repeated');
    expect(lignes[1]).toContain('"count":999');
  });
});
