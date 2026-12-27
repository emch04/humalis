/** Page dessinée : « action en glissant » fait glisser la ligne, et un geste vers la droite laisse défiler la page et passer l'autre sens. */
import { describe, expect, it } from 'vitest';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { compiler } from '../src/compilateur.js';
import { pourLaCible } from '../src/ri/plateforme.js';

const source = (dedans: boolean) => `utiliser style "./p.css"

page "accueil" en pleine fenetre dessinee pour 1440 par 900 :
    variable noms = ["un", "deux"]
    variable dit = "rien"
    titre "Notifications {dit}"
    bloc avec style "liste" :
        pour chaque nom dans noms :
            bloc "ligne" avec style "ligne" :
                texte nom${dedans ? '\n                action en glissant "Supprimer" avec icone "corbeille" :\n                    changer dit par "supprimer {nom}"' : ''}${dedans ? '' : '\n            action en glissant "Supprimer" avec icone "corbeille" :\n                changer dit par "supprimer {nom}"'}
            quand l'utilisateur glisse vers la droite sur "ligne" :
                changer dit par "lue {nom}"
`;
const produire = (g: unknown, dedans: boolean, fichier: string) => {
  const { application, diagnostics } = compiler(source(dedans));
  expect(diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
  const { fichiers } = (g as (...a: unknown[]) => { fichiers: Map<string, unknown> })(application, { nom: 'Essai', source: 'a.humalis', fichiersStyle: new Map([['./p.css', '.liste { display:flex; flex-direction:column; gap:8px; }\n.ligne { padding:16px; background:#eef; }']]) });
  return { page: String([...fichiers].find(([c]) => c.endsWith(fichier))![1]), tout: [...fichiers.values()].map(String).join('\n') };
};

describe('les actions d’une ligne dessinée', () => {
  for (const [ou, dedans] of [['à côté du bloc', false], ['dans le bloc de la ligne', true]] as const) {
    it(`iPhone : la ligne glisse et montre l’action (${ou})`, () => {
      const { page } = produire(genererProjetApple, dedans, 'PageAccueil.swift');
      expect(page).toMatch(/\.modifier\(ActionsEnGlissantHumalis\([^\n]*StylesDessines[^\n]*, \[ActionGlisseeHumalis\(titre: "Supprimer", icone: "trash"\) \{ quandClique\w*\(nom\) \}\]\)\)/);
      expect(page).toMatch(/\.gesteHumalis\(droite:/);
      expect(page).not.toContain('.swipeActions');
    });
    it(`Android : la même chose, sans changer la place de la ligne (${ou})`, () => {
      const { page } = produire(genererProjetAndroid, dedans, 'PageAccueil.kt');
      expect(page).toMatch(/GlisserDessine\([^\n]*StylesDessines[^\n]*, listOf\(ActionHumalis\("Supprimer", Icones\.corbeille\) \{ portee\.launch \{ quandClique\w*\(nom\) \} \}\)\) \{\s+val style\w* = [^\n]*\s+BoiteDessinee\(style\w*, Modifier\.gesteHumalis\(droite = \{ portee\.launch \{/);
      expect(page).not.toContain('GlisserHumalis(');
      // La ligne ne contient que son texte : deux boîtes, la sienne et celle du texte.
      expect(page.slice(page.indexOf('GlisserDessine(')).match(/BoiteDessinee\(/g)).toHaveLength(2);
    });
  }
  it('« vers la droite » : l’autre côté de la même ligne, dessinée ou non', () => {
    const lignes = (dessinee: boolean) => `${dessinee ? 'utiliser style "./p.css"\n\npage "accueil" en pleine fenetre dessinee pour 1440 par 900 :' : 'page "accueil" :'}
    variable noms = ["un", "deux"]
    variable dit = "rien"
    titre "Notifications {dit}"
    pour chaque nom dans noms :
        bloc :
            texte nom
        action en glissant vers la gauche "Supprimer" :
            changer dit par "supprimer {nom}"
        action en glissant vers la droite "Marquer comme lue" avec icone "coche" :
            changer dit par "lue {nom}"
`;
    const page = (g: unknown, dessinee: boolean, fichier: string) => {
      const { application, diagnostics } = compiler(lignes(dessinee));
      expect(diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
      return String([...(g as (...a: unknown[]) => { fichiers: Map<string, unknown> })(application, { nom: 'Essai', source: 'a.humalis', fichiersStyle: new Map([['./p.css', '.x { color:red; }']]) }).fichiers].find(([c]) => c.endsWith(fichier))![1]);
    };
    expect(page(genererProjetApple, true, 'PageAccueil.swift')).toMatch(/\[ActionGlisseeHumalis\(titre: "Supprimer", icone: nil\)[^\n]*\], droite: \[ActionGlisseeHumalis\(titre: "Marquer comme lue", icone: "checkmark"\)/);
    expect(page(genererProjetAndroid, true, 'PageAccueil.kt')).toMatch(/GlisserDessine\([^\n]*, listOf\(ActionHumalis\("Supprimer"\)[^\n]*, listOf\(ActionHumalis\("Marquer comme lue", Icones\.\w+\)/);
    const ordinaire = page(genererProjetApple, false, 'PageAccueil.swift');
    expect(ordinaire).toMatch(/\.swipeActions\(edge: \.trailing\) \{\s+Button\("Supprimer"\)/);
    expect(ordinaire).toMatch(/\.swipeActions\(edge: \.leading\) \{\s+Button\("Marquer comme lue"/);
    expect(page(genererProjetAndroid, false, 'PageAccueil.kt')).toMatch(/GlisserHumalis\(listOf\(ActionHumalis\("Supprimer"\)[^\n]*, listOf\(ActionHumalis\("Marquer comme lue"/);
    expect(compiler(lignes(true).replace('vers la droite "', 'vers le haut "')).diagnostics.map((d) => d.message).join()).toMatch(/vers la droite "Marquer comme lue"/);
  });
  it('iPhone : un bouton de la ligne se tait pendant qu’elle glisse ; sans rien qui glisse, il répond tel quel', () => {
    const lignes = (geste: string) => `page "accueil" :
    variable dit = "rien"
    texte dit
    bloc "ligne" :
        bouton "Ouvrir" avec nom "ouvrir"
        quand l'utilisateur clique sur "ouvrir" :
            changer dit par "ouverte"
${geste}`;
    const app = (geste: string) => {
      const { application, diagnostics } = compiler(lignes(geste));
      expect(diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
      return genererProjetApple(application!, { nom: 'Essai', source: 'a.humalis' }).fichiers;
    };
    const avec = app(`    quand l'utilisateur glisse vers la gauche sur "ligne" :\n        changer dit par "gauche"\n`);
    const page = (f: Map<string, unknown>) => String([...f].find(([c]) => c.endsWith('PageAccueil.swift'))![1]);
    expect(page(avec)).toMatch(/Button \{ if GlissementHumalis\.libre \{ quandClique\w*\(\) \} \} label: \{/);
    expect([...avec.keys()].some((c) => c.endsWith('Humalis/Glissement.swift'))).toBe(true);
    const sans = app('');
    expect(page(sans)).toMatch(/Button \{ quandClique\w*\(\) \} label: \{/);
    expect([...sans.keys()].some((c) => c.endsWith('Humalis/Glissement.swift'))).toBe(false);
  });
  describe('une action dans un « si », et ses couleurs', () => {
    const lignes = (dessinee: boolean) => `${dessinee ? 'utiliser style "./p.css"\n\ntheme :\n    couleur rouge "#c8102e"\n\npage "accueil" en pleine fenetre dessinee pour 1440 par 900 :' : 'page "accueil" :'}
    variable alertes = [(fiche avec nom "un" et lue vrai), (fiche avec nom "deux" et lue faux)]
    variable dit = "rien"
    titre "Notifications {dit}"
    bloc avec style "liste" :
        pour chaque alerte dans alertes :
            bloc "ligne" avec style "ligne" :
                texte alerte.nom
${['si alerte.lue :', '    action en glissant vers la droite "Marquer comme non lue" :', '        changer dit par "non lue"', 'sinon :', '    action en glissant vers la droite "Marquer comme lue" :', '        changer dit par "lue"', 'si alerte.lue :', '    action en glissant "Supprimer" :', '        changer dit par "supprimer"'].map((l) => (dessinee ? '                ' : '            ') + l).join('\n')}
`;
    const page = (g: unknown, dessinee: boolean, fichier: string, css: string) => {
      const { application, diagnostics } = compiler(lignes(dessinee));
      expect(diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
      const { fichiers } = (g as (...a: unknown[]) => { fichiers: Map<string, unknown> })(application, { nom: 'Essai', source: 'a.humalis', fichiersStyle: new Map([['./p.css', css]]) });
      return { page: String([...fichiers].find(([c]) => c.endsWith(fichier))![1]), tout: [...fichiers.values()].map(String).join('\n') };
    };
    const NOIR = '.liste { accent-color:#000000; }';
    it('l’action suit l’état de la ligne, sur iPhone et Android', () => {
      const apple = page(genererProjetApple, true, 'PageAccueil.swift', NOIR).page;
      expect(apple).toMatch(/actionsSelonHumalis\(alerte\.lue\S*, \[ActionGlisseeHumalis\(titre: "Supprimer"[^\n]*\], sinon: \[\]\), droite: actionsSelonHumalis\(alerte\.lue\S*, \[ActionGlisseeHumalis\(titre: "Marquer comme non lue"[^\n]*sinon: \[ActionGlisseeHumalis\(titre: "Marquer comme lue"/);
      const android = page(genererProjetAndroid, true, 'PageAccueil.kt', NOIR).page;
      expect(android).toMatch(/GlisserDessine\([^\n]*\(if \([^\n]*"lue"[^\n]*listOf\(ActionHumalis\("Supprimer"\)[^\n]*else emptyList\(\)\), \(if \([^\n]*ActionHumalis\("Marquer comme non lue"\)[^\n]*else listOf\(ActionHumalis\("Marquer comme lue"/);
    });
    it('hors d’une page dessinée aussi', () => {
      expect(page(genererProjetApple, false, 'PageAccueil.swift', '').page).toMatch(/\.swipeActions\(edge: \.leading\) \{\s+if alerte\.lue\S* \{\s+Button\("Marquer comme non lue"\)[^\n]*\s+\}\s+else \{\s+Button\("Marquer comme lue"/);
      expect(page(genererProjetAndroid, false, 'PageAccueil.kt', '').page).toMatch(/GlisserHumalis\(\(if \([^\n]*ActionHumalis\("Supprimer"\)/);
    });
    it('le rouge du thème à gauche, « accent-color » à droite', () => {
      for (const [g, f, rouge] of [[genererProjetApple, 'PageAccueil.swift', 'rouge: (Couleurs.rouge, Couleurs.encreRouge)'], [genererProjetAndroid, 'PageAccueil.kt', 'rouge = Couleurs.rouge to Couleurs.encreRouge']] as const) {
        const avec = page(g, true, f, NOIR), sans = page(g, true, f, '.liste { color:#000000; }');
        expect(avec.page).toContain(rouge);
        expect(avec.tout).toMatch(/aa\\?":\[0,0,0,1\]/);
        expect(sans.tout).not.toMatch(/aa\\?":\[/);
      }
    });
  });
  it('la ligne écrite dans un « si » garde ses coins et sa couleur ; dans le « sinon », ceux de l’autre bloc', () => {
    const page = (g: unknown, fichier: string, autre: boolean) => {
      const { application, diagnostics } = compiler(`utiliser style "./p.css"

page "accueil" en pleine fenetre dessinee pour 1440 par 900 :
    variable alertes = [(fiche avec nom "un" et lue faux)]
    variable dit = "rien"
    titre "Notifications {dit}"
    pour chaque alerte dans alertes :
        si alerte.lue est faux :
            bloc avec style "ligne" :
                texte alerte.nom
                action en glissant vers la droite "Lue" :
                    changer dit par "lue"
${autre ? '        sinon :\n            bloc avec style "calme" :\n                texte alerte.nom\n' : ''}`);
      expect(diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
      const css = '.ligne { border-radius:9px; accent-color:#000000; }\n.calme { border-radius:4px; }';
      return String([...(g as (...a: unknown[]) => { fichiers: Map<string, unknown> })(application, { nom: 'Essai', source: 'a.humalis', fichiersStyle: new Map([['./p.css', css]]) }).fichiers].find(([c]) => c.endsWith(fichier))![1]);
    };
    expect(page(genererProjetApple, 'PageAccueil.swift', false)).toMatch(/ActionsEnGlissantHumalis\((varianteHumalis\([^)]*\)|StylesDessines\.s\d+), /);
    expect(page(genererProjetAndroid, 'PageAccueil.kt', false)).toMatch(/GlisserDessine\((Dessin\.varianteHumalis\((?:[^()]|\(\d+\))*\)|StylesDessines\.s\(\d+\)), /);
    expect(page(genererProjetApple, 'PageAccueil.swift', true)).toMatch(/ActionsEnGlissantHumalis\(\([^\n]*lue[^\n]* \? (varianteHumalis\([^)]*\)|StylesDessines\.s\d+) : (varianteHumalis\([^)]*\)|StylesDessines\.s\d+)\), /);
    expect(page(genererProjetAndroid, 'PageAccueil.kt', true)).toMatch(/GlisserDessine\(\(if \([^\n]*lue[^\n]*\) (Dessin\.varianteHumalis\((?:[^()]|\(\d+\))*\)|StylesDessines\.s\(\d+\)) else (Dessin\.varianteHumalis\((?:[^()]|\(\d+\))*\)|StylesDessines\.s\(\d+\))\), /);
  });
  it('une ligne qui change au survol : le geste prend son style au repos, l’état n’existe que dans la ligne', () => {
    const page = (g: unknown, fichier: string) => {
      const { application, diagnostics } = compiler(`utiliser style "./p.css"

page "accueil" en pleine fenetre dessinee pour 1440 par 900 :
    variable lignes = ["Un", "Deux"]
    variable choisie = "Un"
    pour chaque nom dans lignes :
        bloc avec style "ligne" et style "choisie" si choisie est egal a nom :
            texte nom
            action en glissant "Choisir" :
                changer choisie par nom
`);
      expect(diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
      const css = '.ligne { padding:14px; background:#fff; }\n.ligne.choisie { background:#eee; }\n.ligne:hover { background:#ddd; }';
      return String([...(g as (...a: unknown[]) => { fichiers: Map<string, unknown> })(application, { nom: 'Essai', source: 'a.humalis', fichiersStyle: new Map([['./p.css', css]]) }).fichiers].find(([c]) => c.endsWith(fichier))![1]);
    };
    for (const [g, fichier, geste] of [[genererProjetApple, 'PageAccueil.swift', 'ActionsEnGlissantHumalis('], [genererProjetAndroid, 'PageAccueil.kt', 'GlisserDessine(']] as const) {
      const code = page(g, fichier), ligne = code.split('\n').find((l) => l.includes(geste))!;
      expect(ligne).not.toMatch(/\betat\d/);
      // Les autres conditions restent : la ligne choisie garde sa couleur pendant le geste.
      expect(ligne).toContain('choisie');
      expect(code).toMatch(/etat\d+\.survol/);
    }
  });
  it('dans un bloc « sur … » de la ligne : seuls ces appareils ont l’action', () => {
    const page = (g: unknown, dessinee: boolean, sur: string, fichier: string) => {
      const { application, diagnostics } = compiler(`${dessinee ? 'utiliser style "./p.css"\n\npage "accueil" en pleine fenetre dessinee pour 1440 par 900 :' : 'page "accueil" :'}
    variable noms = ["un", "deux"]
    variable dit = "rien"
    titre "Notifications {dit}"
    pour chaque nom dans noms :
        bloc "ligne" avec style "ligne" :
            texte nom${dessinee ? `\n            sur ${sur} :\n                action en glissant "Supprimer" :\n                    changer dit par nom` : `\n        sur ${sur} :\n            action en glissant "Supprimer" :\n                changer dit par nom`}
`);
      expect(diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
      return String([...(g as (...a: unknown[]) => { fichiers: Map<string, unknown> })(pourLaCible(application!, g === genererProjetApple ? 'apple' : 'android'), { nom: 'Essai', source: 'a.humalis', fichiersStyle: new Map([['./p.css', '.ligne { color:red; }']]) }).fichiers].find(([c]) => c.endsWith(fichier))![1]);
    };
    const glisse = (code: string) => (code.match(/ActionsEnGlissantHumalis\(/g) ?? []).length;
    expect(glisse(page(genererProjetApple, true, 'ios et android', 'PageAccueil.swift'))).toBe(1);
    expect(glisse(page(genererProjetApple, true, 'ios et macos', 'PageAccueil.swift'))).toBe(2);
    expect(glisse(page(genererProjetApple, true, 'android', 'PageAccueil.swift'))).toBe(0);
    expect(page(genererProjetAndroid, true, 'ios et android', 'PageAccueil.kt')).toContain('GlisserDessine(');
    expect(page(genererProjetAndroid, true, 'ios', 'PageAccueil.kt')).not.toContain('GlisserDessine(');
    expect(page(genererProjetApple, false, 'ios et android', 'PageAccueil.swift')).toMatch(/\.swipeActions\(edge: \.trailing\) \{\s+#if os\(iOS\)\s+Button\("Supprimer"\)/);
  });
  it('Android : un geste ne prend que le sens qu’il attend', () => {
    const { tout } = produire(genererProjetAndroid, false, 'PageAccueil.kt');
    expect(tout).toMatch(/awaitTouchSlopOrCancellation\([\s\S]{0,300}if \(attendu\(/);
  });
});
