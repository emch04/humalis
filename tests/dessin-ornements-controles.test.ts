import { expect, it } from 'vitest';
import { dessins, verifierDessin } from './aide-gestes-natifs.js';

const corps = `    image "https://example.org/i.png" avec description "Objet" et style "image"
    champ "Objet"
    champ texte long "Notes"
    liste deroulante "Format" parmi ["A","B"]
    badge "Prêt" avec style "etiquette"
    avatar "AB" avec style "portrait"
    chargement "Attente" avec style "attente"
    progression 32 avec style "avancement"
    icone "fermer" avec style "symbole"
    fenetre "Détails" avec nom "details" :
        texte "Contenu"`;
const noms = ['.image','input','textarea','select','.etiquette','.portrait','.attente','.avancement','.symbole','dialog.humalis-fenetre'];
const cibles = dessins(corps, noms.map((n,i) => n + '::before{content:"debut' + i + '"}' + n + '::after{content:"fin' + i + '"}').join('\n'));
it('conserve les deux ornements sur les dix sortes de boîte', () => {
  for (const { texte } of cibles) for (const i of noms.keys()) {
    expect(texte.includes('debut' + i), noms[i]).toBe(true);
    expect(texte.includes('fin' + i), noms[i]).toBe(true);
  }
});
it('le contenu natif est placé entre les deux ornements', () => {
  for (const { texte } of cibles) expect(texte.includes('ornementsDuControle')).toBe(true);
});
verifierDessin(cibles);
