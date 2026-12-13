import { analyser } from '../../lexer/lexer.js';
import type { Token } from '../../lexer/types.js';
import { MOTS_EN_TETE, OPTIONS } from '../../vocabulaire/coloration.js';
import { normaliser } from '../../vocabulaire/normaliser.js';

const enTete = new Set(MOTS_EN_TETE);
const options = new Set(OPTIONS);
const FINS = new Set(['FIN_LIGNE', 'INDENT', 'DEDENT', 'FIN_FICHIER']);

/**
 * Un mot que le lexer rend comme un nom est du langage à deux places, comme dans les éditeurs (src/vocabulaire/coloration.ts) :
 * en tête de ligne (« route », « modeles »), et en option après « avec » ou « et » (« couleur »). Suivi de « = », « ( », « . »,
 * ou de « : » et d'une valeur, c'est un nom de l'auteur ; avec une majuscule devant « avec », c'est un composant.
 */
function motALaPlace(tokens: readonly Token[], i: number): boolean {
  const t = tokens[i]!, avant = tokens[i - 1], apres = tokens[i + 1];
  if (t.type !== 'IDENTIFIANT') return false;
  const mot = normaliser(t.original ?? t.valeur);
  const apresVal = apres && !FINS.has(apres.type) ? apres.valeur : undefined;
  if (avant && avant.ligne === t.ligne && !FINS.has(avant.type)) return avant.type === 'MOT_CLE' && (avant.valeur === 'avec' || avant.valeur === 'et') && options.has(mot) && !['.', '(', '+', '-', '*', '/', 'est', 'sont'].includes(apresVal ?? '');
  if (!enTete.has(mot)) return false;
  if (/^\p{Lu}/u.test(t.original ?? t.valeur) && (apresVal === undefined || apresVal === 'avec')) return false;
  if (apresVal !== undefined && /^(?:[=(.,[*/]|[+-]=?)$/.test(apresVal)) return false;
  return !(apresVal === ':' && tokens[i + 2] !== undefined && !FINS.has(tokens[i + 2]!.type));
}

const echapper = (texte: string) => texte.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

/** Colore un exemple Humalis valide ; un exemple incomplet reste lisible sans couleur. */
export function colorerCodeHumalis(code: string, langage?: string): string {
  if (langage !== 'humalis') return echapper(code);
  try {
    const tokens = analyser(code);
    const lignes = code.split('\n');
    const debuts: number[] = [];
    let offset = 0;
    for (const ligne of lignes) { debuts.push(offset); offset += ligne.length + 1; }
    const plages: { debut: number; fin: number; classe: string }[] = [];
    for (const [i, token] of tokens.entries()) {
      const mot = token.type === 'MOT_CLE' || motALaPlace(tokens, i);
      if (!mot && token.type !== 'CHAINE' && token.type !== 'NOMBRE') continue;
      const debut = debuts[token.ligne - 1] + token.colonne - 1;
      let fin = debut + (token.original ?? token.valeur).length;
      // Un texte s'arrête où le lexer l'a fermé (le code entre accents graves et {code "…"} compris).
      if (token.type === 'CHAINE' && token.longueur !== undefined) fin = debut + token.longueur;
      plages.push({ debut, fin, classe: mot ? 'mot' : token.type === 'CHAINE' ? 'texte' : 'nombre' });
    }
    for (let index = 0; index < lignes.length; index++) {
      const ligne = lignes[index];
      for (let colonne = 0; colonne < ligne.length; colonne++) {
        const debut = debuts[index] + colonne;
        if (ligne[colonne] === '#' && !plages.some((p) => p.debut <= debut && debut < p.fin)) {
          plages.push({ debut, fin: debuts[index] + ligne.length, classe: 'commentaire' });
          break;
        }
      }
    }
    plages.sort((a, b) => a.debut - b.debut);
    let rendu = '';
    let position = 0;
    for (const plage of plages) {
      if (plage.debut < position) continue;
      rendu += echapper(code.slice(position, plage.debut));
      rendu += `<span class="humalis-code-${plage.classe}">${echapper(code.slice(plage.debut, plage.fin))}</span>`;
      position = plage.fin;
    }
    return rendu + echapper(code.slice(position));
  } catch {
    return echapper(code);
  }
}
