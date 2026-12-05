import { beforeAll, describe, expect, it } from 'vitest';
import { jouer, preparerServeur, type Releve } from './aide-essais.js';

/**
 * Les phrases validées le 5 déc. (« unique », « index sur », « en secret », « en file d'attente », « avant chaque
 * requete », « (avant "…") ») sur un vrai serveur produit lancé en production, dans SQLite et dans chaque vraie base de
 * l'environnement (HUMALIS_ESSAI_POSTGRES, _MYSQL, _MARIADB, _DOCUMENTS). La base est lue directement, comme un voleur
 * de disque le ferait.
 */
const GENRES = [
  ['sqlite', 'oui'],
  ['postgres', process.env.HUMALIS_ESSAI_POSTGRES],
  ['mysql', process.env.HUMALIS_ESSAI_MYSQL],
  ['mariadb', process.env.HUMALIS_ESSAI_MARIADB],
  ['documents', process.env.HUMALIS_ESSAI_DOCUMENTS],
] as const;

let dossiers: [string, string];
beforeAll(() => {
  dossiers = [preparerServeur('./langage-v1.humalis', 'langage-v1'), preparerServeur('./langage-v2.humalis', 'langage-v2')];
}, 900_000);

describe.each(GENRES.filter(([, adresse]) => adresse))('les phrases du 5 déc. sur un vrai serveur produit (%s)', (genre) => {
  let r: Releve;
  beforeAll(() => {
    r = jouer('./langage-bases.mjs', [dossiers[0], dossiers[1], genre]);
  }, 900_000);

  it('le scénario va au bout', () => {
    expect(r.erreur).toBeUndefined();
  });

  it('« unique » : un doublon répond 409, et deux créations simultanées n’en gardent qu’une', () => {
    expect(r.creation).toMatchObject({ s: 201 });
    expect(r.doublon).toBe(409);
    expect(r.course).toEqual([201, 409]);
  });

  it('« index sur » et « unique » créent leurs index dans la base', () => {
    const index = (r.brut as { index: string[] }).index.join('\n');
    expect(index).toMatch(/email/i);
    expect(index).toMatch(/ville/i);
  });

  it('« en secret » : la valeur n’est jamais en clair dans la base, et se relit en clair par l’application', () => {
    expect(r.brut).toMatchObject({ enClair: false, lu: true });
    expect(r.creation).toMatchObject({ telephoneRelu: '0611223344-secret' });
    expect(r.liste).toMatchObject({ telephone: '0611223344-secret' });
  });

  it('« en file d’attente » : une trace par client créé, ni plus ni moins, même avec deux exemplaires', () => {
    const f = r.file as { attendues: number; traces: number };
    expect(f.traces).toBe(f.attendues);
  });

  it('« avant chaque requete vers "notes" » : refuse la vieille version, laisse les autres, et passe après la sécurité', () => {
    expect(r.avant).toMatchObject({ vieille: 426, neuve: 200, autreRoute: 200 });
    expect((r.avant as { sansDroit: number }).sansDroit).toBe(403);
  });

  it('« (avant "…") » : les fiches gardent leur valeur sous le nouveau nom, et un second démarrage ne rejoue rien', () => {
    expect(r.migration1).toMatchObject({ commune: 'Lyon', ville: null, telephone: '0611223344-secret' });
    expect(r.migration2).toEqual(r.migration1);
    expect((r.indexV2 as string[]).join('\n')).toMatch(/commune/i);
  });
});
