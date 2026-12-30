/** Numéro 2 : « champ date » et « champ heure » sur Android offrent DatePicker et TimePicker Material 3 tout en gardant la saisie clavier (AAAA-MM-JJ, HH:MM). */
import { describe, expect, it } from 'vitest';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { compiler } from '../src/compilateur.js';
import { compilerCompose, manqueCompose } from './aide-compose.js';

const CSS = `.champ { display:flex; flex-direction:column; gap:6px; padding:12px; }
.champ input { padding:10px 12px; border:1px solid #cbd5e1; border-radius:8px; background:#fff; color:#0f172a; }`;

function produire(source: string, avecCss = true) {
  const { application, diagnostics } = compiler(source);
  expect(diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
  const { fichiers } = genererProjetAndroid(application!, {
    nom: 'EssaiDateHeure',
    source: 'essai.humalis',
    ...(avecCss ? { fichiersStyle: new Map([['./e.css', CSS]]) } : {}),
  } as never);
  const tout = new Map([...fichiers].map(([c, t]) => [c, String(t)]));
  const lire = (nom: string) => [...tout].find(([c]) => c.endsWith(`/${nom}.kt`))?.[1] ?? '';
  return { tout, lire };
}

const SOURCE_DESSINEE = `utiliser style "./e.css"

langues :
    francais
    anglais

page "accueil" en pleine fenetre dessinee pour 1440 par 900 :
    formulaire "Réserver" :
        champ date "Départ" avec style "champ"
        champ heure "Horaire" avec style "champ"
        bouton "Valider"
    quand le formulaire "Réserver" est soumis :
        afficher "Envoyé"
`;

const SOURCE_ORDINAIRE = `page "accueil" :
    champ date "Départ"
    champ heure "Horaire"
`;

describe('Android : champ date et champ heure (numéro 2)', () => {
  it('page dessinée : ouvre DatePicker et TimePicker Material 3, garde AAAA-MM-JJ et HH:MM et permet la saisie clavier avec « : » et « - »', () => {
    const { lire } = produire(SOURCE_DESSINEE);
    const page = lire('PageAccueil');
    const dessin = lire('Dessin');
    const interfaceKt = lire('Interface');
    const icones = lire('Icones');

    expect(page).not.toContain('KeyboardType.Number');
    expect(page).toContain('KeyboardType.Ascii');
    expect(page).toMatch(/SaisieDessinee\([^\n]*"Départ"[^\n]*choixDateHeure = "date"[^\n]*iconeChoix = Icones\.calendrier/);
    expect(page).toMatch(/SaisieDessinee\([^\n]*"Horaire"[^\n]*choixDateHeure = "heure"[^\n]*iconeChoix = Icones\.horloge/);

    expect(icones).toContain('val calendrier');
    expect(icones).toContain('val horloge');

    expect(dessin).toContain('ChoixDateHumalis(');
    expect(dessin).toContain('ChoixHeureHumalis(');
    expect(interfaceKt).toContain('DatePickerDialog(');
    expect(interfaceKt).toContain('DatePicker(');
    expect(interfaceKt).toContain('TimePicker(');
    expect(interfaceKt).toContain('"%04d-%02d-%02d"');
    expect(interfaceKt).toContain('"%02d:%02d"');
    expect(interfaceKt).toContain('ZoneOffset.UTC');
  });

  it('page ordinaire : propose aussi le sélecteur Material 3 et un clavier complet', () => {
    const { lire } = produire(SOURCE_ORDINAIRE, false);
    const page = lire('PageAccueil');
    expect(page).not.toContain('KeyboardType.Number');
    expect(page).toContain('KeyboardType.Ascii');
    expect(page).toContain('BoutonDateHeureHumalis("date"');
    expect(page).toContain('BoutonDateHeureHumalis("heure"');
  });

  it.skipIf(manqueCompose() !== null)('le Kotlin produit se compile avec Compose', () => {
    expect(compilerCompose(produire(SOURCE_DESSINEE).tout)).toEqual([]);
    expect(compilerCompose(produire(SOURCE_ORDINAIRE, false).tout)).toEqual([]);
  }, 300_000);
});
