import { describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { codeDuMessage } from '../src/analyse/codes.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { genererProjetDesktop } from '../src/cibles/desktop/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { verifierPourLeStatique } from '../src/cibles/statique/projet.js';
import { verifierPourC } from '../src/cibles/c/projet.js';
import { genererProjetGodot } from '../src/cibles/godot/projet.js';
import { verifierPourLeProgramme } from '../src/cibles/programme/projet.js';
import { CARNET } from './agents-appareil-scenarios.js';
import { analyser } from '../src/lexer/lexer.js';
import { analyserSyntaxe } from '../src/parser/parser.js';
import { libelleEtape } from '../src/outils/rapport-tests.js';

/**
 * Étape IA6 (P14) : un agent sur l'appareil, déclaré en haut du fichier, dont les outils sont les fonctions du programme.
 */


const erreurs = (source: string) => compiler(source).diagnostics.filter((d) => d.gravite === 'erreur');
const application = (source: string) => {
  const r = compiler(source);
  expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  return r.application!;
};

/** Le carnet, avec ces lignes à la place du bloc de l'agent. */
const avecAgent = (lignes: string[], debut = `ia "locale" sur l'appareil`) =>
  CARNET.replace(`ia "locale" sur l'appareil`, debut).replace(
    /agent "coach" avec ia "locale" :\n(?: {4}.*\n)+/,
    `${lignes.join('\n')}\n`,
  );

describe('IA6 — P14 : langage, analyse et RI', () => {
  it('compile P14 exactement tel que validé, sans serveur', () => {
    const app = application(CARNET);
    expect(app.serveurs).toEqual([]);
    expect(app.agentsAppareil).toHaveLength(1);
    const agent = app.agentsAppareil![0]!;
    expect(agent).toMatchObject({
      nom: 'coach',
      ia: 'locale',
      consignes: "Tu aides à tenir un carnet d'entraînement.",
      maxEtapes: 10,
      memoire: false,
      ligne: 15,
    });
    expect(agent.outils.map((o) => o.nom)).toEqual(['ajouter_seance', 'seances_de_la_semaine']);
    expect(agent.outils[0]).toMatchObject({ parametres: [{ cle: 'sport', type: 'texte' }, { cle: 'minutes', type: 'nombre' }], rend: false });
    expect(agent.outils[1]).toMatchObject({ parametres: [], rend: true });
    // Le schéma de chaque décision : un outil de la liste avec ses arguments, ou la réponse.
    const branches = (agent.decision as { anyOf: Record<string, any>[] }).anyOf;
    expect(branches).toHaveLength(3);
    expect(branches[0]).toEqual({
      type: 'object',
      properties: {
        outil: { type: 'string', enum: ['ajouter_seance'] },
        arguments: {
          type: 'object',
          properties: { sport: { type: 'string' }, minutes: { type: 'number' } },
          required: ['sport', 'minutes'],
          additionalProperties: false,
        },
      },
      required: ['outil', 'arguments'],
      additionalProperties: false,
    });
    expect(branches[2]).toEqual({ type: 'object', properties: { reponse: { type: 'string' } }, required: ['reponse'], additionalProperties: false });

    // « parler a agent » vers un agent de l'appareil : aucune route, les outils dépliés dans la page.
    const action = app.ecrans[0]!.gestionnaires[0]!.actions[0] as any;
    expect(action).toMatchObject({ type: 'parlerAgent', agent: 'coach', appareil: true, variable: 'reponse' });
    expect(action.outils.map((o: any) => o.nom)).toEqual(['ajouter_seance', 'seances_de_la_semaine']);
    expect(action.outils[0].parametres.map((p: any) => p.cle)).toEqual(['sport', 'minutes']);
    expect(action.outils[0].corps.some((a: any) => a.type === 'ajout' && a.liste === 'seances')).toBe(true);
    expect(action.outils[1].corps.some((a: any) => a.type === 'rendre')).toBe(true);
  });

  it('reprend « au plus N etapes » et « se souvient des conversations » d’IA2', () => {
    const app = application(avecAgent([
      'agent "coach" avec ia "locale" :',
      '    consignes "Tu aides."',
      '    peut utiliser ajouter_seance',
      '    peut utiliser seances_de_la_semaine',
      '    au plus 5 etapes',
      '    se souvient des conversations',
    ]));
    expect(app.agentsAppareil![0]).toMatchObject({ maxEtapes: 5, memoire: true });
  });

  it('accepte une IA de l’appareil avec un modèle GGUF, et une IA avec repli sur le serveur', () => {
    const gguf = application(avecAgent(['agent "coach" avec ia "maison" :', '    consignes "Tu aides."', '    peut utiliser ajouter_seance', '    peut utiliser seances_de_la_semaine'], `ia "maison" sur l'appareil avec le modele "modeles/petit.gguf"`));
    expect(gguf.agentsAppareil![0]!.ia).toBe('maison');
    const repli = application(`${avecAgent(['agent "coach" avec ia "locale" :', '    consignes "Tu aides."', '    peut utiliser ajouter_seance', '    peut utiliser seances_de_la_semaine'], `ia "locale" sur l'appareil sinon sur le serveur`)}
serveur "carnet" :
    ia "locale"
    connecte peut demander a ia
    donnee note :
        texte : texte
    route "notes" :
        connecte peut lire note
`);
    expect(repli.agentsAppareil![0]!.ia).toBe('locale');
    expect(repli.iasAppareil![0]!.repliServeur).toBe(true);
  });

  it('un agent sans outil est une simple conversation', () => {
    const app = application(avecAgent(['agent "coach" avec ia "locale" :', '    consignes "Tu discutes."']).replace('fonction seances_de_la_semaine rend liste de seance :\n    rendre seances\n', ''));
    expect(app.agentsAppareil![0]!.outils).toEqual([]);
    expect((app.agentsAppareil![0]!.decision as { anyOf: unknown[] }).anyOf).toHaveLength(1);
    // Swift n'accepte pas « [] » pour un dictionnaire vide : l'application ne se construisait pas.
    const page = [...genererProjetApple(app, { nom: 'Sport', source: 'sport.humalis' }).fichiers.values()].find((c) => typeof c === 'string' && c.includes('outilsAgent: [String')) as string;
    expect(page).toContain('let outilsAgent: [String: OutilAgentHumalis] = [:]');
  });

  it('refuse chaque écriture fautive avec la ligne exacte et les codes HUM-3200+', () => {
    const coach = (lignes: string[]) => avecAgent(['agent "coach" avec ia "locale" :', ...lignes.map((l) => `    ${l}`)]);
    const cas: [string, number, string, string][] = [
      [avecAgent(['agent "coach" :', '    consignes "Tu aides."']), 15, 'HUM-3200', 'avec ia'],
      [avecAgent(['agent "coach" avec ia "ailleurs" :', '    consignes "Tu aides."']), 15, 'HUM-3201', 'ailleurs'],
      [avecAgent(['agent "coach" avec ia "classeur" :', '    consignes "Tu aides."'], `ia "locale" sur l'appareil\nia "classeur" sur l'appareil avec le modele "modeles/c.onnx"`), 16, 'HUM-3202', 'ONNX'],
      [coach(['peut utiliser ajouter_seance']), 15, 'HUM-2805', 'consignes'],
      [`${coach(['consignes "Tu aides."'])}\nagent "coach" avec ia "locale" :\n    consignes "Encore."\n`, coach(['consignes "Tu aides."']).split('\n').length + 1, 'HUM-3203', 'déjà déclaré'],
      [coach(['consignes "Tu aides."', 'peut utiliser ajouter_seanse']), 17, 'HUM-3204', 'ajouter_seance'],
      [coach(['consignes "Tu aides."', 'peut utiliser ajouter_seance', 'peut utiliser ajouter_seance']), 18, 'HUM-3207', 'deux fois'],
      [coach(['consignes "Tu aides."', 'peut lire seance']), 17, 'HUM-3208', 'fonctions du programme'],
      [coach(['consignes "Tu aides."', 'peut confier a agent "autre"']), 17, 'HUM-3209', 'confier'],
      [coach(['consignes "Tu aides."', 'au plus 2 euros par conversation']), 17, 'HUM-3210', 'euros'],
      [coach(['consignes "Tu aides."', 'au plus 0 etapes']), 17, 'HUM-3211', 'étapes'],
      [coach(['consignes "Tu aides."', 'au plus 51 etapes']), 17, 'HUM-3211', 'étapes'],
      [CARNET.replace('parler a agent "coach"', 'parler a agent "coahc"'), 27, 'HUM-3214', 'coach'],
    ];
    for (const [source, ligneAttendue, codeAttendu, fragment] of cas) {
      const e = erreurs(source);
      const trouve = e.find((d) => d.message.toLowerCase().includes(fragment.toLowerCase()));
      expect(trouve, `${codeAttendu} : « ${fragment} » introuvable dans : ${e.map((x) => `L${x.ligne}: ${x.message}`).join(' | ')}`).toBeDefined();
      expect(trouve!.ligne, `ligne pour ${codeAttendu}`).toBe(ligneAttendue);
      expect(codeDuMessage(trouve!.message), `code pour « ${trouve!.message} »`).toBe(codeAttendu);
    }
  });

  it('refuse les paramètres sans type ou d’un type que le schéma ne sait pas dire', () => {
    const sansType = CARNET.replace('fonction ajouter_seance avec sport (texte) et minutes (nombre) :', 'fonction ajouter_seance avec sport (texte) et minutes :');
    const e1 = erreurs(sansType).find((d) => d.message.includes('« minutes »') && d.message.includes('pas de type'));
    expect(e1?.ligne).toBe(17);
    expect(codeDuMessage(e1!.message)).toBe('HUM-3205');
    const typeListe = CARNET.replace('et minutes (nombre) :', 'et minutes (liste de nombres) :');
    const e2 = erreurs(typeListe).find((d) => d.message.includes('« minutes »') && d.message.includes('sait recevoir'));
    expect(e2?.ligne).toBe(17);
    expect(codeDuMessage(e2!.message)).toBe('HUM-3206');
  });

  it('refuse « peut utiliser <fonction> » dans un agent du serveur, et une fonction externe', () => {
    const serveur = `fonction double avec n (nombre) rend nombre :
    rendre n * 2

serveur "boutique" :
    ia
    donnee produit :
        nom : texte
    route "produits" :
        connecte peut lire produit
    agent "conseiller" :
        consignes "Tu aides."
        peut utiliser double
    route "aide" :
        connecte peut parler a agent "conseiller"
`;
    const e = erreurs(serveur).find((d) => d.message.includes('double'));
    expect(e?.ligne).toBe(12);
    expect(codeDuMessage(e!.message)).toBe('HUM-3212');

    const externe = CARNET.replace('fonction seances_de_la_semaine rend liste de seance :\n    rendre seances\n', 'utiliser bibliotheque "m" :\n    fonction seances_de_la_semaine avec x (nombre) rend nombre depuis "cbrt"\n');
    const e2 = erreurs(externe).find((d) => d.message.includes('seances_de_la_semaine'));
    expect(e2, erreurs(externe).map((d) => d.message).join(' | ')).toBeDefined();
    expect(codeDuMessage(e2!.message)).toBe('HUM-3213');
  });

  it('une fonction-outil qui rend une valeur lit les variables partagées, comme une fonction d’actions', () => {
    // Sans agent, « seances_de_la_semaine » serait une fonction de calcul qui ne voit pas « seances ».
    const app = application(CARNET);
    expect(app.fonctions.map((f) => f.nom)).not.toContain('seances_de_la_semaine');
  });
});

describe('IA6 — code produit par cible et refus avec la ligne', () => {
  it('le web et le bureau produisent agents-appareil.js et les outils dans la page', () => {
    const app = application(CARNET);
    const web = genererProjetMoteur(app, { nom: 'carnet', source: 'carnet.humalis' });
    const module = web.get('src/humalis/agents-appareil.js');
    expect(module).toBeDefined();
    expect(module).toContain('export async function parlerAgentAppareil');
    expect(module).toContain('ecartAuSchema');
    expect(module).toContain('DONNEE_');
    const page = [...web.entries()].find(([k]) => k.startsWith('src/couches/coach'))?.[1] ?? '';
    expect(page).toContain('parlerAgentAppareil(');
    expect(page).toContain('"ajouter_seance": async');
    const bureau = genererProjetDesktop(app, { nom: 'carnet', source: 'carnet.humalis' });
    expect(bureau.get('src/humalis/agents-appareil.js')).toBeDefined();
  });

  it('Apple produit AgentsAppareil.swift (même boucle, Foundation Models guidé)', () => {
    const app = application(CARNET);
    const { fichiers, diagnostics } = genererProjetApple(app, { nom: 'carnet', source: 'carnet.humalis' });
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const swift = [...fichiers.entries()].find(([k]) => k.endsWith('AgentsAppareil.swift'))?.[1];
    expect(swift).toBeDefined();
    expect(swift).toContain('func parlerOuEchouer');
    expect(swift).toContain('ecartAuSchemaAgent');
    expect(swift).toContain('DONNEE_');
    const page = [...fichiers.entries()].find(([k]) => k.endsWith('PageCoach.swift'))?.[1] ?? '';
    expect(page).toContain('AgentsAppareil.commun.parler(');
    const ia = [...fichiers.entries()].find(([k]) => k.endsWith('IaAppareil.swift'))?.[1] ?? '';
    expect(ia).toContain('ConversationFoundationModelsAgent');
    expect(ia).toContain('DynamicGenerationSchema(name: "decision_coach", anyOf:');
  });

  it('Android produit AgentsAppareil.kt (même boucle)', () => {
    const app = application(CARNET);
    const { fichiers, diagnostics } = genererProjetAndroid(app, { nom: 'carnet', source: 'carnet.humalis' });
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const kt = [...fichiers.entries()].find(([k]) => k.endsWith('AgentsAppareil.kt'))?.[1];
    expect(kt).toBeDefined();
    expect(kt).toContain('fun parlerOuEchouer');
    expect(kt).toContain('ecartAuSchemaAgent');
    const page = [...fichiers.entries()].find(([k]) => k.endsWith('PageCoach.kt'))?.[1] ?? '';
    expect(page).toContain('AgentsAppareil.parler(');
    const ia = [...fichiers.entries()].find(([k]) => k.endsWith('IaAppareil.kt'))?.[1] ?? '';
    expect(ia).toContain('class ConversationMlKitAgent');
    expect(ia).toContain('fun ouvrirConversationAgent');
  });

  it('Windows produit AgentsAppareil.cs ; le site statique, le C, le programme et Godot refusent l’agent avec sa ligne', () => {
    const app = application(CARNET);
    const win = genererProjetWindows(app, { nom: 'carnet', source: 'carnet.humalis' });
    expect(win.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    expect(win.fichiers.has('Humalis/AgentsAppareil.cs')).toBe(true);
    expect(win.fichiers.get('Humalis/IaAppareil.cs')).toContain('OuvrirConversationAgent');
    const surLAgent = (liste: { gravite: string; ligne?: number; message: string }[]) =>
      liste.some((d) => d.gravite === 'erreur' && d.ligne === 15 && d.message.includes('agent'));
    expect(surLAgent(verifierPourLeStatique(app))).toBe(true);
    expect(surLAgent(verifierPourC(app))).toBe(true);
    expect(surLAgent(verifierPourLeProgramme(app))).toBe(true);
    expect(surLAgent(genererProjetGodot(app, { nom: 'carnet', source: 'carnet.humalis' }).diagnostics)).toBe(true);
  });
});

describe('IA6 — « avec une ia simulee qui demande "ajouter_seance" avec sport "vélo" et minutes 30 »', () => {
  const tests = (source: string) => analyserSyntaxe(analyser(source)).tests ?? [];

  it('analyse les arguments de l’outil demandé (texte, nombre, booléen)', () => {
    const cas = tests(`test "t" de page "coach" :
    avec une ia simulee qui demande "ajouter_seance" avec sport "vélo" et minutes 30
    avec une ia simulee qui demande "noter" avec fait vrai et ecart -2.5
`);
    expect(cas[0]!.etapes[0]).toEqual({
      type: 'IaSimulee',
      geste: { genre: 'demande', outil: 'ajouter_seance', arguments: { sport: 'vélo', minutes: 30 } },
      ligne: 2,
    });
    expect(cas[0]!.etapes[1]).toEqual({
      type: 'IaSimulee',
      geste: { genre: 'demande', outil: 'noter', arguments: { fait: true, ecart: -2.5 } },
      ligne: 3,
    });
    expect(libelleEtape(cas[0]!.etapes[0]!)).toBe('avec une ia simulee qui demande "ajouter_seance" avec sport "vélo" et minutes 30');
  });

  it('le programme complet avec cet essai compile sans erreur', () => {
    const source = `${CARNET}
test "le coach note une séance" de page "coach" :
    avec une ia simulee qui demande "ajouter_seance" avec sport "vélo" et minutes 30
    avec une ia simulee qui repond "C'est noté."
    remplir champ "message" avec "J'ai fait 30 minutes de vélo"
    cliquer sur "Envoyer"
    verifier que texte "C'est noté." est visible
`;
    expect(erreurs(source)).toEqual([]);
  });

  it('refuse une forme mal écrite avec la forme attendue', () => {
    const forme = /qui demande "ajouter_seance" avec sport "vélo" et minutes 30/;
    const ligne = (fin: string) => () => tests(`test "t" de page "coach" :\n    avec une ia simulee qui demande "ajouter_seance" ${fin}\n`);
    expect(ligne('avec sport')).toThrow(forme);
    expect(ligne('avec sport "vélo" minutes 30')).toThrow(forme);
    expect(ligne('avec sport "vélo" et')).toThrow(forme);
    expect(ligne('avec "vélo"')).toThrow(forme);
    expect(ligne('avec sport "vélo" et sport "course"')).toThrow(/« sport » est donné deux fois/);
    expect(ligne('avec sport seances')).toThrow(forme);
  });
});
