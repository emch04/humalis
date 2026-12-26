import { describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';

const produire = (source: string) => {
  const { application } = compiler(source);
  const { fichiers } = genererProjetAndroid(application!, { nom: 'Essai', source: 'a.humalis' } as never);
  const lire = (nom: string) => [...fichiers].find(([f]) => f.endsWith(`/${nom}`))?.[1] as string | undefined;
  return { fichiers, lire };
};

/** Compose ferme l'application quand l'écran lit un état créé sur un autre fil pendant qu'il se compose. */
describe('Android : les états de l’écran existent avant tout le reste', () => {
  const app = produire('variable nom = "a" avec partagee\npage "accueil" :\n    texte nom\n    bouton "x"\n    quand l\'utilisateur clique sur "x" :\n        afficher "ok"\n');

  it('la première ligne du démarrage les crée tous', () => {
    const activite = app.lire('MainActivity.kt')!;
    const depart = activite.slice(activite.indexOf('super.onCreate(savedInstanceState)'), activite.indexOf('setContent {'));
    expect(depart.split('\n')[1]!.trim()).toBe('Appli.contexte = applicationContext');
    expect(depart.split('\n')[2]!.trim()).toBe('EtatsPrets.preparer()');
  });

  it('aucun objet qui tient un état n’est oublié', () => {
    const attendus = [...app.fichiers].filter(([f]) => f.endsWith('.kt')).flatMap(([, code]) => [...String(code).matchAll(/^(?:internal )?object (\w+)[^\n]*\{\n([\s\S]*?)^\}/gm)].filter((m) => /^ {4}[^\n]*mutableState\w*Of/m.test(m[2]!)).map((m) => m[1]!));
    expect(attendus).toContain('Partage');
    expect(attendus).toContain('Messages');
    for (const objet of attendus) expect(app.lire('EtatsPrets.kt')).toMatch(new RegExp(`\\b${objet}\\b`));
  });

  it('une application sans aucun état n’a rien à préparer', () => {
    const vide = produire('page "accueil" :\n    texte "a"\n');
    if (vide.lire('EtatsPrets.kt') === undefined) expect(vide.lire('MainActivity.kt')).not.toContain('EtatsPrets');
  });
});
