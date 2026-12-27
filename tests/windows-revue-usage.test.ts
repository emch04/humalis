import { describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';

/** Ce qu'une vraie personne et une page web malveillante font à une application Windows installée. */
const produire = (source: string) => {
  const { application, diagnostics } = compiler(source);
  expect(diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
  return genererProjetWindows(application!, { nom: 'essai', source: 'essai.humalis', identifiant: 'test.essai' } as never).fichiers;
};
const BOUTONS = `variable etat = "attente" avec partagee et memorisee
quand l'utilisateur touche "Accepter" dans une notification :
    changer etat par "accepte"
quand on ouvre un fichier ".csv" :
    afficher "ok"
page "accueil" :
    texte etat
`;
const SIMPLE = 'variable x = 1 avec partagee et memorisee\npage "accueil" :\n    texte "{x}"\n';

describe('Windows : une page web ne touche pas les boutons des notifications', () => {
  const f = produire(BOUTONS);
  const formes = f.get('Formes.cs')!;
  const lib = [...f].filter(([n]) => n.startsWith('Humalis/')).map(([, c]) => c).join('\n');

  it('chaque bouton porte une preuve que seule l’application connaît, et sans elle rien ne se fait', () => {
    expect(lib).toMatch(/":notification\?bouton=" \+ Uri\.EscapeDataString\(b\) \+ "&preuve=" \+ Preuve/);
    expect(lib).toContain('RandomNumberGenerator.GetBytes(32)');
    expect(formes).toMatch(/Toasts\.BoutonProuve\(/);
    expect(formes).not.toMatch(/await Bouton\(Uri\.UnescapeDataString/);
  });

  it('la preuve ne s’écrit pas dans le journal des lancements', () => {
    expect(lib.slice(lib.indexOf('public static void Noter(string[] arguments'))).toMatch(/&preuve=/);
  });

  it('« --desinstaller » n’est lu qu’en premier : une adresse fabriquée ne l’ajoute pas derrière', () => {
    expect(formes).toContain('if (arguments is ["--desinstaller", ..])');
    expect(formes).not.toContain('arguments.Contains("--desinstaller")');
  });

  it('un deuxième lancement ne parle qu’au premier de la même personne', () => {
    expect(lib).toMatch(/new NamedPipeClientStream\("\.", Tube, PipeDirection\.Out, PipeOptions\.CurrentUserOnly\)/);
  });
});

describe('Windows : installer, tomber, désinstaller', () => {
  it('la désinstallation retire aussi ce que l’application avait inscrit ; une mise à jour n’y touche pas', () => {
    const wxs = produire(BOUTONS).get('installateur/Application.wxs')!;
    expect(wxs).toMatch(/<CustomAction Id="RetirerInscriptions" FileRef="Executable" ExeCommand="--desinstaller" Execute="immediate" Impersonate="yes" Return="ignore" \/>/);
    expect(wxs).toMatch(/<Custom Action="RetirerInscriptions" Before="InstallValidate" Condition="REMOVE=&quot;ALL&quot; AND NOT UPGRADINGPRODUCTCODE" \/>/);
  });

  it('une application qui n’inscrit rien n’a rien à retirer', () => {
    expect(produire(SIMPLE).get('installateur/Application.wxs')!).not.toContain('CustomAction');
  });

  it('coupée pendant qu’elle écrit, l’application garde ce qui était là : la mémoire et le coffre se remplacent d’un coup', () => {
    const systeme = produire(SIMPLE).get('Humalis/Systeme.cs')!;
    const memoire = systeme.slice(systeme.indexOf('public static class Memoire'), systeme.indexOf('public static class Coffre'));
    const coffre = systeme.slice(systeme.indexOf('public static class Coffre'));
    expect(memoire).toMatch(/File\.Move\(neuf, chemin, true\)/);
    expect(memoire).not.toContain('File.WriteAllText(Fichier');
    expect(coffre).not.toContain('File.WriteAllBytes(');
    expect(coffre).toContain('Memoire.Remplacer(');
  });
});

describe('Windows : une erreur du programme ne ferme pas l’application', () => {
  it('arriver en bas d’une page ou revenir d’un paiement passe par le même filet qu’un clic', () => {
    const systeme = produire(SIMPLE).get('Humalis/Systeme.cs')!;
    const fenetre = systeme.slice(systeme.indexOf('public sealed class FenetrePrincipale'), systeme.indexOf('private void Cadrer('));
    expect(fenetre).not.toMatch(/\+= async \(_, _\) =>/);
    expect(fenetre).toContain('UI.Lancer(page.RelireTout)');
    expect(fenetre).toMatch(/UI\.Lancer\(async \(\) => \{ try \{ await page\.EnBas\(\); \} finally \{ enBas = false; \} \}\)/);
  });
});

describe('Windows : le nom de l’application ne cache aucune pièce d’Humalis', () => {
  const nomme = (nom: string) => genererProjetWindows(compiler(SIMPLE).application!, { nom, source: 'essai.humalis' } as never).fichiers;
  const espaces = (f: Map<string, unknown>) => new Set([...f].filter(([n]) => n.endsWith('.cs')).flatMap(([, c]) => [...String(c).matchAll(/^namespace (\w+);/gm)].map((m) => m[1]!)));
  it('« chemins » reçoit un espace de noms à part, et le programme garde son nom', () => {
    const f = nomme('chemins');
    expect([...espaces(f)]).toEqual(expect.arrayContaining(['Humalis', 'CheminsApplication']));
    expect(espaces(f).has('Chemins')).toBe(false);
    expect(f.get('Chemins.csproj')).toContain('<AssemblyName>Chemins</AssemblyName>');
  });
  it('aucune des pièces d’Humalis ne peut être cachée par le nom d’une application', () => {
    const types = new Set([...nomme('boutique')].filter(([n]) => n.startsWith('Humalis/')).flatMap(([, c]) => [...String(c).matchAll(/^(?:public |internal )?(?:static |sealed |abstract |partial )*(?:class|struct|enum|record|interface) (\w+)/gm)].map((m) => m[1]!)));
    expect(types.size).toBeGreaterThan(40);
    const caches = [...types].filter((type) => { const f = nomme(type); return espaces(f).has(type); });
    expect(caches).toEqual([]);
  }, 60_000);
  it('un nom libre ne change pas', () => expect([...nomme('boutique')].some(([, c]) => /^namespace Boutique;/m.test(c))).toBe(true));
});
