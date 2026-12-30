/**
 * Les actions Humalis en C# : ce qui se passe quand la personne agit. Chaque événement
 * devient une méthode `async Task` ; une variable de la page s'écrit par son Signal,
 * et ce qui la lit se redessine seul.
 */
import { litLeStatut, STATUT_DE_L_ERREUR } from '../../analyse/statut-erreur.js';
import { decouperAdresse } from '../commun/adresses.js';
import { ecrireNoyau } from '../commun/gpu.js';
import { estFichierLocal, nomDeLaCopie } from '../../ri/medias.js';
import { lieuNote } from '../commun/noter.js';
import { lireCible } from '../../analyse/navigation.js';
import type { Action, ArgumentsPage, FormeGardee, MorceauAdresseRI, Valeur } from '../../ri/types.js';
import { formeCs } from './envois-sources.js';
import { Ecrivain } from '../web/ecrivain.js';
import { chaineCs, cleEtatCs, cleJson, nomCs, commentaireCs } from './noms.js';
import type { ExpressionsCs, Lieu } from './valeurs.js';

/** Ce que les actions demandent au code qui les écrit (une page, un composant, une fonction). */
export interface HoteActions {
  x: ExpressionsCs;
  /** Dans une fonction qui rend un nombre entier : « rendre » donne un long (src/cibles/commun/entiers-natifs.ts). */
  retourEntier?: { ou: string; ouRien: boolean };
  refuser(quoi: string): void;
  /** « copier … » d'un mot de passe tapé ou d'une variable gardée en secret. */
  copieReservee?(valeur: Valeur): boolean;
  /** Un avertissement à la ligne de l'action en cours (son fichier et sa ligne dans le message de la compilation). */
  avertir?(message: string, ligne?: number): void;
  /** La ligne de l'action, quand elle la connaît (« transcrire ») : le refus la nomme. */
  situer?(ligne: number): void;
  /** Les variables dont la page montre l'état de requête (« produits est en chargement »). */
  etatsRequetes: Set<string>;
  /** Les fenêtres : fermées au départ. */
  fenetres: Set<string>;
  /** Faux dans une fonction du haut du fichier : ni page, ni minuterie, ni serveur. */
  dansUnePage: boolean;
}

interface Cadre {
  /** Dans « essayer » : les appels au serveur lèvent leur erreur. */
  essai: boolean;
  /** Dans une branche de « en meme temps » : la variable où noter qu'un envoi a été refusé, pour arrêter la suite. */
  ensemble?: string;
  /** Dans une minuterie, hors d'une boucle : « arreter » l'arrête pour de bon. */
  minuterie?: string;
  /** Dans une boucle : « arreter » en sort. */
  boucle: boolean;
  /** Dans la soumission d'un formulaire qui rattrape une erreur : « garderLesChamps » les laisse remplis. */
  formulaire?: boolean;
  /** Dans un outil déplié d'un agent de l'appareil : « rendre » rend du JSON. */
  outil?: boolean;
}

/** Après un envoi refusé, la suite de l'événement ne s'exécute pas. */
const sortie = (c: Cadre): string => (c.ensemble ? `{ ${c.ensemble} = true; return; }` : 'return;');

/** Les sources (« source "boutique" ») en C# : Sources.Boutique. */
export const sourceCs = (nom: string): string => `Sources.${nom.replace(/(^|[_-])(\w)/g, (_, __, c: string) => c.toUpperCase())}`;

export class EcrivainActions {
  private numero = 0;

  constructor(private readonly hote: HoteActions) {}

  private get x() {
    return this.hote.x;
  }

  /** `formulaire` : la soumission d'un formulaire ; après « si erreur », ses champs restent remplis. */
  ecrire(e: Ecrivain, actions: Action[], formulaire = false): void {
    this.suite(e, actions, { essai: false, boucle: false, ...(formulaire ? { formulaire } : {}) });
  }

  private suite(e: Ecrivain, actions: Action[], c: Cadre): void {
    for (const a of actions) this.action(e, a, c);
  }

  /** Une branche : ce qui y est déclaré n'en sort pas. */
  private branche(e: Ecrivain, actions: Action[], c: Cadre, noms: [string, Lieu][] = []): void {
    e.indenter(() => this.x.avec(noms, () => this.suite(e, actions, c)));
  }

  private lieu(nom: string): Lieu | undefined {
    const lieu = this.hote.x.portee.variables.get(nom);
    if (!lieu) this.hote.refuser(`la variable « ${nom} », inconnue ici,`);
    return lieu;
  }

  /** Écrit une nouvelle valeur dans une variable (Signal ou variable locale). */
  private affecter(lieu: Lieu, nom: string, valeur: string): string | undefined {
    if (lieu.signal) return `${lieu.signal}.Ecrire(${valeur});`;
    if (lieu.locale) return `${lieu.locale} = ${valeur};`;
    this.hote.refuser(`« changer ${nom} » : un calcul ne se change pas, il se recalcule`);
    return undefined;
  }

  private ecrireAffectation(e: Ecrivain, nom: string, valeur: (actuel: string) => string): void {
    const lieu = this.lieu(nom);
    if (!lieu) return;
    const ligne = this.affecter(lieu, nom, valeur(lieu.signal ? `${lieu.signal}.Valeur` : lieu.lire));
    if (ligne) e.ligne(ligne);
  }

  private action(e: Ecrivain, a: Action, c: Cadre): void {
    // La ligne Humalis de l'action : #line dans le projet écrit (voir lignes-humalis.ts).
    e.repere(a.ligne);
    switch (a.type) {
      case 'archive':
        return this.hote.refuser('les archives ZIP s’utilisent dans un programme en ligne de commande ou pour une lecture sur le serveur');
      case 'xml':
      case 'persistance':
        e.ligne(`${this.x.expr(a.valeur)};`);
        return;
      // Le multijoueur (Humalis/Salons.cs) : hors d'un « essayer », une erreur devient un message (UI.Lancer).
      case 'salon': {
        const nom = chaineCs(a.salon ?? '');
        if (a.operation === 'creer') e.ligne(`await SalonHumalis.Creer(${nom});`);
        else if (a.operation === 'rejoindre') e.ligne(`await SalonHumalis.Rejoindre(${nom}${a.code ? `, ${this.x.expr(a.code)}` : ''});`);
        else if (a.operation === 'quitter') e.ligne('SalonHumalis.Quitter();');
        else if (a.operation === 'partager') e.ligne(`SalonHumalis.Partager(${this.x.expr(a.valeur!)});`);
        else e.ligne(`SalonHumalis.Envoyer(${chaineCs(a.evenement ?? '')}${a.valeur ? `, ${this.x.expr(a.valeur)}` : ''});`);
        return;
      }
      // Parler en direct avec une IA, les sons, les fils (Humalis/Voix.cs, Humalis/Sons.cs, Interface.cs).
      case 'voix':
        switch (a.operation) {
          case 'parler': {
            const lieu = this.lieu(a.variable);
            if (!lieu) return;
            const ecrit = this.affecter(lieu, a.variable, 'fiche');
            if (!ecrit) return;
            const valeurs = a.parametres.map((p) => `(${chaineCs(p.cle)}, ${this.x.expr(p.valeur)})`);
            e.ligne(`ConversationHumalis.Parler(${sourceCs(a.source)}, ${this.adresse(a)}, new (string, object?)[] { ${valeurs.join(', ')} }, fiche => ${ecrit.replace(/;$/, '')}${a.partout ? ', partout: true' : ''});`);
            return;
          }
          case 'ecrire':
            e.ligne(`ConversationHumalis.Ecrire(V.T(${this.x.expr(a.texte)}));`);
            return;
          // « dicter dans champ "Message" » (Humalis/Dictee.cs) : la suite de l'événement attend la fin de la dictée.
          case 'dicter': {
            if (!this.hote.dansUnePage) return this.hote.refuser('« dicter » dans une fonction');
            const champ = a.champ !== undefined ? this.x.portee.champs.get(a.champ) : undefined;
            const lieu = a.variable !== undefined ? this.lieu(a.variable) : undefined;
            const ecrire = champ ? `${champ.signal}.Ecrire(t)` : lieu ? this.affecter(lieu, a.variable!, 't')?.replace(/;$/, '') : undefined;
            if (!ecrire) return;
            // La valeur d'à présent, sans s'abonner : la dictée n'est pas un calcul de la page.
            const lire = champ ? `V.T(${champ.signal}.Valeur)` : `V.T(${lieu!.signal ? `${lieu!.signal}.Valeur` : lieu!.lire})`;
            const appel = `(${a.suitLaLangue ? 'Langues.Actuelle' : chaineCs(a.langue)}, () => ${lire}, t => ${ecrire}${a.apresConversation ? ', ConversationHumalis.Active' : ''})`;
            e.ligne(c.essai ? `await DicteeHumalis.DicterOuEchouer${appel};` : `if (!await DicteeHumalis.Dicter${appel}) ${sortie(c)}`);
            return;
          }
          case 'arreterDictee':
            e.ligne(a.attendre ? 'await DicteeHumalis.Finir();' : 'DicteeHumalis.Arreter();');
            return;
          case 'basDuFil':
            e.ligne(`FilsHumalis.Fil(${chaineCs(a.fil)}).AllerEnBas();`);
            return;
          default:
            e.ligne({ raccrocher: 'ConversationHumalis.Raccrocher();', couperMicro: 'ConversationHumalis.CouperMicro();', activerMicro: 'ConversationHumalis.ActiverMicro();', couperParole: 'ConversationHumalis.CouperParole();', arreterSons: 'SonsHumalis.Arreter();', arreterEnregistrement: 'EnregistrementSansFenetre.Arreter();', annulerEnregistrement: 'EnregistrementSansFenetre.Annuler();', arreterReponse: 'ReponsesOuvertesHumalis.ArreterTout();' }[a.operation]);
            return;
        }
      case 'affectation': {
        // « changer valeur de cle dans d par v » : sur place pour un dictionnaire de la fonction, sinon un nouveau dictionnaire.
        const cle = a.cle;
        if (cle) {
          const surPlace = this.x.portee.enPlace?.has(a.nom);
          if (a.retraitCle) return this.ecrireAffectation(e, a.nom, (actuel) => `V.SansCle(${actuel}, ${this.x.expr(cle)})`);
          return this.ecrireAffectation(e, a.nom, (actuel) => `V.${surPlace ? 'ChangerValeurSurPlace' : 'AvecValeur'}(${actuel}, ${this.x.expr(cle)}, ${this.x.expr(a.valeur)})`);
        }
        // « changer element i de l par v » : sur place pour une liste de la fonction, sinon une nouvelle liste que la page voit.
        const position = a.position;
        if (position) {
          const surPlace = this.x.portee.enPlace?.has(a.nom);
          return this.ecrireAffectation(e, a.nom, (actuel) => `V.${surPlace ? 'ChangerElementSurPlace' : 'AvecElement'}(${actuel}, ${this.x.expr(position)}, ${this.x.expr(a.valeur)})`);
        }
        return this.ecrireAffectation(e, a.nom, (actuel) => (a.champs?.length ? `V.AvecChamp(${actuel}, new[] { ${a.champs.map((ch) => chaineCs(cleJson(ch))).join(', ')} }, ${this.x.expr(a.valeur)})` : this.x.pourListeEnPlace(a.nom, a.valeur)));
      }
      case 'locale': {
        const nom = nomCs(a.nom);
        e.ligne(`object? ${nom} = ${this.x.pourListeEnPlace(a.nom, a.valeur)};`);
        this.x.portee.variables.set(a.nom, { lire: nom, locale: nom });
        return;
      }
      case 'lectureFichier': {
        const nom = nomCs(a.nom);
        e.ligne(`object? ${nom} = await Fichiers.${c.essai ? 'Octets' : 'OctetsOuDire'}(${this.x.expr(a.fichier)});`);
        if (!c.essai) e.ligne(`if (${nom} is null) return;`);
        this.x.portee.variables.set(a.nom, { lire: nom, locale: nom });
        return;
      }
      case 'ajout':
        // Une liste de la fonction grandit sur place ; celle d'une page est remplacée, pour qu'elle se redessine.
        return this.ecrireAffectation(e, a.liste, (actuel) => `V.${a.unique ? 'AjouterUnique' : this.x.portee.enPlace?.has(a.liste) ? 'AjouterSurPlace' : 'Ajouter'}(${actuel}, ${this.x.expr(a.valeur)})`);
      case 'retrait':
        return this.ecrireAffectation(e, a.liste, (actuel) => `V.Retirer(${actuel}, ${this.x.expr(a.valeur)})`);
      case 'si':
        e.ligne(`if (${this.x.condition(a.test)})`);
        e.ligne('{');
        this.branche(e, a.alors, c);
        e.ligne('}');
        if (a.sinon.length > 0) {
          e.ligne('else');
          e.ligne('{');
          this.branche(e, a.sinon, c);
          e.ligne('}');
        }
        return;
      case 'repetition': {
        const element = this.x.nouveauNom('Element');
        const nom = nomCs(a.variable);
        // « pour chaque v dans m », m étant un canal : chaque valeur attendue, jusqu'à « fermer m ».
        if (a.canal) {
          e.ligne(`var ${element} = new LectureCanalHumalis(${this.x.expr(a.liste)}, ${this.x.tache ?? 'null'});`);
          e.ligne(`while (await ${element}.Suivante())`);
          e.ligne('{');
          e.indenter(() => e.ligne(`object? ${nom} = ${element}.Valeur;`));
          this.branche(e, a.corps, { ...c, boucle: true }, [[a.variable, { lire: nom, locale: nom }]]);
          e.ligne('}');
          return;
        }
        // « pour chaque n dans pairs(1000000) » : une suite paresseuse (IEnumerable), jamais matérialisée.
        // « pour chaque n de 1 a fin » dans une fonction : tous les entiers, sans le plafond de 10 000 des pages.
        const parcours = a.suite
          ? `V.Suite(${this.x.expr(a.liste)})`
          : a.liste.type === 'intervalle' && (!this.hote.dansUnePage || a.liste.positions)
            ? `V.TousLesEntiers(${this.x.expr(a.liste.debut)}, ${this.x.expr(a.liste.fin)})`
            : `V.L(${this.x.expr(a.liste)})`;
        e.ligne(`foreach (var ${element} in ${parcours})`);
        e.ligne('{');
        e.indenter(() => e.ligne(`object? ${nom} = ${element};`));
        this.branche(e, a.corps, { ...c, boucle: true }, [[a.variable, { lire: nom, locale: nom }]]);
        e.ligne('}');
        return;
      }
      case 'tantQue':
        e.ligne(`while (${this.x.condition(a.test)})`);
        e.ligne('{');
        this.branche(e, a.corps, { ...c, boucle: true });
        e.ligne('}');
        return;
      case 'repeter': {
        const i = this.x.nouveauNom('Fois');
        e.ligne(`for (var ${i} = 0; ${i} < (int)${this.x.enNombre(a.fois)}; ${i}++)`);
        e.ligne('{');
        this.branche(e, a.corps, { ...c, boucle: true });
        e.ligne('}');
        return;
      }
      case 'arreter':
        if (!c.boucle && c.minuterie) {
          e.ligne(`${c.minuterie}?.Arreter();`);
          e.ligne('return;');
        } else if (c.boucle) e.ligne('break;');
        else e.ligne('return;');
        return;
      case 'passer':
        e.ligne(c.boucle ? 'continue;' : 'return;');
        return;
      case 'selon': {
        const valeur = this.x.nouveauNom('Selon');
        e.ligne(`var ${valeur} = ${this.x.expr(a.valeur)};`);
        a.cas.forEach((cas, i) => {
          e.ligne(`${i === 0 ? 'if' : 'else if'} (${cas.valeurs.map((v) => `V.Egal(${valeur}, ${this.x.expr(v)})`).join(' || ')})`);
          e.ligne('{');
          this.branche(e, cas.corps, c);
          e.ligne('}');
        });
        if (a.sinon.length > 0) {
          if (a.cas.length > 0) e.ligne('else');
          e.ligne('{');
          this.branche(e, a.sinon, c);
          e.ligne('}');
        }
        return;
      }
      case 'essayer': {
        const erreur = this.x.nouveauNom('Erreur');
        e.ligne('try');
        e.ligne('{');
        this.branche(e, a.corps, a.implicite ? c : { ...c, essai: true });
        e.ligne('}');
        // Toute erreur, comme sur le web : un refus, une position hors de la liste, une division par zéro… L'arrêt d'une
        // tâche (la page quittée) n'en est pas une : il continue son chemin.
        e.ligne(`catch (Exception ${erreur}) when (${erreur} is not OperationCanceledException)`);
        e.ligne('{');
        // Un nom à elle : C# refuse une seconde « raison » dans le « si erreur » d'un « essayer » écrit dans un « si erreur ».
        const raison = this.x.nouveauNom('Raison');
        e.indenter(() => e.ligne(`object? ${raison} = ${erreur}.Message;`));
        // « erreur.statut » : écrit seulement si « si erreur » le lit.
        const statut = litLeStatut(a.siErreur) ? `statut${erreur.charAt(0).toUpperCase()}${erreur.slice(1)}` : undefined;
        if (statut) e.indenter(() => e.ligne(`object? ${statut} = V.StatutDe(${erreur});`));
        if (c.formulaire) e.indenter(() => e.ligne('garderLesChamps = true;'));
        this.branche(e, a.siErreur, c, [['raison', { lire: raison, locale: raison }], ...(statut ? [[STATUT_DE_L_ERREUR, { lire: statut, locale: statut }] as [string, { lire: string; locale: string }]] : [])]);
        if (a.implicite) e.indenter(() => e.ligne(sortie(c)));
        e.ligne('}');
        return;
      }
      case 'rendre': {
        if (c.outil) {
          e.ligne(`return AgentsAppareil.Json(${this.x.expr(a.valeur)});`);
          return;
        }
        const entier = this.hote.retourEntier;
        e.ligne(`return ${entier ? this.x.versEntier(a.valeur, entier.ou, entier.ouRien) : this.x.lue(a.valeur)};`);
        return;
      }
      case 'produire':
        e.ligne(`yield return ${this.x.lue(a.valeur)};`);
        return;
      case 'attente':
        // Dans une tâche : « arreter t » interrompt l'attente.
        if (this.x.tache) e.ligne(`await Taches.Pause(${this.x.enNombre(a.duree)} * ${a.millisecondes}, ${this.x.tache});`);
        else e.ligne(`await Task.Delay(TimeSpan.FromMilliseconds(Math.Max(0, ${this.x.enNombre(a.duree)}) * ${a.millisecondes}));`);
        return;
      // Les tâches et les canaux (Taches.cs).
      case 'lancementTache':
        e.ligne(`_ = ${this.x.tacheLancee(a)};`);
        return;
      case 'finDeTache':
        e.ligne(a.operation === 'attendre' ? `await Taches.Attendre(${this.x.expr(a.tache)}, ${this.x.tache ?? 'null'});` : `Taches.Arreter(${this.x.expr(a.tache)});`);
        return;
      case 'canal':
        e.ligne(a.operation === 'envoyer' ? `Taches.Envoyer(${this.x.expr(a.canal)}, ${this.x.expr(a.valeur!)}, ${this.x.tache ?? 'null'});` : `Taches.Fermer(${this.x.expr(a.canal)});`);
        return;
      // « en meme temps : » : une tâche par action ; « Task.WhenAll » attend la dernière (et transmet une erreur).
      case 'enMemeTemps': {
        const refuse = this.x.nouveauNom('Refuse');
        const branches = new Ecrivain();
        a.corps.forEach((sous, i) => {
          branches.ligne('((Func<Task>)(async () =>');
          branches.ligne('{');
          this.branche(branches, [sous], { ...c, boucle: false, ensemble: refuse });
          branches.indenter(() => branches.ligne('await Task.CompletedTask;'));
          branches.ligne(`}))()${i < a.corps.length - 1 ? ',' : ''}`);
        });
        const texte = branches.texte().trimEnd();
        // Un envoi refusé dans une branche : les autres finissent, puis la suite de l'événement s'arrête.
        const arrete = texte.includes(`${refuse} = true`);
        if (arrete) e.ligne(`var ${refuse} = false;`);
        e.ligne('await Task.WhenAll(');
        e.indenter(() => texte.split('\n').forEach((l) => e.ligne(l)));
        e.ligne(');');
        if (arrete) e.ligne(`if (${refuse}) ${sortie(c)}`);
        return;
      }
      case 'reseau':
        return this.hote.refuser('« ecouter », « se connecter en tcp », « envoyer … a connexion » et les autres phrases du réseau s\'écrivent dans un programme (--cible programme)');
      case 'systeme':
        return this.hote.refuser('« creer le dossier », « supprimer le fichier » et « lancer la commande » s\'écrivent dans un programme (--cible programme)');
      // « refuser "…" » : une erreur, que « essayer … si erreur » rattrape (« raison »).
      case 'refus':
        e.ligne(`throw new ErreurHumalis(${this.x.enTexte(a.message)});`);
        return;
      case 'message': {
        const args = [this.x.enTexte(a.texte), chaineCs(a.genre)];
        if (a.duree || a.persistant || a.action) args.push(a.duree ? this.x.enNombre(a.duree) : '4000');
        if (a.persistant || a.action) args.push(a.persistant ? 'true' : 'false');
        if (a.action) {
          e.ligne(`Messages.Afficher(${args.join(', ')}, ${chaineCs(a.action.libelle)}, async () =>`);
          e.ligne('{');
          this.branche(e, a.action.actions, { essai: false, boucle: false });
          e.indenter(() => e.ligne('await Task.CompletedTask;'));
          e.ligne('});');
        } else e.ligne(`Messages.Afficher(${args.join(', ')});`);
        return;
      }
      case 'confirmation': {
        const options = a.ouiEnLangues || a.nonEnLangues || a.oui !== 'Oui' || a.non !== 'Non' ? `, ${a.ouiEnLangues ? this.x.enTexte(a.ouiEnLangues) : chaineCs(a.oui)}, ${a.nonEnLangues ? this.x.enTexte(a.nonEnLangues) : chaineCs(a.non)}` : '';
        e.ligne(`if (await Messages.Confirmer(${this.x.enTexte(a.question)}${options}))`);
        e.ligne('{');
        this.branche(e, a.alors, c);
        e.ligne('}');
        if (a.sinon.length > 0) {
          e.ligne('else');
          e.ligne('{');
          this.branche(e, a.sinon, c);
          e.ligne('}');
        }
        return;
      }
      case 'minuterie': {
        if (!this.hote.dansUnePage) return this.hote.refuser('une minuterie dans une fonction');
        const nom = this.x.nouveauNom('Minuterie');
        const tantQue = a.tantQue ? `, () => ${this.x.condition(a.tantQue)}` : '';
        e.ligne(`Minuterie? ${nom} = null;`);
        e.ligne(`${nom} = Minuterie.${a.mode === 'apres' ? 'Apres' : 'Toutes'}(${this.x.enNombre(a.millisecondes)}, async () =>`);
        e.ligne('{');
        this.branche(e, a.corps, { essai: false, boucle: false, minuterie: nom });
        e.indenter(() => e.ligne('await Task.CompletedTask;'));
        e.ligne(`}${tantQue});`);
        e.ligne(`Arreter(${nom});`);
        return;
      }
      case 'visibilite':
        for (const id of a.ids) e.ligne(`Visibilite(${chaineCs(id)}${this.hote.fenetres.has(id) ? ', false' : ''}).Ecrire(${a.visible});`);
        return;
      case 'changerTexte':
        for (const id of a.ids) e.ligne(`ChangerTexte(${chaineCs(id)}, ${this.x.enTexte(a.texte)});`);
        return;
      case 'navigation':
        return this.navigation(e, a.ecran, a.arguments, a.continuer);
      case 'filtre':
        return this.ecrireAffectation(e, a.nom, () => this.x.expr(a.valeur));
      case 'retour':
        e.ligne(`Routeur.Revenir(${a.vers !== undefined ? chaineCs(a.vers) : ''});`);
        return;
      case 'viderChamp': {
        const champ = this.x.portee.champs.get(a.id);
        if (champ) e.ligne(`${champ.signal}.Ecrire(${champ.sorte === 'case' ? 'false' : champ.sorte === 'nombre' ? '(object?)null' : '""'});`);
        return;
      }
      case 'remplirChamp': {
        // « remplir champ … avec … » : comme une valeur de départ (« avec valeur »).
        const champ = this.x.portee.champs.get(a.id);
        if (champ) e.ligne(`${champ.signal}.Ecrire(${champ.sorte === 'case' ? 'V.B' : champ.sorte === 'nombre' ? 'V.N' : 'V.T'}(${this.x.expr(a.valeur)}));`);
        return;
      }
      case 'theme':
        e.ligne(`Apparence.Definir(${chaineCs(a.valeur)});`);
        return;
      case 'nombreIcone':
        e.ligne(`IconeApplication.Nombre(${this.x.enNombre(a.valeur)});`);
        return;
      case 'impression':
        e.ligne('ImpressionHumalis.Imprimer();');
        return;
      case 'copie': {
        const message = a.message === null ? 'null' : a.texte ? this.x.enTexte(a.texte) : chaineCs(a.message);
        e.ligne(`Messages.Copier(${this.x.enTexte(a.valeur)}, ${message}${this.hote.copieReservee?.(a.valeur) ? ', secret: true' : ''});`);
        return;
      }
      case 'partage': {
        // Pas de feuille de partage ici : le texte (et le lien externe) vont au presse-papiers.
        const lien = a.lien && 'externe' in a.lien ? ` + "\\n" + ${chaineCs(a.lien.externe)}` : '';
        e.ligne(`Messages.Copier(${this.x.enTexte(a.texte)}${lien}, "Copié : vous pouvez le coller où vous voulez.");`);
        return;
      }
      case 'telechargementSource': {
        const appel = `if (!await Serveur.TelechargerDeLaSource(${this.adresse(a)}, ${sourceCs(a.source)}, ${this.x.enTexte(a.fichier)}, Messages.CheminPourEnregistrer)) ${sortie(c)}`;
        if (c.essai) { e.ligne(appel); return; }
        const n = ++this.numero;
        e.ligne('try');
        e.bloc('{', () => e.ligne(appel), '}');
        e.ligne(`catch (ErreurHumalis hErreur${n})`);
        e.bloc('{', () => { e.ligne(`Messages.Afficher(hErreur${n}.Message, "erreur");`); e.ligne(sortie(c)); }, '}');
        return;
      }
      case 'telechargementCsv':
        e.ligne(`if (!await Messages.TelechargerCsv(${this.x.expr(a.liste)}, ${chaineCs(a.fichier)})) ${sortie(c)}`);
        return;
      case 'enregistrerImage':
        e.ligne(`V.VisionEnregistrer(${this.x.expr(a.image)}, ${this.x.enTexte(a.chemin)});`);
        return;
      case 'etalonnerCamera': {
        const appel = `V.VisionEtalonner(${this.x.expr(a.images)}, ${this.x.expr(a.colonnes)}, ${this.x.expr(a.lignes)}, ${this.x.expr(a.tailleCase)})`;
        const lieu = this.x.portee.variables.get(a.variable);
        if (lieu) {
          const ecrire = this.affecter(lieu, a.variable, appel);
          if (ecrire) e.ligne(ecrire);
        } else {
          const nom = nomCs(a.variable);
          e.ligne(`object? ${nom} = ${appel};`);
          this.x.portee.variables.set(a.variable, { lire: nom, locale: nom });
        }
        return;
      }
      case 'transcription': {
        if (!this.hote.dansUnePage) return this.hote.refuser('« transcrire » dans une fonction');
        const lieu = this.lieu(a.variable);
        if (!lieu) return;
        const n = ++this.numero;
        e.ligne(`var hTexte${n} = await Parole.Transcrire(${this.x.expr(a.audio)});`);
        const ecrire = this.affecter(lieu, a.variable, `hTexte${n}`);
        if (ecrire) e.ligne(`if (hTexte${n} is not null) ${ecrire}`);
        return;
      }
      case 'demandeIa': {
        if (!this.hote.dansUnePage) return this.hote.refuser('« demander a ia » dans une fonction');
        const lieu = this.lieu(a.variable);
        if (!lieu) return;
        const q = a.question;
        const avecValeurs = q.type === 'texte' && !q.versions && q.parties.some((p) => 'variable' in p);
        const questionMorceaux = (): string => {
          if (!avecValeurs || q.type !== 'texte') return this.x.enTexte(q);
          const items = q.parties.map((p) => ('variable' in p
            ? `V.FicheDe(("d", ${this.x.enTexte({ type: 'texte', parties: [p] })}))`
            : `V.FicheDe(("t", ${chaineCs(p.texte)}))`));
          return `new Liste { ${items.join(', ')} }`;
        };
        const ecrireValeur = (v: string) => this.affecter(lieu, a.variable, a.comme !== undefined ? v : `V.T(${v})`) ?? '';
        if (a.appareil) {
          const methode = c.essai ? 'DemanderOuEchouer' : 'Demander';
          const commeArg = a.comme !== undefined ? chaineCs(a.comme) : 'null';
          e.ligne(`await IaAppareil.${methode}(${chaineCs(a.ia ?? '')}, ${questionMorceaux()}, ${commeArg}, hRep => { ${ecrireValeur('hRep')} });`);
          return;
        }
        if (a.comme !== undefined || a.image || avecValeurs) {
          const n = ++this.numero;
          if (a.image) {
            if (c.essai) {
              e.ligne(`var hImg${n} = IaServeur.ImageIa(${this.x.expr(a.image)});`);
            } else {
              e.ligne(`Fiche hImg${n};`);
              e.ligne(`try { hImg${n} = IaServeur.ImageIa(${this.x.expr(a.image)}); }`);
              e.ligne(`catch (ErreurHumalis hErrImg${n}) { Messages.Afficher(hErrImg${n}.Message, "erreur"); return; }`);
            }
          }
          const paires = [
            `("question", ${questionMorceaux()})`,
            ...(a.ia !== undefined ? [`("ia", ${chaineCs(a.ia)})`] : []),
            ...(a.comme !== undefined ? [`("comme", ${chaineCs(a.comme)})`] : []),
            ...(a.image ? [`("image", hImg${n})`] : []),
          ];
          const methode = c.essai ? 'DemanderAvecOuEchouer' : 'DemanderAvec';
          e.ligne(`await IaServeur.${methode}(V.FicheDe(${paires.join(', ')}), hRep => { ${ecrireValeur('hRep')} });`);
          return;
        }
        const init = this.affecter(lieu, a.variable, '""');
        if (init) e.ligne(init);
        const lireActuel = lieu.signal ? `${lieu.signal}.Valeur` : lieu.lire;
        const ajout = this.affecter(lieu, a.variable, `V.T(${lireActuel}) + hMorceau`) ?? '';
        const methode = c.essai ? 'DemanderOuEchouer' : 'Demander';
        const iaArg = a.ia !== undefined ? chaineCs(a.ia) : 'null';
        e.ligne(`await IaServeur.${methode}(${this.x.enTexte(q)}, ${iaArg}, hMorceau => { ${ajout} });`);
        return;
      }
      case 'classerIa': {
        if (!this.hote.dansUnePage) return this.hote.refuser('« classer » dans une fonction');
        const lieu = this.lieu(a.variable);
        if (!lieu) return;
        const ecrire = this.affecter(lieu, a.variable, 'V.T(hRep)') ?? '';
        const methode = c.essai ? 'DemanderAvecOuEchouer' : 'DemanderAvec';
        e.ligne(`await IaServeur.${methode}(V.FicheDe(("classer", ${this.x.enTexte(a.valeur)}), ("parmi", (double)${a.parmi})), hRep => { ${ecrire} });`);
        return;
      }
      case 'parlerAgent': {
        if (!this.hote.dansUnePage) return this.hote.refuser('« parler a agent » dans une fonction');
        const lieu = this.lieu(a.variable);
        if (!lieu) return;
        const init = this.affecter(lieu, a.variable, '""');
        if (init) e.ligne(init);
        const ecrire = this.affecter(lieu, a.variable, 'hRep') ?? '';
        if (a.appareil) {
          const n = ++this.numero;
          e.ligne(`var hOutils${n} = new Dictionary<string, OutilAgentHumalis>(StringComparer.Ordinal)`);
          e.ligne('{');
          e.indenter(() => {
            for (const outil of a.outils ?? []) {
              e.ligne(`[${chaineCs(outil.nom)}] = async argumentsOutil =>`);
              e.ligne('{');
              const noms: [string, Lieu][] = [];
              e.indenter(() => {
                for (const p of outil.parametres) {
                  const nom = nomCs(p.nom);
                  const lu = `argumentsOutil.GetValueOrDefault(${chaineCs(p.cle)})`;
                  const conv = p.typeValeur.genre === 'nombre'
                    ? `AgentsAppareil.Nombre(${lu})`
                    : p.typeValeur.genre === 'booleen'
                      ? `AgentsAppareil.Booleen(${lu})`
                      : `AgentsAppareil.Texte(${lu})`;
                  e.ligne(`object? ${nom} = ${conv};`);
                  noms.push([p.nom, { lire: nom, locale: nom }]);
                }
              });
              this.branche(e, outil.corps, { ...c, essai: true, outil: true }, noms);
              if (!outil.rend || !outil.corps.some((x) => x.type === 'rendre')) {
                e.indenter(() => {
                  e.ligne('await Task.CompletedTask;');
                  e.ligne(outil.rend ? 'return "null";' : 'return null;');
                });
              }
              e.ligne('},');
            }
          });
          e.ligne('};');
          const methode = c.essai ? 'ParlerOuEchouer' : 'Parler';
          e.ligne(`await AgentsAppareil.${methode}(${chaineCs(a.agent)}, ${this.x.enTexte(a.message)}, hOutils${n}, hRep => { ${ecrire} });`);
          return;
        }
        const methode = c.essai ? 'ParlerOuEchouer' : 'Parler';
        e.ligne(`await AgentsServeur.${methode}(${chaineCs(a.route)}, ${chaineCs(a.agent)}, ${this.x.enTexte(a.message)}, hRep => { ${ecrire} });`);
        return;
      }
      case 'lectureVoix':
        e.ligne(`await Parole.LireAVoixHaute(${this.x.enTexte(a.texte)});`);
        return;
      case 'fichierColle': {
        const lieu = this.lieu(a.variable);
        if (!lieu) return;
        const colle = `hColle${++this.numero}`;
        const ecrire = this.affecter(lieu, a.variable, colle);
        if (ecrire) e.ligne(`if (CollageHumalis.Fichier is { } ${colle}) ${ecrire}`);
        return;
      }
      case 'enregistrerAudio':
      case 'enregistrerVideo':
      case 'recadrerPhoto': {
        if (!this.hote.dansUnePage) return this.hote.refuser('un enregistrement ou un recadrage dans une fonction');
        const lieu = this.lieu(a.variable);
        if (!lieu) return;
        const appel = a.type === 'recadrerPhoto' ? `Recadrage.Photo(${lieu.lire})` : a.type === 'enregistrerAudio' && a.sansFenetre ? 'EnregistrementSansFenetre.Commencer()' : `Enregistrement.Media(${chaineCs(a.type === 'enregistrerAudio' ? 'audio' : 'video')})`;
        const n = ++this.numero;
        e.ligne(`var hMedia${n} = await ${appel};`);
        const ecrire = this.affecter(lieu, a.variable, `hMedia${n}`);
        if (ecrire) e.ligne(`if (hMedia${n} is not null) ${ecrire}`);
        return;
      }
      case 'photoEcran': {
        // « hors ligne » vers une source : l'écran d'avant, pour garder ce que l'événement change (EnvoisSources.cs).
        if (!a.encore) e.ligne(`var hEcran${a.numero} = new PhotoHumalis();`);
        this.photos.set(a.numero, [...new Map([...(this.photos.get(a.numero) ?? []), ...a.variables].map((v) => [v.repere, v])).values()]);
        for (const v of a.variables) {
          const lue = this.lieu(v.nom);
          if (lue) e.ligne(`hEcran${a.numero}.Prendre(${chaineCs(v.repere)}, ${lue.lire});`);
        }
        return;
      }
      case 'requete':
        return this.requete(e, a, c);
      case 'relirePage':
        e.ligne('BlocHumalis.RelireLaPage();');
        return;
      case 'recharger':
        e.ligne(`await Recharger(${cleEtatCs(a.variable)});`);
        return;
      case 'suppression':
      case 'modification':
        return this.ecriture(e, a, c);
      case 'paiement': {
        if (!this.hote.dansUnePage) return this.hote.refuser('« payer » dans une fonction');
        const appel = `${chaineCs(a.adresse)}, Serveur.Identifiant(${this.x.expr(a.objet)})`;
        if (c.essai) e.ligne(`await Serveur.PayerOuEchouer(${appel});`);
        else e.ligne(`if (!await Serveur.Payer(${appel})) ${sortie(c)}`);
        return;
      }
      case 'optimiste':
        return this.optimiste(e, a, c);
      case 'envoiFichier':
        return this.envoiFichier(e, a, c);
      case 'connexion':
        return this.entree(e, c, `Session.SeConnecter(${this.x.enTexte(a.email)}, ${this.x.enTexte(a.motDePasse)})`);
      case 'retraitJetons':
        return this.ecrireAffectation(e, a.nom, (actuel) => `Session.SansJetons(${actuel})`);
      case 'ouvertureSession':
        if (!this.hote.dansUnePage) return this.hote.refuser('ouvrir la session dans une fonction');
        return this.compte(e, c, `Session.OuvrirAvecReponse(${this.x.expr(a.reponse)})`);
      case 'connexionGoogle':
      case 'connexionApple': {
        if (!a.externe && a.type === 'connexionGoogle') return this.entree(e, c, 'ConnexionGoogleHumalis.SeConnecter()');
        if (!a.externe) return this.hote.refuser(`« ${NOMS_ACTIONS[a.type]} »`);
        // Google : la connexion d'une application installée, navigateur du système et retour local (ConnexionGoogle.cs).
        if (a.type === 'connexionGoogle') {
          const code = a.externe.code ? this.x.enTexte(a.externe.code) : 'null';
          this.entree(e, c, `ConnexionGoogleHumalis.SeConnecterParAPI(${chaineCs(a.externe.prefixe)}, ${code})`);
          return;
        }
        // Apple : l'échange demande une adresse de retour en https, que ces routes n'ont pas pour Windows.
        this.hote.avertir?.("« se connecter avec apple par … » sur Windows : l'échange d'Apple demande une adresse de retour en https, que ces routes n'ont pas pour Windows ; l'application dit à la personne que la connexion n'y est pas proposée.", a.ligne);
        const raison = chaineCs(`La connexion avec Apple n'est pas proposée sur Windows par ce serveur.`);
        e.ligne(`if (Messages.Refuser(${raison}, ${c.essai ? 'true' : 'false'})) return;`);
        return;
      }
      case 'signatureDefi': {
        if (!this.hote.dansUnePage) return this.hote.refuser('une signature avec une clé d\'accès dans une fonction');
        const lieu = this.lieu(a.resultat);
        if (!lieu) return;
        const n = ++this.numero;
        e.ligne(`var hSignee${n} = await CompteSecurise.SignerDefi(${this.x.expr(a.options)}, ${c.essai ? 'true' : 'false'});`);
        e.ligne(`if (hSignee${n} is null) return;`);
        e.ligne(this.affecter(lieu, a.resultat, `hSignee${n}`));
        return;
      }
      case 'accordGoogle': {
        if (!this.hote.dansUnePage) return this.hote.refuser('un accord de Google dans une fonction');
        const lieu = this.lieu(a.resultat);
        if (!lieu) return;
        const n = ++this.numero;
        e.ligne(`var hAccord${n} = await ConnexionGoogleHumalis.Accord(${c.essai ? 'true' : 'false'}${a.identifiant ? `, ${this.x.enTexte(a.identifiant)}` : ''});`);
        e.ligne(`if (hAccord${n} is null) return;`);
        e.ligne(this.affecter(lieu, a.resultat, `hAccord${n}`));
        return;
      }
      case 'compteSecurise': {
        if (!this.hote.dansUnePage) return this.hote.refuser('une action sur le compte dans une fonction');
        const methode = a.quoi === 'connexionCle' ? 'SeConnecterParCle' : a.quoi === 'ajoutCle' ? 'AjouterCle' : 'Activer';
        e.ligne(`if (!await CompteSecurise.${methode}(${c.essai})) return;`);
        return;
      }
      case 'changementMotDePasse':
        return this.compte(e, c, `Session.ChangerMotDePasse(${this.x.enTexte(a.actuel)}, ${this.x.enTexte(a.nouveau)})`);
      case 'creationCompte':
        return this.compte(e, c, `Session.CreerMonCompte(${this.x.enTexte(a.email)}, ${this.x.enTexte(a.motDePasse)}${a.champs?.length ? `, V.FicheDe(${a.champs.map((ch) => `(${chaineCs(cleJson(ch.champ))}, ${this.x.expr(ch.valeur)})`).join(', ')})` : ''})`);
      case 'confirmationAdresse':
        // Le lien reçu par e-mail ouvre le site, pas l'application : le geste le dit, et « si erreur » le reçoit.
        return this.compte(e, c, 'Session.ConfirmerMonAdresse()');
      case 'deconnexion':
        e.ligne('await Session.SeDeconnecter();');
        return;
      case 'suppressionCompte':
        // Réussie, la session se ferme comme avec « se deconnecter » ; refusée, le message du serveur.
        return this.compte(e, c, `Session.SupprimerMonCompte(${a.motDePasse ? this.x.enTexte(a.motDePasse) : 'null'})`);
      case 'langue':
        e.ligne(a.code === 'automatique' ? 'Langues.SuivreAppareil();' : `Langues.Changer(${chaineCs(a.code)});`);
        return;
      // Les réunions et les appels (Humalis/Reunion.cs, par LiveKit).
      case 'gesteReunion':
        e.ligne(a.valeur ? `await Reunion.Rejoindre(${this.x.enTexte(a.valeur)});` : `await Reunion.${a.geste.charAt(0).toUpperCase()}${a.geste.slice(1)}();`);
        return;
      // Formes sans sens sur Windows (activité en direct, assistant vocal) : ignorées comme la forme elle-même.
      case 'activite':
        e.ligne(`// « ${a.mode} activite "${commentaireCs(a.nom)}" » : pas d'activité en direct sur Windows.`);
        return;
      case 'dire':
        e.ligne('// « dire » : pas d\'assistant vocal sur Windows.');
        return;
      // « noter … » : [Conditional("DEBUG")] retire l'appel (et le calcul des valeurs) d'une construction Release.
      case 'note':
        // « journal … » : Trace et le fichier du jour, aussi en Release (HumalisJournal.cs).
        if (a.niveau) {
          e.ligne(`HumalisJournal.Ecrire(${chaineCs(a.niveau)}, ${chaineCs(lieuNote(a.ligne))}${a.valeurs.map((v) => `, (${chaineCs(v.libelle)}, (object?)(${this.x.expr(v.valeur)}), ${v.titre ? 'true' : 'false'})`).join('')});`);
          return;
        }
        e.ligne(`HumalisNotes.Noter(${chaineCs(lieuNote(a.ligne))}${a.valeurs.map((v) => `, (${chaineCs(v.libelle)}, (object?)(${this.x.expr(v.valeur)}), ${v.titre ? 'true' : 'false'})`).join('')});`);
        return;
      case 'parallele': {
        // « pour chaque i … sur la carte graphique » : en C#, sur le processeur, en précision simple (CarteGraphique.cs).
        const n = this.x.nouveauNom('Noyau');
        const cpu = ecrireNoyau('csharp', a.noyau, a.corps, a.variable, a.noyau.definitions ?? [], n).code;
        e.ligne('{');
        e.indenter(() => {
          for (const l of cpu.split('\n')) e.ligne(l);
          a.noyau.listes.forEach((l, k) => e.ligne(`var ${n}_l${k} = CarteGraphiqueHumalis.Simple(${this.x.expr({ type: 'variable', nom: l.nom })});`));
          e.ligne(`var ${n}_debut = Math.Truncate(${this.x.enNombre(a.debut)});`);
          e.ligne(`var ${n}_tours = Math.Max(0, (int)(Math.Truncate(${this.x.enNombre(a.fin)}) - ${n}_debut) + 1);`);
          const scalaires = a.noyau.scalaires.map((s) => (s.genre === 'booleen' ? `(V.B(${this.x.expr({ type: 'variable', nom: s.nom })}) ? 1f : 0f)` : `(float)V.N(${this.x.expr({ type: 'variable', nom: s.nom })})`));
          const p = [`(float)${n}_debut`, `${n}_tours`, ...a.noyau.listes.map((_, k) => `${n}_l${k}.Length`), ...scalaires];
          e.ligne(`var ${n}_b = new float[][] { ${a.noyau.listes.map((_, k) => `${n}_l${k}`).join(', ')} };`);
          e.ligne(`${n}(new float[] { ${p.join(', ')} }, ${n}_b);`);
          a.noyau.listes.forEach((l, k) => {
            if (!l.ecrite) return;
            const lieu = this.lieu(l.nom);
            const ligne = lieu && this.affecter(lieu, l.nom, `CarteGraphiqueHumalis.Doubles(${n}_b[${k}])`);
            if (ligne) e.ligne(ligne);
          });
        });
        e.ligne('}');
        return;
      }
      case 'physique': {
        // La physique (Humalis/Physique.cs) : le pas, pousser, une force, conduire, deplacer un personnage.
        if (a.operation === 'avancer') {
          e.ligne('PhysiqueHumalis.Avancer();');
          return;
        }
        const n = (v: Valeur | undefined) => (v ? this.x.enNombre(v) : '0');
        const objet = this.x.expr(a.objet!);
        if (a.operation === 'conduire') e.ligne(`PhysiqueHumalis.Conduire(${objet}, ${n(a.acceleration)}, ${n(a.direction)}, ${n(a.frein)});`);
        else e.ligne(`PhysiqueHumalis.${a.operation === 'pousser' ? 'Pousser' : a.operation === 'force' ? 'Force' : 'Deplacer'}(${objet}, ${(a.vecteur ?? []).map((v) => n(v)).join(', ')});`);
        return;
      }
      case 'son': {
        // Les sons d'un jeu (Humalis/Jeux.cs) : un fichier recopié dans l'application, ou une adresse.
        if (a.operation === 'arreterMusique') {
          e.ligne('JeuHumalis.ArreterMusique();');
          return;
        }
        if (a.operation === 'tourner') {
          e.ligne(`Camera3dHumalis.Tourner(${a.angle ? this.x.enNombre(a.angle) : '0'});`);
          return;
        }
        if (a.operation === 'vibrer') {
          e.ligne(`JeuHumalis.Vibrer(${a.duree ? this.x.enNombre(a.duree) : '0.2'}, ${a.manette ?? 1});`);
          return;
        }
        if (a.valeur) {
          e.ligne(`MediasSources.Jouer(${this.x.enTexte(a.valeur)}${a.volume ? `, ${this.x.enNombre(a.volume)}` : ''});`);
          return;
        }
        const fichier = a.fichier ?? '';
        const source = chaineCs(estFichierLocal(fichier) ? nomDeLaCopie(fichier) : fichier);
        const volume = a.volume ? `, ${this.x.enNombre(a.volume)}` : '';
        const depuis = a.depuis ? `, depuis: ${this.x.expr(a.depuis)}` : '';
        e.ligne(a.operation === 'son' ? `JeuHumalis.JouerSon(${source}${volume}${depuis});` : `JeuHumalis.JouerMusique(${source}, ${a.boucle ? 'true' : 'false'}${volume});`);
        return;
      }
      case 'jouerSequence':
        e.ligne(`Sequence3dHumalis.Jouer(${chaineCs(a.nom)});`);
        return;
      case 'reussiteExperience':
        e.ligne(`ExperiencesHumalis.Reussite(${chaineCs(a.nom)});`);
        return;
      default:
        return this.hote.refuser(`« ${NOMS_ACTIONS[a.type] ?? a.type} »`);
    }
  }

  private navigation(e: Ecrivain, ecran: Valeur, args?: ArgumentsPage, continuer?: boolean): void {
    const fixe = ecran.type === 'texte' && !ecran.versions && ecran.parties.every((p) => 'texte' in p) ? ecran.parties.map((p) => ('texte' in p ? p.texte : '')).join('') : undefined;
    const page = fixe !== undefined ? chaineCs(fixe) : this.x.enTexte(ecran);
    // Une adresse (https, http, mailto, tel) s'ouvre dehors ; une variable peut valoir une adresse ou une page :
    // la même règle que le web (AllerAdresse).
    if (!continuer && !args?.length && (fixe === undefined || lireCible(fixe).externe)) {
      e.ligne(`_ = Routeur.AllerAdresse(${page});`);
      return;
    }
    e.ligne(`Routeur.${continuer ? 'Continuer' : 'Aller'}(${page}${this.arguments(args)});`);
  }

  /** `, new Arguments { ["id"] = … }` : les valeurs données à la page. */
  arguments(args?: ArgumentsPage): string {
    if (!args?.length) return '';
    return `, new Arguments { ${args.map((a) => `[${chaineCs(a.nom)}] = ${this.x.expr(a.valeur)}`).join(', ')} }`;
  }

  /** Une action sur le compte : refusée, le message s'affiche et la suite ne s'exécute pas. */
  /** Une connexion. Abandonnée à l'écran du code : la suite ne s'exécute pas, sans message. */
  private entree(e: Ecrivain, c: Cadre, appel: string): void {
    if (c.essai) e.ligne(`if (!await ${appel}) return;`);
    else this.compte(e, c, appel);
  }

  private compte(e: Ecrivain, c: Cadre, appel: string): void {
    if (c.essai) e.ligne(`await ${appel};`);
    else e.ligne(`if (!await Session.AfficherSiRefus(() => ${appel})) ${sortie(c)}`);
  }

  // ─── Serveur ─────────────────────────────────────────────────────────────

  /** `V.FicheDe(("email", …))` : les données envoyées, sous les noms que le serveur attend. */
  private donnees(valeurs: Valeur[], cles: (string | undefined)[] | undefined, versLeServeur: boolean): string {
    const paires = valeurs.map((v, i) => {
      const ecrite = cles?.[i];
      const cle = ecrite !== undefined ? (versLeServeur && /^[A-Za-z_]\w*$/.test(ecrite) ? cleJson(ecrite) : ecrite) : v.type === 'champ' ? (this.x.portee.champs.get(v.id)?.cle ?? v.id) : v.type === 'variable' ? cleJson(v.nom) : v.type === 'champDonnee' ? cleJson(v.champ) : 'valeur';
      return `(${chaineCs(cle)}, ${this.x.expr(v)})`;
    });
    return `V.FicheDe(${paires.join(', ')})`;
  }

  /** L'adresse d'un appel : un texte, ou ses morceaux et ses valeurs (« organisations/{organisation}/problemes »). */
  private adresse(a: { adresse: string; morceaux?: MorceauAdresseRI[] }): string {
    if (!a.morceaux) return chaineCs(a.adresse);
    const { textes, valeurs } = decouperAdresse(a.morceaux);
    return `AdresseHumalis.Avec(new[] { ${textes.map(chaineCs).join(', ')} }, ${valeurs.map((v) => this.x.expr(v)).join(', ')})`;
  }

  /** « … et recevoir chaque evenement : » : le bloc se joue à chaque fiche ; la page ferme la réponse en partant. */
  private recevoirChaque(e: Ecrivain, a: Extract<Action, { type: 'requete' }>, c: Cadre): void {
    const nom = nomCs(a.recu!.nom), n = ++this.numero;
    const filtres = (a.filtrant ?? []).map((f) => `(${chaineCs(f.cle)}, ${this.x.expr(f.valeur)})`);
    const reglages = `${this.adresse(a)}, ${this.donnees(a.donnees, a.cles, false)}, ${sourceCs(a.source!)}, hSuites, async ${nom} =>`;
    // Hors de « essayer », un envoi refusé dans le bloc arrête l'événement : la réponse se ferme, la suite n'est pas jouée.
    const refus = `hRefus${n}`, bloc = new Ecrivain();
    this.branche(bloc, a.corps!, { ...c, boucle: false, ensemble: c.essai ? undefined : refus }, [[a.recu!.nom, { lire: nom, locale: nom }]]);
    const texte = bloc.texte().trimEnd(), arrete = texte.includes(`${refus} = true`);
    if (arrete) e.ligne(`var ${refus} = false;`);
    e.ligne(`${c.essai ? 'await Serveur.RecevoirOuEchouer' : `var hRecu${n} = await Serveur.Recevoir`}(${reglages}`);
    e.ligne('{');
    if (texte) texte.split('\n').forEach((l) => e.ligne(l));
    e.ligne(`}${filtres.length ? `, new (string, object?)[] { ${filtres.join(', ')} }` : ''}${arrete ? `, tantQue: () => !${refus}` : ''});`);
    if (!c.essai) e.ligne(`if (!hRecu${n}${arrete ? ` || ${refus}` : ''}) ${sortie(c)}`);
  }

  private readonly photos = new Map<number, { nom: string; repere: string; forme: FormeGardee }[]>();

  /** « … hors ligne » vers une source : gardé avec ce qu'il a changé à l'écran, puis envoyé. */
  private plusTard(e: Ecrivain, a: { source?: string; photo?: number }, methode: string, adresse: string, envoi: string, id: string, c: Cadre): void {
    const photo = a.photo === undefined ? [] : this.photos.get(a.photo) ?? [];
    const ecran = photo.flatMap((v) => { const lue = this.lieu(v.nom); return lue ? [`(${formeCs(v.forme)}, ${chaineCs(v.repere)}, hEcran${a.photo}[${chaineCs(v.repere)}], ${lue.lire})`] : []; });
    const appel = `(${[sourceCs(a.source!), chaineCs(methode), adresse, envoi, id, ...ecran].join(', ')})`;
    e.ligne(c.essai ? `await EnvoisDesSources.Envoyer${appel};` : `if (!await EnvoisDesSources.EnvoyerReussi${appel}) ${sortie(c)}`);
  }

  private requete(e: Ecrivain, a: Extract<Action, { type: 'requete' }>, c: Cadre): void {
    if (a.corps) return this.recevoirChaque(e, a, c);
    if (!this.hote.dansUnePage) return this.hote.refuser('une requête dans une fonction');
    const options: string[] = [];
    if (a.mode === 'envoyer') options.push(`envoi: ${this.donnees(a.donnees, a.cles, a.source === undefined)}`);
    if (a.mode === 'lireUn') options.push(`id: ${this.x.enTexte(a.donnees[0])}`);
    if (a.source !== undefined) options.push(`source: ${sourceCs(a.source)}`);
    if (a.filtrant?.length) options.push(`filtres: new (string, object?)[] { ${a.filtrant.map((f) => `(${chaineCs(f.cle)}, ${this.x.expr(f.valeur)})`).join(', ')} }`);
    if (a.dans !== undefined) options.push(`dans: ${chaineCs(a.dans)}`);
    if (a.rend !== undefined) options.push(`rend: ${chaineCs(a.rend)}`);
    const adresse = this.adresse(a);
    const resultat = a.resultat !== undefined ? this.lieu(a.resultat) : undefined;
    if (a.resultat !== undefined && !resultat) return;

    if (a.enAttente && a.source !== undefined) return this.plusTard(e, a, 'POST', adresse, this.donnees(a.donnees, a.cles, false), 'null', c);
    if (!resultat) {
      const fin = options.length ? `, ${options.join(', ')}` : '';
      if (c.essai) e.ligne(`await Serveur.Appel(${adresse}${fin}, sansReponse: true);`);
      else if (a.mode === 'envoyer') e.ligne(`if (!await Serveur.Reussi(${adresse}${fin})) ${sortie(c)}`);
      else e.ligne(`await Serveur.Reussi(${adresse}${fin});`);
      return;
    }

    const suivie = this.hote.etatsRequetes.has(a.resultat!);
    const n = ++this.numero;
    // « La dernière requête gagne » : pour une même variable, seule la dernière demande partie écrit la valeur et son état. Une
    // variable partagée a un seul registre pour toute l'application : la demande d'une autre page compte aussi.
    const cle = chaineCs(resultat.signal?.startsWith('Partage.') ? `partage:${a.resultat}` : a.resultat!);
    const derniere = `EstDernier(${cle}, hJeton${n})`;
    const numeroter = () => e.ligne(`var hJeton${n} = Jeton(${cle});`);
    if (suivie) options.push(`suivi: Etat(${cleEtatCs(a.resultat!)}).Si(() => ${derniere})`);
    // La forme de la réponse, pour y poser ce qu'un envoi « hors ligne » a changé à l'écran.
    if (a.pose && a.garde !== 'preparer') options.push(`pose: new PoseHumalis(${[formeCs(a.pose.forme), ...a.pose.variables.map((v) => `(${chaineCs(v.repere)}, new string[] { ${v.chemin.map(chaineCs).join(', ')} })`)].join(', ')})`);
    const fin = options.length ? `, ${options.join(', ')}` : '';
    const ecrire = (valeur: string) => this.affecter(resultat, a.resultat!, valeur) ?? '';

    // « pages gardees sur l'appareil » : la réponse se garde (LecturesGardees.cs) ; dans une page préparée d'avance, elle ne sert qu'à garder.
    if (a.garde === 'preparer') {
      e.ligne(`if (await LecturesGardees.Preparer(${adresse}${fin}) is { } hPrete${n}) ${ecrire(`hPrete${n}`)}`);
      return;
    }
    const lecteur = a.garde ? 'LecturesGardees' : 'Serveur';
    // Au chargement : ce qui est gardé tout de suite, le serveur derrière (`chargementHumalis`, posé par la page).
    const gardeeDAbord = a.garde === 'montrer' || a.garde === 'rejouer' || a.garde === 'peindre';
    const lireGardee = (): void => {
      const g = ++this.numero, dernier = `EstDernier(${cle}, hJeton${g})${a.pose ? ' || EnvoisDesSources.Relecture' : ''}`;
      e.ligne(`var hJeton${g} = Jeton(${cle});`);
      e.ligne(`await chargementHumalis.Lire(${chaineCs(a.garde!)}, ${adresse}, hRecue${g} => { if (${dernier}) ${ecrire(`hRecue${g}`)} }${fin.replaceAll(derniere, () => dernier)}${c.essai ? ', essai: true' : ''});`);
    };

    if (c.essai) {
      if (gardeeDAbord) lireGardee();
      else {
        numeroter();
        e.ligne(`var hValeur${n} = await ${lecteur}.Appel(${adresse}${fin});`);
        e.ligne(`if (hValeur${n} is not null && ${derniere}) ${ecrire(`hValeur${n}`)}`);
      }
      // Dans « essayer », la lecture lève son erreur ; la relecture, elle, se contente de la dire.
      if (a.direct) {
        e.ligne(`EnDirect(${adresse}, async () =>`);
        e.ligne('{');
        e.indenter(() => {
          e.ligne(`var (hOk${n}, hRelue${n}) = await ${lecteur}.Lire(${adresse}${fin});`);
          e.ligne(`if (hOk${n} && hRelue${n} is not null) ${ecrire(`hRelue${n}`)}`);
        });
        e.ligne('});');
      }
      return;
    }
    const lecture = a.mode !== 'envoyer';
    // Une lecture sait se rejouer : « recharger » et la page s'en servent.
    if (lecture && (suivie || a.direct)) {
      e.ligne(`Relances(${cleEtatCs(a.resultat!)})[${cleEtatCs(a.resultat!)}] = async () =>`);
      e.ligne('{');
      e.indenter(() => {
        numeroter();
        e.ligne(`var (hOk${n}, hValeur${n}) = await ${lecteur}.Lire(${adresse}${fin});`);
        if (!a.suite?.length) e.ligne(`if (hOk${n} && hValeur${n} is not null && ${derniere}) ${ecrire(`hValeur${n}`)}`);
        else {
          // « suite » : ce qui suit chaque lecture réussie (un message arrivé, un appel), relectures en direct comprises.
          e.ligne(`if (!hOk${n} || hValeur${n} is null || !${derniere}) return;`);
          e.ligne(ecrire(`hValeur${n}`));
          this.suite(e, a.suite, { ...c, essai: false, ensemble: undefined });
        }
      });
      e.ligne('};');
      if (gardeeDAbord) lireGardee();
      else e.ligne(`await Relances(${cleEtatCs(a.resultat!)})[${cleEtatCs(a.resultat!)}]();`);
      // « en direct » : le serveur annonce un changement, la page relit la route avec ses droits.
      if (a.direct) e.ligne(`EnDirect(${adresse}, Relances(${cleEtatCs(a.resultat!)})[${cleEtatCs(a.resultat!)}]);`);
      return;
    }
    if (gardeeDAbord) return lireGardee();
    // Une réponse arrivée après celle d'une requête plus récente (une recherche tapée vite) ne remplace rien.
    numeroter();
    e.ligne(`var (hOk${n}, hValeur${n}) = await ${lecteur}.Lire(${adresse}${fin});`);
    if (!lecture) e.ligne(`if (!hOk${n}) ${sortie(c)}`);
    e.ligne(`if (hOk${n} && hValeur${n} is not null && ${derniere}) ${ecrire(`hValeur${n}`)}`);
    // La page sait aussi relire cette lecture : « recharger », et le retour d'un paiement (RelireTout).
    if (lecture) {
      e.ligne(`relances.TryAdd(${chaineCs(a.resultat!)}, async () =>`);
      e.ligne('{');
      e.indenter(() => {
        e.ligne(`var hRelance = Jeton(${cle});`);
        e.ligne(`var (hOk, hRelue) = await Serveur.Lire(${adresse}${fin.replace(`hJeton${n})`, 'hRelance)')});`);
        e.ligne(`if (hOk && hRelue is not null && EstDernier(${cle}, hRelance)) ${ecrire('hRelue')}`);
      });
      e.ligne('});');
    }
  }

  private ecriture(e: Ecrivain, a: Extract<Action, { type: 'suppression' | 'modification' }>, c: Cadre): void {
    if (!this.hote.dansUnePage) return this.hote.refuser('un envoi au serveur dans une fonction');
    const source = a.source !== undefined ? `, source: ${sourceCs(a.source)}` : '';
    const id = a.seul ? '' : `, id: Serveur.Identifiant(${this.x.expr(a.objet)})`;
    let appel: string;
    const paires = (a.type === 'suppression' ? a.confirmations ?? [] : a.changements).map((ch) => `(${chaineCs(a.source === undefined ? cleJson(ch.champ) : ch.champ)}, ${this.x.expr(ch.valeur)})`);
    if (a.type === 'suppression') appel = `${this.adresse(a)}, "DELETE"${paires.length ? `, envoi: V.FicheDe(${paires.join(', ')})` : ''}${id}${source}`;
    else {
      appel = `${this.adresse(a)}, ${a.remplacement ? '"PUT"' : '"PATCH"'}, envoi: V.FicheDe(${paires.join(', ')})${id}${source}`;
    }
    if (a.enAttente && a.source !== undefined) return this.plusTard(e, a, a.type === 'suppression' ? 'DELETE' : a.remplacement ? 'PUT' : 'PATCH', this.adresse(a), paires.length || a.type === 'modification' ? `V.FicheDe(${paires.join(', ')})` : 'null', a.seul ? 'null' : `Serveur.Identifiant(${this.x.expr(a.objet)})`, c);
    if (c.essai) e.ligne(`await Serveur.Appel(${appel}, sansReponse: true);`);
    else e.ligne(`if (!await Serveur.Reussi(${appel})) ${sortie(c)}`);
  }

  /** « envoyer fichier photo vers "…" » : le fichier choisi, avec sa progression ; la réponse dans « fichier dans … ». */
  private envoiFichier(e: Ecrivain, a: Extract<Action, { type: 'envoiFichier' }>, c: Cadre): void {
    if (!this.hote.dansUnePage) return this.hote.refuser('un envoi de fichier dans une fonction');
    const fichier = this.lieu(a.variable);
    if (!fichier) return;
    // Sans source : le serveur Humalis lui-même, avec la session (les pièces jointes d'une discussion).
    const options = a.source ? [`source: ${sourceCs(a.source)}`] : [];
    if (a.corpsBrut) options.push('corpsBrut: true');
    if (a.methode) options.push(`methode: ${chaineCs(a.methode)}`);
    if (a.champ !== 'fichier') options.push(`champ: ${chaineCs(a.champ)}`);
    const suivi = a.suivi !== undefined ? this.lieu(a.suivi) : undefined;
    if (suivi?.signal) options.push(`suivi: ${suivi.signal}`);
    const resultat = a.resultat !== undefined ? this.lieu(a.resultat) : undefined;
    const suivie = a.resultat !== undefined && this.hote.etatsRequetes.has(a.resultat);
    if (suivie) options.push(`etat: Etat(${cleEtatCs(a.resultat!)})`);
    if (a.source && resultat) options.push('attendue: true');
    const n = ++this.numero;
    const appel = `await Fichiers.Envoyer(${fichier.lire}, ${this.adresse(a)}${options.length ? ', ' + options.join(', ') : ''})`;
    const ecrire = resultat ? this.affecter(resultat, a.resultat!, `hFichier${n}`) : undefined;
    if (c.essai) {
      e.ligne(`var hFichier${n} = ${appel};`);
      if (ecrire) e.ligne(`if (hFichier${n} is not null) ${ecrire}`);
      return;
    }
    e.ligne('try');
    e.ligne('{');
    e.indenter(() => {
      e.ligne(`var hFichier${n} = ${appel};`);
      if (ecrire) e.ligne(`if (hFichier${n} is not null) ${ecrire}`);
    });
    e.ligne('}');
    e.ligne(suivie ? 'catch (ErreurHumalis)' : `catch (ErreurHumalis hErreur${n})`);
    e.ligne('{');
    e.indenter(() => {
      // L'état « en erreur » de la page montre déjà le message.
      if (!suivie) e.ligne(`Messages.Afficher(hErreur${n}.Message, "erreur");`);
      e.ligne(sortie(c));
    });
    e.ligne('}');
  }

  /** « … de facon optimiste » : la page change tout de suite ; un refus du serveur remet les valeurs d'avant. */
  private optimiste(e: Ecrivain, a: Extract<Action, { type: 'optimiste' }>, c: Cadre): void {
    const avant = this.x.nouveauNom('Avant');
    const lieux = a.variables.map((v) => ({ v, lieu: this.lieu(v) })).filter((l) => l.lieu?.signal);
    e.ligne(`var ${avant} = new object?[] { ${lieux.map((l) => `${l.lieu!.signal}.Valeur`).join(', ')} };`);
    e.ligne('try');
    e.ligne('{');
    this.branche(e, a.corps, { ...c, essai: true });
    e.ligne('}');
    const erreur = this.x.nouveauNom('Erreur');
    e.ligne(`catch (ErreurHumalis ${erreur})`);
    e.ligne('{');
    e.indenter(() => {
      lieux.forEach((l, i) => e.ligne(`${l.lieu!.signal}.Ecrire(${avant}[${i}]);`));
      if (c.essai) e.ligne('throw;');
      else {
        e.ligne(`Messages.Afficher(${erreur}.Message, "erreur");`);
        e.ligne(sortie(c));
      }
    });
    e.ligne('}');
  }
}

/** Le nom d'une action qui n'existe pas encore sur Windows, tel qu'on l'écrit en Humalis. */
const NOMS_ACTIONS: Partial<Record<Action['type'], string>> = {
  telechargementBon: 'telecharger bon de commande',
  fichier: 'lire le fichier » ou « ecrire … dans le fichier (dans un programme seulement)',
  quitter: 'quitter avec le code (dans un programme seulement)',
  connexionGoogle: 'se connecter avec google',
  connexionApple: 'se connecter avec apple',
  invitation: 'inviter',
  changementCompte: 'changer compte',
  activationNotifications: 'activer notifications',
  prisePhoto: 'photo dans',
  localisation: 'position dans',
  scanCode: 'scanner code',
  verificationIdentite: 'verifier identite',
  vibration: 'vibrer',
  changementRole: 'changer role',
  demandeLienMotDePasse: 'demander un lien de mot de passe',
  choixMotDePasse: 'choisir le mot de passe',
};
