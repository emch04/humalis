import { describe, expect, it } from 'vitest';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { compiler } from '../src/compilateur.js';
import { compilerCompose, manqueCompose } from './aide-compose.js';

// « vibration legere au toucher » : une phrase en haut de l'application, et chaque bouton, lien ou carte se sent sous le doigt.
const source = (phrase: string) => `${phrase}\nutiliser style "./e.css"\n\npage "accueil" dessinee pour 390 par 844 :\n    variable dit = "rien"\n    texte dit\n    bouton "Aller"\n    quand l'utilisateur clique sur "Aller" :\n        changer dit par "touché"\n`;
const produire = (generer: unknown, phrase: string): Map<string, string> => {
  const { application, diagnostics } = compiler(source(phrase));
  expect(diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
  return new Map([...(generer as (a: unknown, o: unknown) => { fichiers: Map<string, unknown> })(application, { nom: 'Essai', source: 'a.humalis', fichiersStyle: new Map([['./e.css', 'button{color:red}']]) }).fichiers].map(([c, t]) => [c, String(t)]));
};
const tout = (f: Map<string, string>) => [...f.values()].join('\n');
const PHRASE = 'vibration legere au toucher';
const erreur = (phrase: string) => { try { return compiler(source(phrase)).diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message).join(' '); } catch (e) { return (e as Error).message; } };

describe('vibration legere au toucher', () => {
  it('se lit seule, une fois, en entier', () => {
    expect(compiler(source(PHRASE)).application!.vibrationAuToucher).toEqual({ ligne: 1 });
    expect(erreur('vibration legere')).toContain('vibration legere au toucher');
    expect(erreur(`${PHRASE} fort`)).toContain('seul sur sa ligne');
    expect(erreur(`${PHRASE}\n${PHRASE}`)).toContain('qu’une fois');
  });
  it('laisse « vibration » libre ailleurs', () => {
    expect(compiler('page "a" :\n    variable vibration = 2\n    texte "{vibration}"\n').diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  });
  it('Android : la page et les fenêtres écoutent, après tout le monde ; sans la phrase, rien', () => {
    const avec = tout(produire(genererProjetAndroid, PHRASE)), sans = tout(produire(genererProjetAndroid, ''));
    expect(avec).toContain('setContent { VibrationHumalis { ApplicationHumalis() } }');
    expect(avec).toMatch(/auToucherDesCouches = \{ Modifier\.vibrationAuToucher/);
    expect(avec).toMatch(/!bouge && ici\.isConsumed/);
    expect(sans).not.toContain('performHapticFeedback(HapticFeedbackConstants.CONTEXT_CLICK)');
  });
  it('iPhone : chaque bouton commence par le retour ; sans la phrase, rien', () => {
    expect(tout(produire(genererProjetApple, PHRASE))).toMatch(/Button \{ (if GlissementHumalis\.libre \{ )?VibrationHumalis\.toucher\(\); /);
    expect(tout(produire(genererProjetApple, ''))).not.toContain('VibrationHumalis');
  });
  it.skipIf(manqueCompose())('le Kotlin produit se compile', () => expect(compilerCompose(produire(genererProjetAndroid, PHRASE) as never)).toEqual([]), 300_000);
});
