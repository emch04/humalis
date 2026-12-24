import { describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';

/**
 * L'extension des widgets reprend tout le code de l'application, mais n'a pas de fenêtre : Xcode y refuse « UIApplication.shared ».
 * Les essais ne construisent pas l'application entière ; celui-ci relit donc chaque fichier comme Xcode le fera pour l'extension.
 */
const vrai = (condition: string): boolean => {
  const js = condition
    .replace(/\bos\((\w+)\)/g, (_, s: string) => String(s === 'iOS'))
    .replace(/\bcanImport\((\w+)\)/g, (_, m: string) => String(m !== 'AppKit' && m !== 'WatchKit'))
    .replace(/\btargetEnvironment\(\w+\)/g, 'false')
    .replace(/\b(?:swift|compiler)\([^)]*\)/g, 'true')
    .replace(/\bHUMALIS_(\w+)\b/g, (_, n: string) => String(['WIDGETS', 'SANS_FENETRE', 'AUTRE_CIBLE'].includes(n)))
    .replace(/\bDEBUG\b/g, 'true');
  expect(js, condition).toMatch(/^[\s!&|()]*(?:(?:true|false)[\s!&|()]*)+$/);
  return new Function(`return ${js}`)() as boolean;
};
const compileDansLExtension = (code: string): string[] => {
  const pile: { ici: boolean; deja: boolean }[] = [];
  return code.split('\n').filter((ligne) => {
    const l = ligne.trim(), haut = pile.at(-1);
    if (l.startsWith('#if ')) { const v = vrai(l.slice(4)); pile.push({ ici: v, deja: v }); } else if (l.startsWith('#elseif ')) { const v = !haut!.deja && vrai(l.slice(8)); pile[pile.length - 1] = { ici: v, deja: haut!.deja || v }; } else if (l.startsWith('#else')) pile[pile.length - 1] = { ici: !haut!.deja, deja: true };
    else if (l.startsWith('#endif')) pile.pop();
    else return !l.startsWith('//') && pile.every((p) => p.ici);
    return false;
  });
};

const SOURCE = `serveur "api" :
    donnee note par compte :
        texte : texte
    route "notes" :
        connecte peut lire note
        connecte peut creer note

variable total = 3 avec partagee et memorisee
variable notes = [] avec partagee

widget "Total" avec taille petite :
    texte "{total}"

page "accueil" reservee a connecte sinon vers "connexion" :
    titre "Accueil"
    variable ok = faux
    champ texte "Mot"
    bouton "Ouvrir"
    bouton "Prévenir"
    quand la page se charge :
        envoyer requete vers "notes" dans notes
        verifier identite :
            changer ok par vrai
    quand l'utilisateur clique sur "Prévenir" :
        activer notifications
        copier "x"
        vibrer

page "connexion" :
    titre "Connexion"
`;

describe('l’extension des widgets', () => {
  it('ne compile aucun appel que seule une application avec fenêtre peut faire', () => {
    const { application, diagnostics } = compiler(SOURCE);
    expect(diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
    const { fichiers } = genererProjetApple(application!, { nom: 'essai', source: 'essai.humalis', equipe: 'EQUIPE1234', serveur: 'https://exemple.org' });
    const fautes = [...fichiers].filter(([f]) => f.endsWith('.swift')).flatMap(([f, t]) => compileDansLExtension(String(t)).filter((l) => /UIApplication\.shared|\.modifier\(SuivreLeLienHumalis/.test(l)).map((l) => `${f} : ${l.trim()}`));
    expect(fautes).toEqual([]);
  });
});
