/** Pages dessinées, iPhone et Android : le texte d'un graphique prend la taille que le CSS lui donne ; sans règle, les 14 unités du site. */
import { expect, it } from 'vitest';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { compiler } from '../src/compilateur.js';

const { application } = compiler('utiliser style "./e.css"\n\npage "accueil" dessinee pour 390 par 800 :\n    variable points = [3, 8, 2]\n    graphique en courbe points avec description "Erreurs"\n');
const options = { nom: 'Essai', source: 'a.humalis', fichiersStyle: new Map([['./e.css', 'body{font-size:18px}.humalis-graphique-graduation{font-size:13px}']]) };
const cibles = { iPhone: genererProjetApple, Android: genererProjetAndroid };

it.each(Object.entries(cibles))('%s', (cible, generer) => {
  const tout = [...(generer as (a: unknown, o: unknown) => { fichiers: Map<string, unknown> })(application!, options).fichiers].filter(([n]) => /\.(swift|kt)$/.test(n)).map(([, t]) => String(t)).join('\n');
  const tailleDe = (cle: string) => {
    const nom = new RegExp(`"${cle}"(?::| to) (?:[\\w.]*varianteHumalis\\()?StylesDessines\\.(\\w+)`).exec(tout)![1];
    return /\\?"t\\?":([\d.]+)/.exec(new RegExp(`\\b${nom}\\b[^\\n]*= [^\\n]*`).exec(tout)![0])?.[1];
  };
  // Android range ses styles dans une table numérotée : les mêmes, lus ici dans le projet pour iPhone.
  if (cible === 'iPhone') expect(['l:graduation', 'l:etiquette'].map(tailleDe)).toEqual(['13', '14']);
  // Le dessin lit la taille du style, et n'impose plus la sienne.
  expect(tout).toMatch(/let taille = CGFloat\(s\.map \{ \$0\.t \?\? 16 \} \?\? g\.taille\) \* k|\(s \?: StyleDessine\.racine\.avec\("t" to g\.taille\)\)\.avec\("li" to null, "lp" to null\)/);
});
