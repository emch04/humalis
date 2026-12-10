import { describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererProjetServeur } from '../src/cibles/serveur/projet.js';
import { diagnosticEnJson } from '../src/analyse/json.js';

const code = (d: Parameters<typeof diagnosticEnJson>[0]) => diagnosticEnJson(d, 'essai.humalis').code;

/**
 * Avant IA9 : la phrase validée « peut utiliser les outils de "meteo" avec accord » (et « avec accord de gerant ») dans
 * un agent du serveur. Chaque appel d'un outil du serveur MCP extérieur attend un accord humain (file d'accords d'IA2).
 * Vérifie la grammaire, l'analyse, la RI, chaque refus avec sa ligne, et le code produit.
 */

const base = (agent: string, extra = '') => `serveur "boutique" :
    roles gerant
    ia
    donnee produit :
        nom : texte
    route "produits" :
        tout le monde peut lire produit

    agent "conseiller" :
        consignes "Tu aides les clients."
        peut lire produit
${agent}

    route "aide" :
        connecte peut parler a agent "conseiller"
${extra}`;

const erreurs = (source: string) =>
  compiler(source)
    .diagnostics.filter((d) => d.gravite === 'erreur')
    .map((d) => `L${d.ligne}: ${d.message}`);

const application = (source: string) => {
  const { application: a, diagnostics } = compiler(source);
  expect(diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
  return a!;
};

describe('« peut utiliser les outils de "…" avec accord » (grammaire, analyse, RI)', () => {
  it('compile « avec accord » : accord de la personne pour qui l’agent agit', () => {
    const app = application(base('        peut utiliser les outils de "meteo" avec accord'));
    const agent = app.serveurs[0]!.agents!.find((a) => a.nom === 'conseiller')!;
    expect(agent.outils).toEqual([
      { genre: 'lire', donnee: 'produit' },
      { genre: 'mcp', source: 'meteo', accord: 'personne' },
    ]);
  });

  it('compile « avec accord de gerant » : accord d’un rôle', () => {
    const app = application(base('        peut utiliser les outils de "meteo" avec accord de gerant'));
    const agent = app.serveurs[0]!.agents!.find((a) => a.nom === 'conseiller')!;
    expect(agent.outils[1]).toEqual({ genre: 'mcp', source: 'meteo', accord: 'gerant' });
  });

  it('sans « avec accord », rien ne change (P15 d’IA3)', () => {
    const app = application(base('        peut utiliser les outils de "meteo"'));
    expect(app.serveurs[0]!.agents![0]!.outils[1]).toEqual({ genre: 'mcp', source: 'meteo' });
  });

  it('refuse « avec » sans « accord », avec la ligne (HUM-3500)', () => {
    const src = base('        peut utiliser les outils de "meteo" avec');
    const { diagnostics } = compiler(src);
    const e = diagnostics.find((d) => d.gravite === 'erreur')!;
    expect(e.ligne).toBe(12);
    expect(e.message).toContain('peut utiliser les outils de "meteo" avec accord');
    expect(code(e)).toBe('HUM-3500');
    const src2 = base('        peut utiliser les outils de "meteo" avec prudence');
    expect(erreurs(src2)[0]).toContain('L12:');
    expect(code(compiler(src2).diagnostics.find((d) => d.gravite === 'erreur')!)).toBe('HUM-3500');
  });

  it('refuse un rôle inconnu dans « avec accord de … », avec la ligne', () => {
    const msgs = erreurs(base('        peut utiliser les outils de "meteo" avec accord de directeur'));
    expect(msgs).toHaveLength(1);
    expect(msgs[0]).toMatch(/^L12: .*« avec accord de directeur ».*le rôle « directeur » n’est pas déclaré/);
  });

  it('refuse « avec accord » sans rôle dans un agent appelé par une tâche planifiée (HUM-3501)', () => {
    const src = `serveur "boutique" :
    roles gerant
    ia
    donnee produit :
        nom : texte
    route "produits" :
        tout le monde peut lire produit
    agent "veilleur" :
        consignes "Tu surveilles."
        peut lire produit
        peut utiliser les outils de "meteo" avec accord
    tous les jours a 7 h :
        demander a agent "veilleur" "Résume" dans resume
`;
    const { diagnostics } = compiler(src);
    const e = diagnostics.filter((d) => d.gravite === 'erreur');
    expect(e).toHaveLength(1);
    expect(e[0]!.ligne).toBe(11);
    expect(e[0]!.message).toContain('précisez quel rôle donne son accord pour les outils de « meteo »');
    expect(code(e[0]!)).toBe('HUM-3501');
    // Avec un rôle, c'est permis.
    application(src.replace('avec accord\n', 'avec accord de gerant\n'));
  });

  it('suit aussi la délégation : un agent confié par une tâche planifiée', () => {
    const src = `serveur "boutique" :
    roles gerant
    ia
    donnee produit :
        nom : texte
    route "produits" :
        tout le monde peut lire produit
    agent "meteorologue" :
        consignes "Tu donnes la météo."
        peut utiliser les outils de "meteo" avec accord
    agent "veilleur" :
        consignes "Tu surveilles."
        peut lire produit
        peut confier a agent "meteorologue"
    tous les jours a 7 h :
        demander a agent "veilleur" "Résume" dans resume
`;
    const e = compiler(src).diagnostics.filter((d) => d.gravite === 'erreur');
    expect(e.map((d) => [d.ligne, code(d)])).toEqual([[10, 'HUM-3501']]);
  });
});

describe('« … avec accord » : le code produit', () => {
  it('passe l’accord au module des agents et le dit dans le LISEZMOI', () => {
    const app = application(base('        peut utiliser les outils de "meteo" avec accord de gerant'));
    const fichiers = genererProjetServeur(app.serveurs[0]!, { nom: 'boutique', source: 'boutique.humalis' });
    const serveur = fichiers.get('src/serveur.ts')!;
    expect(serveur).toContain(`{ genre: 'mcp' as const, source: "meteo", accord: "gerant" }`);
    // La file d'accords globale est ouverte (le gérant tranche depuis l'application).
    expect(serveur).toContain("app.use('/auth/agents/accords'");
    expect(fichiers.get('LISEZMOI.md')).toMatch(/« meteo » .*avec accord/s);
  });
});
