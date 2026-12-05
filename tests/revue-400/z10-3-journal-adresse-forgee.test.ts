import { beforeAll, describe, expect, it } from 'vitest';
import { jouer, preparerServeur, type Releve } from './aide-essais.js';

/**
 * R400-Z10-3 (revue de sécurité de la 4.0.0, zone 10). Le journal de sécurité (les refus 401, 403 et 429) écrit comme
 * adresse du visiteur la PREMIÈRE adresse de X-Forwarded-For, quel que soit le réglage des relais : c'est le visiteur
 * qui l'écrit. La limite des connexions, elle, compte la bonne adresse. Un attaquant signe donc ses essais de
 * l'adresse de son choix (celle d'un autre, ou une nouvelle à chaque requête : le résumé des refus, borné à dix
 * mille lignes par minute, se remplit, et les refus suivants ne sont plus détaillés).
 * Le défaut est dans le pack : @astratra/security, src/auditLogger.js, « clientIp » (elle devrait lire req.ip, que
 * « trust proxy » règle). Il se corrige dans le dépôt du pack ; rien n'est contourné ici.
 */
describe('R400-Z10-3 : le journal de sécurité écrit l’adresse du visiteur, pas celle qu’il invente', () => {
  let r: Releve;

  beforeAll(() => {
    r = jouer('./z10-3-journal-adresse-forgee.mjs', [preparerServeur('./z10-terrain.humalis', 'z10-3')]);
  }, 900_000);

  it('le témoin : la limite des connexions ne se laisse pas tromper (dix essais, puis 429)', () => {
    expect((r.sansRelais as { limite: number }).limite).toBe(2);
    expect((r.derriereUnRelais as { limite: number }).limite).toBe(2);
  });

  // Corrigé dans @astratra/security 1.18.1. Node écrit une adresse IPv4 sous sa forme IPv6 (« ::ffff:127.0.0.1 ») :
  // c'est la même adresse, jamais celle que le visiteur a écrite.
  const sansPrefixe = (adresses: string[]) => adresses.map((a) => a.replace(/^::ffff:/, ''));
  it('sans relais, le journal écrit l’adresse de la connexion', () => {
    expect(sansPrefixe((r.sansRelais as { journal: string[] }).journal)).toEqual(['127.0.0.1']);
  });

  it('derrière un relais, le journal écrit l’adresse ajoutée par le relais', () => {
    expect(sansPrefixe((r.derriereUnRelais as { journal: string[] }).journal)).toEqual(['198.51.100.9']);
  });
});
