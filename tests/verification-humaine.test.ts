/**
 * « verification humaine » : un contrôle anti-robots dans un formulaire, sans service imposé. Celui qui déploie choisit
 * le fournisseur (son script et sa clé publique, lus au moment de compiler) ; la page lit le jeton par les mêmes mots.
 */
import { describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { analyser } from '../src/lexer/lexer.js';
import { analyserSyntaxe } from '../src/parser/parser.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { genererProjetStatique } from '../src/cibles/statique/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { VERIFICATION_HUMAINE_JS, lireReglageVerification, verifierVerificationHumaine } from '../src/cibles/commun/verification-humaine.js';
import { programme, erreurs } from './analyse/aide.js';

const CONTACT = [
  'source "contact" :',
  '    adresse "https://api.exemple.fr"',
  '    erreur dans "erreur"',
  '    donnee message :',
  '        texte : texte',
  '        jeton : texte',
  '    route "messages" :',
  '        creer un message',
  '',
  'page "contact" :',
  '    titre "Nous écrire"',
  '    formulaire "message" :',
  '        champ texte long "Message" avec obligatoire',
  '        verification humaine',
  '        bouton "Envoyer"',
  '    quand le formulaire "message" est soumis :',
  '        essayer :',
  '            envoyer requete vers "messages" de la source "contact" avec texte = champ "Message" et jeton = verification humaine',
  '            afficher reussite "Message envoyé"',
  '        si erreur :',
  '            afficher erreur "L\'envoi a échoué : {raison}"',
  '',
].join('\n');

const REGLAGE = { script: 'https://verification.exemple.fr/api.js?compat=1', cle: 'cle-publique-essai', objet: 'verificateur', origines: [] as string[] };
const options = { nom: 'contact', source: 'contact.humalis' };
const erreursDe = (source: string) => compiler(source).diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message);

describe('verification humaine : la phrase', () => {
  it('est un élément du formulaire, et une valeur dans une action', () => {
    const corps = analyserSyntaxe(analyser(CONTACT)).pages[0].corps;
    const formulaire = corps.find((i) => i.type === 'Formulaire') as { corps: { type: string; element?: string }[] };
    expect(formulaire.corps.some((i) => i.type === 'Element' && i.element === 'verificationHumaine')).toBe(true);
    expect(JSON.stringify(corps)).toContain('"type":"JetonVerification"');
    expect(erreursDe(CONTACT)).toEqual([]);
  });

  it('« verification » seul reste un nom', () => {
    expect(erreurs(programme('page "a" :', '>variable verification = "ok"', '>titre "A"', '>texte verification'))).toEqual([]);
  });

  it('se place dans un formulaire, une seule fois par page', () => {
    expect(erreursDe('page "a" :\n    titre "A"\n    verification humaine\n').join('\n')).toMatch(/se place dans un formulaire/);
    expect(erreursDe('page "a" :\n    titre "A"\n    formulaire "f" :\n        verification humaine\n        verification humaine\n        bouton "Envoyer"\n').join('\n')).toMatch(/une seule « verification humaine » par page/);
  });

  it('le jeton se lit seulement là où la page a le contrôle', () => {
    expect(erreursDe('page "a" :\n    variable j = ""\n    titre "A"\n    bouton "B"\n    quand l\'utilisateur clique sur "B" :\n        changer j par verification humaine\n').join('\n')).toMatch(/ajoutez « verification humaine » dans un formulaire de cette page/);
  });
});

describe('verification humaine : le web et le site statique', () => {
  it('le web montre le contrôle réglé, bloque l\'envoi sans jeton et remet le contrôle à zéro après', () => {
    const application = compiler(CONTACT).application!;
    const fichiers = genererProjetMoteur(application, { ...options, verification: REGLAGE });
    const tout = [...fichiers.values()].join('\n');
    expect(tout).toContain('data-humalis-verification');
    expect(tout).toContain('data-script="https://verification.exemple.fr/api.js?compat=1"');
    expect(tout).toContain('data-cle="cle-publique-essai"');
    expect(tout).toContain('data-objet="verificateur"');
    expect(tout).toContain('activerVerificationHumaine(');
    expect(tout).toMatch(/if \(!verificationHumaineFaite\(\)\)/);
    expect(tout).toMatch(/finally \{[\s\S]*reinitialiserVerificationHumaine\(\);/);
    expect(tout).toContain('jetonVerificationHumaine()');
  });

  it('la politique de contenu accepte le script du fournisseur, seulement sur la page du contrôle', () => {
    const source = `${CONTACT}page "accueil" a l'adresse "/" :\n    titre "Accueil"\n`;
    const application = compiler(source).application!;
    const entetes = genererProjetMoteur(application, { ...options, verification: { ...REGLAGE, origines: ['https://autre.exemple.fr'] } }).get('public/_headers')!;
    const [global, ...blocs] = entetes.split(/\n(?=\/)/);
    expect(global).not.toContain('verification.exemple.fr');
    const page = blocs.find((b) => b.startsWith('/contact\n'))!;
    expect(page).toContain('! Content-Security-Policy');
    expect(page).toMatch(/script-src 'self' https:\/\/verification\.exemple\.fr https:\/\/autre\.exemple\.fr/);
    expect(blocs.some((b) => b.startsWith('/'))).toBe(true);
  });

  it('sans réglage, le contrôle dit qu\'il n\'est pas réglé et le formulaire ne part pas', () => {
    const application = compiler(CONTACT).application!;
    const tout = [...genererProjetMoteur(application, options).values()].join('\n');
    expect(tout).toContain('data-humalis-verification');
    expect(tout).not.toContain('data-script=');
    expect(verifierVerificationHumaine(application, 'web', undefined).map((d) => d.message).join('\n')).toMatch(/HUMALIS_VERIFICATION_SCRIPT.*HUMALIS_VERIFICATION_CLE/);
    expect(verifierVerificationHumaine(application, 'web', undefined)[0].gravite).toBe('avertissement');
  });

  it('le site statique aussi', () => {
    const application = compiler(`page "accueil" :\n    titre "Accueil"\n\n${CONTACT}`).application!;
    const fichiers = genererProjetStatique(application, { ...options, verification: REGLAGE });
    const tout = [...fichiers.values()].join('\n');
    expect(tout).toContain('activerVerificationsHumaines()');
    expect(tout).toMatch(/if \(!verificationHumaineFaite\(\)\)/);
    expect(fichiers.get('_headers')).toMatch(/\/contact\.html\n {2}! Content-Security-Policy/);
  });

  it('le réglage se lit dans l\'environnement : une adresse https, une clé', () => {
    expect(lireReglageVerification({})).toBeUndefined();
    const base = { HUMALIS_VERIFICATION_SCRIPT: 'https://v.exemple.fr/api.js', HUMALIS_VERIFICATION_CLE: 'abc', HUMALIS_VERIFICATION_OBJET: 'verificateur' };
    expect(lireReglageVerification(base)).toEqual({ script: 'https://v.exemple.fr/api.js', cle: 'abc', objet: 'verificateur', origines: [] });
    expect(lireReglageVerification({ ...base, HUMALIS_VERIFICATION_ORIGINES: 'https://a.exemple.fr, https://b.exemple.fr' })!.origines).toEqual(['https://a.exemple.fr', 'https://b.exemple.fr']);
    expect(() => lireReglageVerification({ ...base, HUMALIS_VERIFICATION_SCRIPT: 'http://v.exemple.fr/api.js' })).toThrow(/https:\/\//);
    expect(() => lireReglageVerification({ HUMALIS_VERIFICATION_SCRIPT: 'https://v.exemple.fr/api.js', HUMALIS_VERIFICATION_OBJET: 'verificateur' })).toThrow(/HUMALIS_VERIFICATION_CLE/);
    expect(() => lireReglageVerification({ ...base, HUMALIS_VERIFICATION_CLE: 'a"b' })).toThrow(/clé/);
    expect(() => lireReglageVerification({ ...base, HUMALIS_VERIFICATION_ORIGINES: 'javascript:x' })).toThrow(/origine/);
  });

  it('le nom de l\'objet du fournisseur se règle aussi : exigé, et un simple identifiant, jamais du code', () => {
    const base = { HUMALIS_VERIFICATION_SCRIPT: 'https://v.exemple.fr/api.js', HUMALIS_VERIFICATION_CLE: 'abc' };
    expect(() => lireReglageVerification(base)).toThrow(/HUMALIS_VERIFICATION_OBJET/);
    expect(() => lireReglageVerification({ HUMALIS_VERIFICATION_OBJET: 'verificateur' })).toThrow(/HUMALIS_VERIFICATION_SCRIPT/);
    for (const mauvais of ['alert(1)', 'a.b', 'window["x"]', '1verif', 'mon objet', '__proto__', 'constructor']) {
      expect(() => lireReglageVerification({ ...base, HUMALIS_VERIFICATION_OBJET: mauvais }), mauvais).toThrow(/HUMALIS_VERIFICATION_OBJET/);
    }
    expect(lireReglageVerification({ ...base, HUMALIS_VERIFICATION_OBJET: '$verif_2' })!.objet).toBe('$verif_2');
  });
});

describe('verification humaine : dans la page', () => {
  /** Un faux navigateur : le conteneur, le script ajouté, et l'objet commun que pose le fournisseur. */
  function navigateur(reglage = true, objet = 'verificateur', script = VERIFICATION_HUMAINE_JS) {
    const ajoutes: { src: string; charge?: () => void; erreur?: () => void }[] = [];
    const rendus: { element: unknown; options: Record<string, (j?: string) => void> & { sitekey: string } }[] = [];
    const remises: unknown[] = [];
    const fenetre: Record<string, unknown> = {};
    const conteneur = {
      attributs: { 'data-humalis-verification': 'oui', ...(reglage ? { 'data-script': 'https://v.exemple.fr/api.js', 'data-cle': 'cle', 'data-objet': objet } : {}), 'data-langue': 'fr' } as Record<string, string>,
      enfants: [] as unknown[],
      texte: '',
      getAttribute(nom: string) { return this.attributs[nom] ?? null; },
      hasAttribute(nom: string) { return nom in this.attributs; },
      setAttribute(nom: string, valeur: string) { this.attributs[nom] = valeur; },
      removeAttribute(nom: string) { delete this.attributs[nom]; },
      replaceChildren(...enfants: unknown[]) { this.enfants = enfants; },
      append(e: unknown) { this.enfants.push(e); },
      focus() {},
    };
    const document = {
      createElement: (balise: string) => {
        const e = { balise, src: '', async: false, textContent: '', attributs: {} as Record<string, string>, ecoutes: {} as Record<string, () => void>, setAttribute(n: string, v: string) { this.attributs[n] = v; }, addEventListener(t: string, f: () => void) { this.ecoutes[t] = f; } };
        return e;
      },
      head: { append: (s: { src: string; ecoutes: Record<string, () => void> }) => ajoutes.push({ src: s.src, charge: s.ecoutes.load, erreur: s.ecoutes.error }) },
    };
    const outils = new Function('window', 'document', `${script}\nreturn { activerVerificationHumaine, jetonVerificationHumaine, verificationHumaineFaite, reinitialiserVerificationHumaine };`)(fenetre, document) as Record<string, (...a: unknown[]) => unknown>;
    const fournisseur = () => {
      fenetre.verificateur = { render: (element: unknown, o: typeof rendus[number]['options']) => { rendus.push({ element, options: o }); return 7; }, reset: (id: unknown) => remises.push(id) };
    };
    return { outils, conteneur, ajoutes, rendus, remises, fournisseur };
  }

  it('charge le script du fournisseur une fois, rend le contrôle avec la clé, garde le jeton', async () => {
    const n = navigateur();
    n.outils.activerVerificationHumaine(n.conteneur);
    expect(n.ajoutes).toHaveLength(1);
    expect(n.ajoutes[0].src).toBe('https://v.exemple.fr/api.js');
    n.fournisseur();
    n.ajoutes[0].charge!();
    await new Promise((r) => setTimeout(r, 0));
    expect(n.rendus).toHaveLength(1);
    expect(n.rendus[0].options.sitekey).toBe('cle');
    expect(n.outils.verificationHumaineFaite()).toBe(false);
    n.rendus[0].options.callback('jeton-1');
    expect(n.outils.jetonVerificationHumaine()).toBe('jeton-1');
    expect(n.outils.verificationHumaineFaite()).toBe(true);
    n.rendus[0].options['expired-callback']();
    expect(n.outils.verificationHumaineFaite()).toBe(false);
    n.rendus[0].options.callback('jeton-2');
    n.outils.reinitialiserVerificationHumaine();
    expect(n.outils.jetonVerificationHumaine()).toBe('');
    expect(n.remises).toEqual([7]);
  });

  /** Le script tel qu'une cible l'écrit dans ses fichiers, de l'objet du contrôle à sa remise à zéro. */
  function scriptEcrit(fichiers: Map<string, unknown>): string {
    const tout = [...fichiers.values()].filter((v): v is string => typeof v === 'string').join('\n');
    const bloc = /const verificationHumaine = \{[\s\S]*?function reinitialiserVerificationHumaine\(\) \{[\s\S]*?\n\s*\}\n\s*\}/.exec(tout);
    expect(bloc, 'le script du contrôle est dans les fichiers').not.toBeNull();
    return bloc![0];
  }

  const projets: [string, () => Map<string, unknown>][] = [
    ['le web', () => genererProjetMoteur(compiler(CONTACT).application!, { ...options, verification: REGLAGE })],
    ['le site statique', () => genererProjetStatique(compiler(`page "accueil" :\n    titre "Accueil"\n\n${CONTACT}`).application!, { ...options, verification: REGLAGE })],
  ];
  for (const [nom, projet] of projets) {
    it(`${nom} : le conteneur dit que le contrôle est fait (data-etat="faite"), et ne le dit plus après expiration ou remise à zéro`, async () => {
      const n = navigateur(true, 'verificateur', scriptEcrit(projet()));
      n.outils.activerVerificationHumaine(n.conteneur);
      n.fournisseur();
      n.ajoutes[0].charge!();
      await new Promise((r) => setTimeout(r, 0));
      expect(n.conteneur.attributs['data-etat']).toBeUndefined();
      n.rendus[0].options.callback('jeton-1');
      expect(n.conteneur.attributs['data-etat']).toBe('faite');
      n.rendus[0].options['expired-callback']();
      expect(n.conteneur.attributs['data-etat']).toBeUndefined();
      n.rendus[0].options.callback('jeton-2');
      expect(n.conteneur.attributs['data-etat']).toBe('faite');
      n.rendus[0].options['error-callback']();
      expect(n.conteneur.attributs['data-etat']).toBeUndefined();
      n.rendus[0].options.callback('jeton-3');
      n.outils.reinitialiserVerificationHumaine();
      expect(n.conteneur.attributs['data-etat']).toBeUndefined();
      expect(n.outils.verificationHumaineFaite()).toBe(false);
    });

    it(`${nom} : un contrôle qui n'a pas pu se charger le dit aussi (data-etat="indisponible")`, async () => {
      const n = navigateur(true, 'verificateur', scriptEcrit(projet()));
      n.outils.activerVerificationHumaine(n.conteneur);
      n.ajoutes[0].erreur!();
      await new Promise((r) => setTimeout(r, 0));
      expect(n.conteneur.attributs['data-etat']).toBe('indisponible');
      expect(n.outils.verificationHumaineFaite()).toBe(false);
    });
  }

  it('sans réglage, rien ne se charge et le formulaire reste bloqué', () => {
    const n = navigateur(false);
    n.outils.activerVerificationHumaine(n.conteneur);
    expect(n.ajoutes).toHaveLength(0);
    expect(n.outils.verificationHumaineFaite()).toBe(false);
  });

  it('l\'objet lu est celui du réglage : un autre nom ne trouve rien, et le contrôle le dit', async () => {
    const n = navigateur(true, 'autre_objet');
    n.outils.activerVerificationHumaine(n.conteneur);
    n.fournisseur();
    n.ajoutes[0].charge!();
    await new Promise((r) => setTimeout(r, 0));
    expect(n.rendus).toHaveLength(0);
    expect(n.outils.verificationHumaineFaite()).toBe(false);
  });

  it('un script refusé ou absent : le contrôle le dit, sans jeton', async () => {
    const n = navigateur();
    n.outils.activerVerificationHumaine(n.conteneur);
    n.ajoutes[0].charge!();
    await new Promise((r) => setTimeout(r, 0));
    expect(n.rendus).toHaveLength(0);
    expect(n.outils.verificationHumaineFaite()).toBe(false);
  });
});

describe('verification humaine : les autres cibles', () => {
  it('Apple, Android, Windows et le bureau refusent, avec la ligne ; le serveur ne produit pas les pages', () => {
    const application = compiler(CONTACT).application!;
    for (const cible of ['apple', 'android', 'windows', 'desktop']) {
      const refus = verifierVerificationHumaine(application, cible, REGLAGE).filter((d) => d.gravite === 'erreur');
      expect(refus.length, cible).toBeGreaterThan(0);
      expect(refus[0].ligne).toBe(14);
    }
    expect(verifierVerificationHumaine(application, 'serveur', REGLAGE)).toEqual([]);
    expect(verifierVerificationHumaine(application, 'apple', REGLAGE)[0].message).toMatch(/application/);
    expect(verifierVerificationHumaine(application, 'desktop', REGLAGE)[0].message).toMatch(/nom du site/);
    for (const produire of [genererProjetApple, genererProjetAndroid, genererProjetWindows]) {
      const { diagnostics } = produire(application, options);
      expect(diagnostics.some((d) => d.gravite === 'erreur' && /verification humaine/.test(d.message))).toBe(true);
    }
  });
});
