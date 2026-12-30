/**
 * Les actions Humalis en Kotlin : le corps d'une fonction `suspend` de la
 * page, qui lit et change ses variables. Une requête attend sa réponse sans
 * bloquer l'écran.
 */
import { litLeStatut, STATUT_DE_L_ERREUR } from '../../analyse/statut-erreur.js';
import { decouperAdresse } from '../commun/adresses.js';
import { ecrireNoyau } from '../commun/gpu.js';
import { lireCible } from '../../analyse/navigation.js';
import type { Action, ArgumentsPage, FormeGardee, MorceauAdresseRI, Valeur } from '../../ri/types.js';
import { formeKotlin } from './envois-sources.js';
import { EcrivainKotlin } from './ecrivain.js';
import { lieuNote } from '../commun/noter.js';
import { chaineKotlin, cleJson, nomKotlin } from './noms.js';
import { nomEtatRequete, relancesDe, type Valeurs } from './valeurs.js';

/** Ce que les actions demandent à la page qui les contient. */
export interface HoteActions {
  valeurs: Valeurs;
  /** Dans une fonction qui rend un nombre entier : « rendre » donne un Long (src/cibles/commun/entiers-natifs.ts). */
  retourEntier?: { ou: string; ouRien: boolean };
  /** La variable de visibilité d'un élément (« montrer », « cacher »). */
  visibilite(id: string): string;
  /** La variable du texte changé d'un élément (« changer texte de »). */
  texteChange(id: string): string;
  /** L'expression Kotlin de la route d'une page, avec ses paramètres ; rien si la page n'existe pas. */
  route(page: string, args?: ArgumentsPage): string | undefined;
  /** Aller à une ancre, sur cette page ou sur une autre ; rien si elle n'existe pas. */
  allerAncre(page: string | undefined, ancre: string, args?: ArgumentsPage): string | undefined;
  /** Les clés JSON des champs envoyés (le libellé du champ). */
  clesChamps: Map<string, string>;
  /** Les variables de la page « avec memorisee » ou suivies : rien de particulier à faire ici. */
  refuser(message: string): void;
  /** Un son d'un jeu, recopié dans assets/ : son nom. */
  ressource?(chemin: string): string;
  /** « copier … » d'un mot de passe tapé ou d'une variable gardée en secret. */
  copieReservee?(valeur: Valeur): boolean;
  /** Dans une page ou un composant : « vieHumalis » y dit si la page est toujours là. */
  page?: true;
}

/** Où s'écrit l'action : un « essayer » laisse passer l'erreur ; une fonction écrite en haut peut « rendre ». */
interface Cadre {
  essai: boolean;
  fonction: boolean;
  /** L'envoi d'un formulaire : après une erreur, ses champs restent remplis. */
  formulaire?: boolean;
  /** Dans une branche de « en meme temps » : la variable où noter qu'un envoi a été refusé, pour arrêter la suite. */
  ensemble?: string;
  /** Dans une fonction anonyme (la suite d'une lecture) : on en sort par son étiquette. */
  etiquette?: string;
  /** Dans un outil d'agent de l'appareil, déplié dans la page : son étiquette ; « rendre » y donne le JSON au modèle. */
  outil?: string;
}

/** Ce qui arrête la suite des actions : une fonction écrite en haut rend « rien ». */
const retour = (c: Cadre): string => (c.etiquette ? `return@${c.etiquette}` : c.outil ? `return@${c.outil} null` : c.fonction ? 'return null' : 'return');

/** Après un envoi refusé, la suite de l'événement ne s'exécute pas. */
const sortie = (c: Cadre): string => (c.ensemble ? `{ ${c.ensemble} = true; ${retour(c)} }` : retour(c));

/** Après « ?: », des accolades seules seraient une fonction : « run » les exécute. */
const sinonSortie = (c: Cadre): string => (c.ensemble ? `run ${sortie(c)}` : sortie(c));

export class EcrivainActions {
  private numero = 0;
  /** La prochaine minuterie est posée par la page : elle attend sa condition au lieu de finir. */
  minuterieDePage = false;
  private jetonsEcrits = 0;
  private readonly v: Valeurs;

  constructor(private readonly hote: HoteActions) {
    this.v = hote.valeurs;
  }

  /** Le corps d'une fonction : les variables locales n'en sortent pas. */
  ecrire(e: EcrivainKotlin, actions: Action[], cadre: Partial<Cadre> = {}): void {
    this.branche(e, actions, { essai: false, fonction: false, ...cadre });
  }

  private branche(e: EcrivainKotlin, actions: Action[], c: Cadre): void {
    const avant = new Map(this.v.portee.variables);
    for (const a of actions) this.action(e, a, c);
    this.v.portee.variables.clear();
    for (const [nom, code] of avant) this.v.portee.variables.set(nom, code);
  }

  private variable(nom: string): string | undefined {
    return this.v.portee.variables.get(nom);
  }

  private action(e: EcrivainKotlin, a: Action, c: Cadre): void {
    // La ligne Humalis de l'action : la table HumalisLignes.kt rend les piles d'erreurs à leurs lignes.
    e.repere(a.ligne);
    switch (a.type) {
      case 'archive':
        return this.hote.refuser('les archives ZIP s’utilisent dans un programme en ligne de commande ou pour une lecture sur le serveur');
      case 'xml':
      case 'persistance':
        e.ligne(this.v.x(a.valeur));
        return;
      // Le multijoueur (Salons.kt) : hors d'un « essayer », un échec se dit en message.
      case 'salon': {
        const nom = chaineKotlin(a.salon ?? '');
        if (a.operation === 'creer') e.ligne(c.essai ? `SalonHumalis.creer(${nom})` : `SalonHumalis.creerOuDire(${nom})`);
        else if (a.operation === 'rejoindre') e.ligne(`SalonHumalis.${c.essai ? 'rejoindre' : 'rejoindreOuDire'}(${nom}${a.code ? `, ${this.v.x(a.code)}` : ''})`);
        else if (a.operation === 'quitter') e.ligne('SalonHumalis.quitter()');
        else {
          const appel = a.operation === 'partager' ? `SalonHumalis.partager(${this.v.x(a.valeur!)})` : `SalonHumalis.envoyer(${chaineKotlin(a.evenement ?? '')}${a.valeur ? `, ${this.v.x(a.valeur)}` : ''})`;
          e.ligne(c.essai ? appel : `try { ${appel} } catch (e: IllegalStateException) { }`);
        }
        return;
      }
      // Parler en direct avec une IA, les sons, les fils (Voix.kt, Sons.kt, fil.ts).
      case 'voix':
        switch (a.operation) {
          case 'parler': {
            const cible = this.variable(a.variable);
            if (!cible) return this.hote.refuser(`« dans ${a.variable} » : cette variable est inconnue ici`);
            const valeurs = a.parametres.map((p) => `${chaineKotlin(p.cle)} to ${p.valeur.type === 'texte' ? this.v.t(p.valeur) : `parametre(${this.v.x(p.valeur)})`}`);
            e.ligne(`ConversationHumalis.parler(Sources.${nomKotlin(a.source)}, ${this.adresse(a)}, ${valeurs.length ? `listOf(${valeurs.join(', ')})` : 'emptyList()'}${a.partout ? ', partout = AppelPartoutHumalis' : ''}) { fiche -> ${cible} = fiche }`);
            return;
          }
          case 'ecrire':
            e.ligne(`ConversationHumalis.ecrire(${this.v.t(a.texte)})`);
            return;
          // « dicter dans champ "Message" » (Dictee.kt) : la suite de l'événement attend la fin de la dictée.
          case 'dicter': {
            const cible = a.champ !== undefined ? this.v.portee.champs.get(a.champ)?.variable : this.variable(a.variable!);
            if (!cible) return this.hote.refuser(`« dicter dans ${a.variable ?? 'champ'} » : cette variable est inconnue ici`);
            const appel = `(${a.suitLaLangue ? 'Configuration.LANGUE_ENVOYEE' : chaineKotlin(a.langue)}${a.enLigne ? ', enLigne = true' : ''}${a.apresConversation ? ', occupe = ConversationHumalis.active' : ''}, lire = { ${a.champ !== undefined ? cible : `texte(${cible})`} }, ecrire = { ${cible} = it })`;
            e.ligne(c.essai ? `DicteeHumalis.dicterOuEchouer${appel}` : `if (!DicteeHumalis.dicter${appel}) ${sortie(c)}`);
            return;
          }
          case 'arreterDictee':
            e.ligne(a.attendre ? 'DicteeHumalis.finir()' : 'DicteeHumalis.arreter()');
            return;
          case 'basDuFil':
            e.ligne(`FilsHumalis.fil(${chaineKotlin(a.fil)}).allerEnBas()`);
            return;
          default:
            e.ligne({ raccrocher: 'ConversationHumalis.raccrocher()', couperMicro: 'ConversationHumalis.couperMicro()', activerMicro: 'ConversationHumalis.activerMicro()', couperParole: 'ConversationHumalis.couperParole()', arreterSons: 'SonsHumalis.arreter()', arreterEnregistrement: 'EnregistrementHumalis.arreter()', annulerEnregistrement: 'EnregistrementHumalis.jeter()', arreterReponse: 'ReponsesOuvertesHumalis.arreterTout()' }[a.operation]);
            return;
        }
      case 'affectation': {
        const cible = this.variable(a.nom);
        if (!cible) return this.hote.refuser(`« changer ${a.nom} » : cette variable est inconnue ici`);
        // « changer element i de l par v » : sur place pour une liste de la fonction, sinon une nouvelle liste.
        // « changer valeur de cle dans d par v » : sur place pour un dictionnaire de la fonction, sinon un nouveau dictionnaire.
        if (a.cle) {
          const surPlace = this.v.portee.enPlace?.has(a.nom);
          if (a.retraitCle) e.ligne(`${cible} = sansCleHumalis(${cible}, ${this.v.x(a.cle)})`);
          else e.ligne(`${cible} = ${surPlace ? 'changerValeurSurPlace' : 'avecValeurHumalis'}(${cible}, ${this.v.x(a.cle)}, ${this.v.x(a.valeur)})`);
          return;
        }
        if (a.position) {
          const surPlace = this.v.portee.enPlace?.has(a.nom);
          e.ligne(`${cible} = ${surPlace ? 'changerElementSurPlace' : 'avecElement'}(${cible}, ${this.v.x(a.position)}, ${this.v.x(a.valeur)})`);
          return;
        }
        if (!a.champs?.length) e.ligne(`${cible} = ${this.v.pourListeEnPlace(a.nom, a.valeur)}`);
        else e.ligne(`${cible} = avecChamp(${cible}, listOf(${a.champs.map((ch) => chaineKotlin(cleJson(ch))).join(', ')}), ${this.v.x(a.valeur)})`);
        return;
      }
      case 'appelDePreparation':
        e.ligne(`${a.nom}()`);
        return;
      case 'locale': {
        const nom = this.nomLocal(a.nom);
        e.ligne(`var ${nom}: Any? = ${this.v.pourListeEnPlace(a.nom, a.valeur)}`);
        this.v.portee.variables.set(a.nom, nom);
        return;
      }
      case 'lectureFichier': {
        const nom = this.nomLocal(a.nom), fichier = this.v.x(a.fichier);
        e.ligne(`val ${nom}: Any? = ${c.essai ? `octetsDuFichierHumalis(${fichier})` : `octetsDuFichierOuDire(${fichier}) ?: ${sinonSortie(c)}`}`);
        this.v.portee.variables.set(a.nom, nom);
        return;
      }
      case 'ajout': {
        const liste = this.variable(a.liste);
        if (!liste) return this.hote.refuser(`« ajouter … a ${a.liste} » : cette liste est inconnue ici`);
        // Une liste de la fonction grandit sur place ; celle d'une page est remplacée, pour qu'elle se redessine.
        if (a.unique) e.ligne(`${liste} = ajouterUniqueHumalis(${liste}, ${this.v.x(a.valeur)})`);
        else if (this.v.portee.enPlace?.has(a.liste)) e.ligne(`${liste} = ajouterSurPlace(${liste}, ${this.v.x(a.valeur)})`);
        else e.ligne(`${liste} = liste(${liste}) + listOf(${this.v.x(a.valeur)})`);
        return;
      }
      case 'retrait': {
        const liste = this.variable(a.liste);
        if (!liste) return this.hote.refuser(`« retirer … de ${a.liste} » : cette liste est inconnue ici`);
        e.ligne(`${liste} = sansPremier(${liste}, ${this.v.x(a.valeur)})`);
        return;
      }
      case 'si':
        e.ligne(`if (${this.v.b(a.test)}) {`);
        e.indenter(() => this.branche(e, a.alors, c));
        if (a.sinon.length) {
          e.ligne('} else {');
          e.indenter(() => this.branche(e, a.sinon, c));
        }
        e.ligne('}');
        return;
      case 'tantQue':
        e.bloc(`while (${this.v.b(a.test)}) {`, () => this.branche(e, a.corps, c));
        return;
      case 'repeter': {
        const n = `fois${++this.numero}`;
        e.bloc(`for (${n} in 0 until ${this.v.n(a.fois)}.toInt()) {`, () => this.branche(e, a.corps, c));
        return;
      }
      case 'repetition': {
        const nom = this.nomLocal(a.variable);
        // « pour chaque v dans m », m étant un canal : chaque valeur attendue, jusqu'à « fermer m ».
        if (a.canal) {
          const lecture = `${nom}Lecture`;
          e.ligne(`val ${lecture} = LectureCanalHumalis(${this.v.x(a.liste)}, ${this.v.tache ?? 'null'})`);
          e.bloc(`while (${lecture}.suivante()) {`, () => {
            e.ligne(`val ${nom}: Any? = ${lecture}.valeur`);
            this.v.portee.variables.set(a.variable, nom);
            this.branche(e, a.corps, c);
          });
          return;
        }
        // « pour chaque n dans pairs(1000000) » : une suite paresseuse (Sequence), jamais matérialisée.
        if (a.suite) {
          e.bloc(`for (${nom} in suite(${this.v.x(a.liste)})) {`, () => {
            this.v.portee.variables.set(a.variable, nom);
            this.branche(e, a.corps, c);
          });
          return;
        }
        // « pour chaque n de 1 a fin » dans une fonction : tous les entiers, sans le plafond de 10 000 des pages.
        const parcours = a.liste.type === 'intervalle' && (c.fonction || a.liste.positions) ? `tousLesEntiers(${this.v.x(a.liste.debut)}, ${this.v.x(a.liste.fin)})` : `liste(${this.v.x(a.liste)})`;
        e.bloc(`for (${nom} in ${parcours}) {`, () => {
          this.v.portee.variables.set(a.variable, nom);
          this.branche(e, a.corps, c);
        });
        return;
      }
      case 'arreter':
        e.ligne('break');
        return;
      case 'passer':
        e.ligne('continue');
        return;
      case 'selon': {
        const valeur = `selon${++this.numero}`;
        e.ligne(`val ${valeur} = ${this.v.x(a.valeur)}`);
        a.cas.forEach((cas, i) => {
          const test = cas.valeurs.map((x) => `egal(${valeur}, ${this.v.x(x)})`).join(' || ');
          e.ligne(`${i === 0 ? 'if' : '} else if'} (${test}) {`);
          e.indenter(() => this.branche(e, cas.corps, c));
        });
        if (a.cas.length === 0) e.ligne('run {');
        else if (a.sinon.length) e.ligne('} else {');
        if (a.cas.length === 0 || a.sinon.length) e.indenter(() => this.branche(e, a.sinon, c));
        e.ligne('}');
        return;
      }
      case 'essayer': {
        const erreur = `erreur${++this.numero}`;
        // Toute erreur, comme sur le web : un refus, une position hors de la liste, une division par zéro… L'arrêt d'une
        // coroutine (la page quittée) n'en est pas une : il continue son chemin.
        const refus = this.v.refus;
        e.bloc('try {', () => this.branche(e, a.corps, a.implicite ? c : { ...c, essai: true }), `} catch (${erreur}: Exception) {`);
        // Tout ce qui se refuse dans ce bloc arrive à son « catch ».
        this.v.refus = refus;
        e.indenter(() => {
          const avant = this.v.portee.variables.get('raison');
          e.ligne(`if (${erreur} is java.util.concurrent.CancellationException) throw ${erreur}`);
          e.ligne(`val raisonErreur${this.numero} = raisonDe(${erreur})`);
          this.v.portee.variables.set('raison', `raisonErreur${this.numero}`);
          // « erreur.statut » : écrit seulement si « si erreur » le lit.
          const statutAvant = this.v.portee.variables.get(STATUT_DE_L_ERREUR);
          if (litLeStatut(a.siErreur)) {
            e.ligne(`val statutErreur${this.numero}: Any? = statutDe(${erreur})`);
            this.v.portee.variables.set(STATUT_DE_L_ERREUR, `statutErreur${this.numero}`);
          }
          // Dans un formulaire, la suite s'exécute, mais les champs restent remplis pour corriger.
          if (c.formulaire) e.ligne('garderLesChamps = true');
          this.branche(e, a.siErreur, c);
          if (a.implicite) e.ligne(sortie(c));
          if (statutAvant !== undefined) this.v.portee.variables.set(STATUT_DE_L_ERREUR, statutAvant);
          else this.v.portee.variables.delete(STATUT_DE_L_ERREUR);
          if (avant !== undefined) this.v.portee.variables.set('raison', avant);
          else this.v.portee.variables.delete('raison');
        });
        e.ligne('}');
        return;
      }
      case 'rendre':
        if (c.outil && !c.etiquette) {
          e.ligne(`return@${c.outil} AgentsAppareil.json(${this.v.lue(a.valeur)})`);
          return;
        }
        if (!c.fonction) return this.hote.refuser('« rendre » hors d\'une fonction');
        const entier = this.hote.retourEntier;
        e.ligne(`return ${entier ? this.v.versEntier(a.valeur, entier.ou, entier.ouRien) : this.v.lue(a.valeur)}`);
        return;
      case 'message':
        return this.message(e, a);
      case 'minuterie': {
        const f = `minuterie${++this.numero}`;
        const dePage = this.minuterieDePage;
        this.minuterieDePage = false;
        const ms = `${this.v.n(a.millisecondes)}.toLong()`;
        e.bloc(`suspend fun ${f}() {`, () => this.branche(e, a.corps, { essai: false, fonction: false }));
        const tantQue = a.tantQue ? this.v.b(a.tantQue) : 'true';
        if (a.mode === 'apres') e.ligne(`vieHumalis.affichage.launch { delay(${ms}); vieHumalis.devant(); if (${tantQue}) ${f}() }`);
        else e.ligne(`vieHumalis.affichage.launch { while (${dePage ? 'true' : tantQue}) { delay(${ms}); vieHumalis.devant(); if (${tantQue}) ${f}() } }`);
        return;
      }
      case 'impression':
        e.ligne('ImpressionHumalis.imprimer()');
        return;
      case 'copie':
        // « texte » : le message dans chaque langue ; ce qui se copie est la valeur.
        e.ligne(`copier(${this.v.t(a.valeur)}, ${a.message === null ? 'null' : a.texte ? this.v.t(a.texte) : chaineKotlin(a.message)}${this.hote.copieReservee?.(a.valeur) ? ', secret = true' : ''})`);
        return;
      case 'partage': {
        const lien = a.lien && 'externe' in a.lien ? ` + "\\n" + ${chaineKotlin(a.lien.externe)}` : '';
        e.ligne(`partager(${this.v.t(a.texte)}${lien}, ${a.titre ? this.v.t(a.titre) : 'null'})`);
        return;
      }
      case 'confirmation':
        e.ligne(`if (confirmer(${this.v.t(a.question)}, ${a.ouiEnLangues ? this.v.t(a.ouiEnLangues) : chaineKotlin(a.oui)}, ${a.nonEnLangues ? this.v.t(a.nonEnLangues) : chaineKotlin(a.non)})) {`);
        e.indenter(() => this.branche(e, a.alors, c));
        if (a.sinon.length) {
          e.ligne('} else {');
          e.indenter(() => this.branche(e, a.sinon, c));
        }
        e.ligne('}');
        return;
      case 'visibilite':
        for (const id of a.ids) e.ligne(`${this.hote.visibilite(id)} = ${a.visible}`);
        return;
      case 'changerTexte':
        for (const id of a.ids) e.ligne(`${this.hote.texteChange(id)} = ${this.v.t(a.texte)}`);
        return;
      case 'viderChamp': {
        const champ = this.v.portee.champs.get(a.id);
        if (champ) e.ligne(`${champ.variable} = ${champ.sorte === 'case' ? 'false' : '""'}`);
        return;
      }
      case 'remplirChamp': {
        // « remplir champ … avec … » : comme une valeur de départ (« avec valeur »).
        const champ = this.v.portee.champs.get(a.id);
        if (champ) e.ligne(`${champ.variable} = ${champ.sorte === 'case' ? `vrai(${this.v.x(a.valeur)})` : this.v.t(a.valeur)}`);
        return;
      }
      case 'navigation':
        return this.navigation(e, a);
      case 'filtre': {
        // « changer categorie par "costumes" » : le filtre de la page change, la page se relit avec lui.
        const filtre = this.variable(a.nom);
        if (!filtre) return this.hote.refuser(`« changer ${a.nom} » : ce filtre est inconnu ici`);
        e.ligne(`${filtre} = ${this.v.x(a.valeur)}`);
        return;
      }
      case 'retour': {
        // La personne a pu quitter la page pendant le geste : elle n'en revient pas une seconde fois.
        const encoreLa = this.hote.page ? '!vieHumalis.quittee && ' : '';
        if (a.vers !== undefined) {
          const route = this.hote.route(a.vers);
          if (!route) return this.hote.refuser(`« revenir vers "${a.vers}" » : cette page n'existe pas`);
          e.ligne(`if (${encoreLa}!revenirHumalis(nav)) allerVers(nav, ${route})`);
        } else e.ligne(encoreLa ? 'if (!vieHumalis.quittee) revenirHumalis(nav)' : 'revenirHumalis(nav)');
        return;
      }
      case 'transcription': {
        const cible = this.variable(a.variable);
        if (!cible) return this.hote.refuser(`« transcrire … dans ${a.variable} » : cette variable est inconnue ici`);
        e.ligne(`transcrireAudio(${this.v.x(a.audio)})?.let { ${cible} = it }`);
        return;
      }
      case 'lectureVoix':
        e.ligne(`lireAVoixHaute(${this.v.t(a.texte)})`);
        return;
      case 'enregistrerAudio':
      case 'enregistrerVideo':
      case 'scannerDocument':
      case 'recadrerPhoto': {
        const cible = this.variable(a.variable);
        const phrase = { enregistrerAudio: `enregistrer audio dans ${a.variable}`, enregistrerVideo: `enregistrer video dans ${a.variable}`, scannerDocument: `scanner document dans ${a.variable}`, recadrerPhoto: `recadrer ${a.variable}` }[a.type];
        if (!cible) return this.hote.refuser(`« ${phrase} » : cette variable est inconnue ici`);
        const appel = { enregistrerAudio: a.type === 'enregistrerAudio' && a.sansFenetre ? 'EnregistrementHumalis.enregistrer()' : 'enregistrerMedia("audio")', enregistrerVideo: 'enregistrerMedia("video")', scannerDocument: 'scannerDocument()', recadrerPhoto: `recadrerPhoto(${cible})` }[a.type];
        e.ligne(`${appel}?.let { ${cible} = it }`);
        return;
      }
      case 'prisePhoto':
      case 'localisation':
      case 'scanCode': {
        const cible = this.variable(a.variable);
        if (!cible) return this.hote.refuser(`« ${a.type === 'prisePhoto' ? 'photo' : a.type === 'scanCode' ? 'scanner code' : 'position'} dans ${a.variable} » : cette variable est inconnue ici`);
        const appel = { prisePhoto: 'prendrePhoto()', localisation: 'lirePosition()', scanCode: 'scannerCode()' }[a.type];
        e.ligne(`${appel}?.let { ${cible} = it }`);
        return;
      }
      case 'verificationIdentite':
        e.ligne('if (verifierIdentite()) {');
        e.indenter(() => this.branche(e, a.alors, c));
        if (a.sinon.length) {
          e.ligne('} else {');
          e.indenter(() => this.branche(e, a.sinon, c));
        }
        e.ligne('}');
        return;
      case 'gesteReunion':
        e.ligne(a.valeur ? `Reunion.rejoindre(${this.v.t(a.valeur)})` : `Reunion.${a.geste}()`);
        return;
      case 'vibration':
        e.ligne('vibrer()');
        return;
      case 'nombreIcone':
        e.ligne(`nombreSurIcone(nombre(${this.v.x(a.valeur)}))`);
        return;
      case 'activationNotifications':
        e.ligne('activerNotifications()');
        return;
      case 'envoiFichier': {
        const fichier = this.variable(a.variable);
        if (!fichier) return this.hote.refuser(`« envoyer fichier ${a.variable} » : cette variable est inconnue ici`);
        const suivi = a.suivi !== undefined ? this.variable(a.suivi) : undefined;
        const resultat = a.resultat !== undefined ? this.variable(a.resultat) : undefined;
        // Sans source : le serveur Humalis lui-même, avec la session (les pièces jointes d'une discussion).
        const options = [...(a.source ? [`source = Sources.${nomKotlin(a.source)}`] : []), a.corpsBrut ? 'corpsBrut = true' : `champ = ${chaineKotlin(a.champ)}`, ...(a.source && resultat ? ['attendue = true'] : []), ...(a.methode ? [`methode = ${chaineKotlin(a.methode)}`] : []), ...(suivi ? [`progression = { ${suivi} = it }`] : [])].join(', ');
        const appel = `Serveur.televerserOuEchouer(${fichier}, ${this.adresse(a)}, ${options})`;
        if (c.essai) e.ligne(resultat ? `${appel}?.let { ${resultat} = it }` : appel);
        else this.envoiSuivi(e, appel, resultat, c);
        return;
      }
      case 'telechargementBon':
        {
          const arguments_ = `(${chaineKotlin(a.adresse)}, identifiant(${this.v.x(a.objet)}))`;
          e.ligne(c.essai ? `Serveur.telechargerBonOuEchouer${arguments_}` : `if (!Serveur.telechargerBon${arguments_}) ${sortie(c)}`);
        }
        return;
      case 'telechargementSource': {
        const args = `(${a.morceaux ? this.adresse(a) : chaineKotlin(a.adresse)}, Sources.${nomKotlin(a.source)}, ${this.v.t(a.fichier)})`;
        e.ligne(c.essai ? `Serveur.telechargerDeLaSourceOuEchouer${args}` : `if (!Serveur.telechargerDeLaSource${args}) ${sortie(c)}`);
        return;
      }
      case 'telechargementCsv':
        e.ligne(`telechargerCsv(${this.v.x(a.liste)}, ${chaineKotlin(a.fichier)})`);
        return;
      case 'langue':
        e.ligne(a.code === 'automatique' ? 'Langues.suivreAppareil()' : `Langues.changer(${chaineKotlin(a.code)})`);
        return;
      case 'theme':
        e.ligne(`Apparence.changer(${chaineKotlin(a.valeur)})`);
        return;
      case 'requete':
        return this.requete(e, a, c);
      case 'relirePage':
        e.ligne('RelectureHumalis.relire()');
        return;
      case 'recharger':
        e.ligne(`${relancesDe(a.variable)}[${chaineKotlin(a.variable)}]?.invoke()`);
        return;
      case 'suppression':
      case 'modification':
        return this.ecriture(e, a, c);
      case 'optimiste': {
        // L'écran change tout de suite ; si le serveur refuse, les variables reprennent leur valeur.
        const gardes = a.variables.flatMap((nom) => {
          const code = this.variable(nom);
          return code ? [{ code, garde: `avant${++this.numero}` }] : [];
        });
        for (const g of gardes) e.ligne(`val ${g.garde} = ${g.code}`);
        e.bloc('try {', () => this.branche(e, a.corps, { ...c, essai: true }), '} catch (erreurOptimiste: ErreurHumalis) {');
        e.indenter(() => {
          for (const g of gardes) e.ligne(`${g.code} = ${g.garde}`);
          e.ligne(c.essai ? 'throw erreurOptimiste' : 'Messages.afficher(erreurOptimiste.raison, "erreur")');
        });
        e.ligne('}');
        return;
      }
      case 'connexion':
        return this.compte(e, c, `seConnecter(${this.v.t(a.email)}, ${this.v.t(a.motDePasse)})`);
      case 'changementMotDePasse':
        return this.compte(e, c, `changerMotDePasse(${this.v.t(a.actuel)}, ${this.v.t(a.nouveau)})`);
      case 'demandeLienMotDePasse':
        return this.compte(e, c, `demanderLienMotDePasse(${this.v.t(a.email)})`);
      case 'deconnexion':
        e.ligne('Session.seDeconnecter()');
        return;
      case 'suppressionCompte':
        // Réussie, la session se ferme comme avec « se deconnecter » ; refusée, le message du serveur.
        return this.compte(e, c, `supprimerMonCompte(${a.motDePasse ? this.v.t(a.motDePasse) : 'null'})`);
      case 'retraitJetons': {
        const lue = this.v.portee.variables.get(a.nom);
        if (lue) e.ligne(`${lue} = Session.sansJetons(${lue})`);
        return;
      }
      case 'ouvertureSession':
        return this.compte(e, c, `ouvrirAvecReponse(${this.v.x(a.reponse)})`);
      case 'connexionGoogle':
      case 'connexionApple': {
        // « par "auth/externe" de la source "…" » : les routes d'une API existante, et le code d'une invitation.
        if (a.externe) return this.compte(e, c, `seConnecterParAPI(${chaineKotlin(a.type === 'connexionGoogle' ? 'google' : 'apple')}, ${chaineKotlin(a.externe.prefixe)}, ${a.externe.code ? this.v.t(a.externe.code) : 'null'})`, '');
        return this.compte(e, c, a.type === 'connexionGoogle' ? 'seConnecterAvecGoogle()' : 'seConnecterAvecApple()', '');
      }
      case 'choixMotDePasse':
        return this.compte(e, c, `choisirMotDePasse(${this.v.t(a.nouveau)})`);
      case 'creationCompte': {
        const champs = a.champs?.length ? `, champs = fiche(${a.champs.map((ch) => `${chaineKotlin(cleJson(ch.champ))} to ${this.v.x(ch.valeur)}`).join(', ')})` : '';
        return this.compte(e, c, `creerMonCompte(${this.v.t(a.email)}, ${this.v.t(a.motDePasse)}${champs})`);
      }
      case 'confirmationAdresse':
        return this.compte(e, c, 'confirmerMonAdresse()');
      case 'reussiteExperience':
        e.ligne(`ExperiencesHumalis.reussite(${chaineKotlin(a.nom)})`);
        return;
      case 'invitation': {
        const groupes = a.groupe ? `, groupes = fiche(${chaineKotlin(cleJson(a.groupe.champ))} to ${this.v.t(a.groupe.valeur)})` : '';
        const champs = a.champs?.length ? `, champs = fiche(${a.champs.map((ch) => `${chaineKotlin(cleJson(ch.champ))} to ${this.v.x(ch.valeur)}`).join(', ')})` : '';
        return this.compte(e, c, `inviter(${this.v.t(a.email)}, ${chaineKotlin(a.role)}${groupes}${champs})`);
      }
      case 'changementRole': {
        const appel = `"/auth/comptes/:id/role", "POST", fiche("role" to ${this.v.t(a.role)}), identifiant(${this.v.x(a.cible)})`;
        e.ligne(c.essai ? `Serveur.appel(${appel})` : `if (!Serveur.appelReussi(${appel})) ${sortie(c)}`);
        return;
      }
      case 'changementCompte': {
        const appel = `"/auth/comptes/:id/champs", "POST", fiche(${a.champs.map((ch) => `${chaineKotlin(cleJson(ch.champ))} to ${this.v.x(ch.valeur)}`).join(', ')}), identifiant(${this.v.x(a.cible)})`;
        e.ligne(c.essai ? `Serveur.appel(${appel})` : `if (!Serveur.appelReussi(${appel})) ${sortie(c)}`);
        return;
      }
      case 'paiement':
        {
          const arguments_ = `(${chaineKotlin(a.adresse)}, identifiant(${this.v.x(a.objet)}))`;
          e.ligne(c.essai ? `Serveur.payerOuEchouer${arguments_}` : `if (!Serveur.payer${arguments_}) ${sortie(c)}`);
        }
        return;
      case 'demandeIa': {
        const reponse = this.variable(a.variable);
        if (!reponse) return this.hote.refuser(`« dans ${a.variable} » : cette variable est inconnue ici`);
        // Les outils IA : la forme d'une fiche, une image ; les valeurs insérées partent à part ({ d }).
        // Une question avec une valeur insérée part aussi en morceaux : la valeur est lue comme une donnée (encadrer partout).
        const avecValeurs = a.question.type === 'texte' && !a.question.versions && a.question.parties.some((p) => 'variable' in p);
        if (a.appareil) {
          const q = a.question;
          const question = avecValeurs && q.type === 'texte'
            ? `listOf(${q.parties.map((p) => ('variable' in p ? `fiche("d" to ${this.v.t({ type: 'texte', parties: [p] })})` : `fiche("t" to ${chaineKotlin(p.texte)})`)).join(', ')})`
            : this.v.t(q);
          const commeArg = a.comme !== undefined ? `, ${chaineKotlin(a.comme)}` : '';
          e.ligne(`IaAppareil.${c.essai ? 'demanderOuEchouer' : 'demander'}(${chaineKotlin(a.ia ?? '')}, ${question}${commeArg}) { ${reponse} = ${a.comme !== undefined ? 'it' : 'texte(it)'} }`);
          return;
        }
        if (a.comme !== undefined || a.image || avecValeurs) {
          const q = a.question;
          const question = q.type === 'texte' && !q.versions && q.parties.some((p) => 'variable' in p)
            ? `listOf(${q.parties.map((p) => ('variable' in p ? `fiche("d" to ${this.v.t({ type: 'texte', parties: [p] })})` : `fiche("t" to ${chaineKotlin(p.texte)})`)).join(', ')})`
            : this.v.t(q);
          const champs = [`"question" to ${question}`, ...(a.ia !== undefined ? [`"ia" to ${chaineKotlin(a.ia)}`] : []), ...(a.comme !== undefined ? [`"comme" to ${chaineKotlin(a.comme)}`] : []), ...(a.image ? ['"image" to imageIa'] : [])];
          if (a.image) {
            if (c.essai) e.ligne(`val imageIa = Serveur.imageIa(${this.v.x(a.image)})`);
            else e.ligne(`val imageIa = try { Serveur.imageIa(${this.v.x(a.image)}) } catch (erreur: ErreurHumalis) { Messages.afficher(erreur.raison, "erreur"); return }`);
          }
          e.ligne(`Serveur.${c.essai ? 'demanderIaAvecOuEchouer' : 'demanderIaAvec'}(fiche(${champs.join(', ')})) { ${reponse} = it }`);
          return;
        }
        e.ligne(`${reponse} = ""`);
        e.ligne(`Serveur.${c.essai ? 'demanderIaOuEchouer' : 'demanderIa'}(${this.v.t(a.question)}${a.ia !== undefined ? `, ${chaineKotlin(a.ia)}` : ''}) { ${reponse} = texte(${reponse}) + it }`);
        return;
      }
      case 'classerIa': {
        const humeur = this.variable(a.variable);
        if (!humeur) return this.hote.refuser(`« dans ${a.variable} » : cette variable est inconnue ici`);
        e.ligne(`Serveur.${c.essai ? 'classerIaOuEchouer' : 'classerIa'}(${this.v.t(a.valeur)}, ${a.parmi}) { ${humeur} = it }`);
        return;
      }
      case 'parlerAgent': {
        const reponse = this.variable(a.variable);
        if (!reponse) return this.hote.refuser(`« dans ${a.variable} » : cette variable est inconnue ici`);
        if (a.appareil) return this.parlerAgentAppareil(e, a, c, reponse);
        e.ligne(`${reponse} = ""`);
        e.ligne(`Serveur.${c.essai ? 'parlerAgentOuEchouer' : 'parlerAgent'}(${chaineKotlin(a.route)}, ${chaineKotlin(a.agent)}, ${this.v.t(a.message)}) { ${reponse} = it }`);
        return;
      }
      // « commencer activite "livraison" » : une notification « en cours » qui se met à jour (Activites.kt).
      case 'activite':
        e.ligne(a.mode === 'commencer' ? `Activites.commencer(${chaineKotlin(a.nom)})` : `Activites.terminer(${chaineKotlin(a.nom)})`);
        return;
      // « dire "…" » : la phrase est lue à voix haute par le téléphone, et affichée (Voix.kt).
      case 'dire':
        e.ligne(`Voix.dire(${this.v.t(a.texte)})`);
        return;
      // Les clés d'accès et la double authentification (ClesAcces.kt, DoubleAuthentification.kt) : annulées ou refusées, la suite s'arrête.
      case 'signatureDefi': {
        const cible = this.variable(a.resultat);
        if (!cible) return this.hote.refuser(`« signer … dans ${a.resultat} » : cette variable est inconnue ici`);
        if (c.essai) e.ligne(`${cible} = signerDefi(${this.v.x(a.options)})`);
        else {
          const n = `signee${++this.numero}`;
          e.ligne(`val ${n} = signerDefiOuDire(${this.v.x(a.options)}) ?: ${sinonSortie(c)}`);
          e.ligne(`${cible} = ${n}`);
        }
        return;
      }
      case 'compteSecurise': {
        const appel = { connexionCle: 'seConnecterParCle()', ajoutCle: 'ajouterCleAcces()', doubleAuthentification: 'activerDoubleAuthentification()' }[a.quoi];
        e.ligne(c.essai ? `if (!${appel}) ${sortie(c)}` : `if (!Session.gere { ${appel} }) ${sortie(c)}`);
        return;
      }
      // « noter … » : Logcat, seulement si l'application est débogable ; sinon les valeurs ne sont même pas calculées.
      // « journal a partir de … » : le bloc programme seulement (refusé ailleurs par l'analyse).
      case 'reglageJournal':
        return;
      case 'note':
        // « journal … » : Logcat, aussi dans une application publiée.
        if (a.niveau) {
          e.ligne(`HumalisJournal.ecrire(${chaineKotlin(a.niveau)}, ${chaineKotlin(lieuNote(a.ligne))}, listOf(${a.valeurs.map((v) => `Triple(${chaineKotlin(v.libelle)}, ${this.v.x(v.valeur)}, ${v.titre ? 'true' : 'false'})`).join(', ')}))`);
          return;
        }
        e.ligne(`HumalisNotes.noter(${chaineKotlin(lieuNote(a.ligne))}) { listOf(${a.valeurs.map((v) => `Triple(${chaineKotlin(v.libelle)}, ${this.v.x(v.valeur)}, ${v.titre ? 'true' : 'false'})`).join(', ')}) }`);
        return;
      case 'attente':
        e.ligne(`delay((Math.max(0.0, ${this.v.n(a.duree)}) * ${a.millisecondes}).toLong())`);
        // Dans une tâche : « arreter t » l'arrête à la fin de son attente.
        if (this.v.tache) e.ligne(`verifierArretHumalis(${this.v.tache})`);
        return;
      // Les tâches et les canaux (Taches.kt).
      case 'lancementTache':
        e.ligne(this.v.tacheLancee(a));
        return;
      case 'finDeTache':
        e.ligne(a.operation === 'attendre' ? `attendreTacheHumalis(${this.v.x(a.tache)}, ${this.v.tache ?? 'null'})` : `arreterTacheHumalis(${this.v.x(a.tache)})`);
        return;
      case 'canal':
        e.ligne(a.operation === 'envoyer' ? `envoyerCanalHumalis(${this.v.x(a.canal)}, ${this.v.x(a.valeur!)}, ${this.v.tache ?? 'null'})` : `fermerCanalHumalis(${this.v.x(a.canal)})`);
        return;
      // « en meme temps : » : une coroutine par action ; « coroutineScope » attend la dernière (et transmet une erreur).
      case 'enMemeTemps':
        {
          const refuse = `refuse${++this.numero}`;
          const branches = new EcrivainKotlin();
          for (const sous of a.corps) {
            const etiquette = `ensemble${++this.numero}`;
            branches.bloc(`launch ${etiquette}@{`, () => this.branche(branches, [sous], { ...c, etiquette, ensemble: refuse }));
          }
          const texte = branches.texte().trimEnd();
          // Un envoi refusé dans une branche : les autres finissent, puis la suite de l'événement s'arrête.
          const arrete = texte.includes(`${refuse} = true`);
          if (arrete) e.ligne(`var ${refuse} = false`);
          e.bloc('kotlinx.coroutines.coroutineScope {', () => texte.split('\n').forEach((l) => e.ligne(l)));
          if (arrete) e.ligne(`if (${refuse}) ${sortie(c)}`);
        }
        return;
      case 'broche':
      case 'bus':
      case 'carte':
      case 'ros':
      case 'appelPilote':
        return this.hote.refuser('les broches (allumer, regler…) s\'écrivent dans un micrologiciel (--cible carte)');
      case 'reseau':
        return this.hote.refuser('« ecouter », « se connecter en tcp », « envoyer … a connexion » et les autres phrases du réseau s\'écrivent dans un programme (--cible programme)');
      case 'systeme':
        return this.hote.refuser('« creer le dossier », « supprimer le fichier » et « lancer la commande » s\'écrivent dans un programme (--cible programme)');
      // « refuser "…" » : une erreur, que « essayer … si erreur » rattrape (« raison »).
      case 'refus':
        this.v.refus++;
        e.ligne(`throw ErreurHumalis(texte(${this.v.x(a.message)}))`);
        return;
      // L'analyse les refuse hors du bloc « programme : », qui n'a pas d'application.
      case 'fichier':
      case 'quitter':
        return this.hote.refuser('« lire le fichier », « ecrire … dans le fichier » et « quitter » s\'écrivent dans un programme (--cible programme)');
      case 'produire':
        e.ligne(`yield(${this.v.x(a.valeur)})`);
        return;
      case 'parallele': {
        // « pour chaque i … sur la carte graphique » : OpenGL ES 3.1, sinon le processeur (CarteGraphique.kt).
        const n = ++this.numero;
        const glsl = ecrireNoyau('glsl', a.noyau, a.corps, a.variable, a.noyau.definitions ?? []).code;
        const cpu = ecrireNoyau('kotlin', a.noyau, a.corps, a.variable, a.noyau.definitions ?? [], `noyau${n}`).code;
        e.ligne('run {');
        e.indenter(() => {
          for (const l of cpu.split('\n')) e.ligne(l);
          a.noyau.listes.forEach((l, k) => e.ligne(`val l${n}_${k} = CarteGraphiqueHumalis.simple(${this.v.x({ type: 'variable', nom: l.nom })})`));
          e.ligne(`val debut${n} = kotlin.math.truncate(nombre(${this.v.x(a.debut)}))`);
          e.ligne(`val tours${n} = maxOf(0, (kotlin.math.truncate(nombre(${this.v.x(a.fin)})) - debut${n}).toInt() + 1)`);
          const scalaires = a.noyau.scalaires.map((s) => (s.genre === 'booleen' ? `if (vrai(${this.v.x({ type: 'variable', nom: s.nom })})) 1f else 0f` : `nombre(${this.v.x({ type: 'variable', nom: s.nom })}).toFloat()`));
          const p = [`debut${n}.toFloat()`, `tours${n}.toFloat()`, ...a.noyau.listes.map((_, k) => `l${n}_${k}.size.toFloat()`), ...scalaires];
          e.ligne(`val b${n} = arrayOf(${a.noyau.listes.map((_, k) => `l${n}_${k}`).join(', ')})`);
          e.ligne(`CarteGraphiqueHumalis.noyau(${chaineKotlin(glsl)}, ::noyau${n}, floatArrayOf(${p.join(', ')}), b${n}, tours${n})`);
          a.noyau.listes.forEach((l, k) => {
            if (l.ecrite) e.ligne(`${this.variable(l.nom)} = CarteGraphiqueHumalis.doubles(b${n}[${k}])`);
          });
        });
        e.ligne('}');
        return;
      }
      case 'physique': {
        // La physique (Physique.kt) : le pas, pousser, une force, conduire, deplacer un personnage.
        if (a.operation === 'avancer') {
          e.ligne('PhysiqueHumalis.avancer()');
          return;
        }
        const n = (v: Valeur | undefined) => (v ? `nombre(${this.hote.valeurs.x(v)})` : '0.0');
        const objet = this.hote.valeurs.x(a.objet!);
        if (a.operation === 'conduire') e.ligne(`PhysiqueHumalis.conduire(${objet}, ${n(a.acceleration)}, ${n(a.direction)}, ${n(a.frein)})`);
        else e.ligne(`PhysiqueHumalis.${a.operation === 'pousser' ? 'pousser' : a.operation === 'force' ? 'force' : 'deplacer'}(${objet}, ${(a.vecteur ?? []).map((v) => n(v)).join(', ')})`);
        return;
      }
      case 'son': {
        // Les sons d'un jeu (Jeux.kt) : un fichier recopié dans assets/, ou une adresse.
        if (a.operation === 'arreterMusique') {
          e.ligne('JeuHumalis.arreterMusique()');
          return;
        }
        if (a.operation === 'tourner') {
          e.ligne(`Camera3dHumalis.tourner(${a.angle ? `nombre(${this.hote.valeurs.x(a.angle)})` : '0.0'})`);
          return;
        }
        if (a.operation === 'vibrer') {
          e.ligne(`JeuHumalis.vibrer(${a.duree ? `nombre(${this.hote.valeurs.x(a.duree)})` : '0.2'}, ${a.manette ?? 1})`);
          return;
        }
        if (a.valeur) {
          e.ligne(`MediasSources.jouer(${this.v.t(a.valeur)}${a.volume ? `, ${this.v.x(a.volume)}` : ''})`);
          return;
        }
        const fichier = a.fichier ?? '';
        const local = !/^([a-z][a-z0-9+.-]*:|\/)/i.test(fichier.trim());
        const source = chaineKotlin(local && this.hote.ressource ? this.hote.ressource(fichier) : fichier);
        const volume = a.volume ? `, nombre(${this.hote.valeurs.x(a.volume)})` : '';
        const depuis = a.depuis ? `, depuis = ${this.hote.valeurs.x(a.depuis)}` : '';
        e.ligne(a.operation === 'son' ? `JeuHumalis.jouerSon(${source}${volume}${depuis})` : `JeuHumalis.jouerMusique(${source}, ${a.boucle ? 'true' : 'false'}${volume})`);
        return;
      }
      case 'enregistrerImage': {
        e.ligne(`VisionHumalis.enregistrer(${this.hote.valeurs.x(a.image)}, texte(${this.hote.valeurs.x(a.chemin)}))`);
        return;
      }
      case 'etalonnerCamera': {
        const appel = `VisionHumalis.etalonner(${this.hote.valeurs.x(a.images)}, nombre(${this.hote.valeurs.x(a.colonnes)}).toInt(), nombre(${this.hote.valeurs.x(a.lignes)}).toInt(), nombre(${this.hote.valeurs.x(a.tailleCase)}))`;
        const cible = this.variable(a.variable);
        if (cible) {
          e.ligne(`${cible} = ${appel}`);
        } else {
          const nom = this.nomLocal(a.variable);
          e.ligne(`var ${nom}: Any? = ${appel}`);
          this.v.portee.variables.set(a.variable, nom);
        }
        return;
      }
      case 'recommencerSimulation':
        // La simulation tourne seulement dans une page web : la commande la refuse avant (simulation-page.ts).
        return;
      case 'jouerSequence':
        e.ligne(`Sequence3dHumalis.jouer(${chaineKotlin(a.nom)})`);
        return;
      case 'accordGoogle':
        // Un ordinateur seulement : la commande le refuse avant (appareil.ts).
        return;
      case 'fichierColle': {
        const cible = this.variable(a.variable);
        if (!cible) return this.hote.refuser(`« colle un fichier dans … dans ${a.variable} » : cette variable est inconnue ici`);
        e.ligne(`CollageHumalis.fichier?.let { ${cible} = it }`);
        return;
      }
      case 'photoEcran': {
        // « hors ligne » vers une source : l'écran d'avant, pour garder ce que l'événement change (EnvoisSources.kt).
        const photo = `ecran${a.numero}`;
        if (!a.encore) e.ligne(`val ${photo} = HashMap<String, Any?>()`);
        this.photos.set(a.numero, [...new Map([...(this.photos.get(a.numero) ?? []), ...a.variables].map((v) => [v.repere, v])).values()]);
        for (const v of a.variables) {
          const lue = this.variable(v.nom);
          if (lue) e.ligne(`${photo}[${chaineKotlin(v.repere)}] = ${lue}`);
        }
        return;
      }
      default: {
        // Une action ajoutée au langage doit être traitée ici : sinon le compilateur TypeScript s'arrête.
        const oubliee: never = a;
        void oubliee;
      }
    }
  }

  /**
   * « parler a agent "coach" … » vers un agent de l'appareil : chaque outil, déplié dans la page, devient une
   * fonction que la boucle appelle avec des arguments déjà vérifiés ; ses paramètres sont ses premières variables.
   */
  private parlerAgentAppareil(e: EcrivainKotlin, a: Extract<Action, { type: 'parlerAgent' }>, c: Cadre, reponse: string): void {
    e.ligne(`${reponse} = ""`);
    e.bloc('run {', () => {
      e.ligne('val outilsAgent = HashMap<String, OutilAgentHumalis>()');
      for (const outil of a.outils ?? []) {
        const etiquette = `outil${++this.numero}`;
        e.bloc(`outilsAgent[${chaineKotlin(outil.nom)}] = ${etiquette}@{ argumentsOutil ->`, () => {
          const avant = new Map(this.v.portee.variables);
          for (const p of outil.parametres) {
            const lu = `argumentsOutil[${chaineKotlin(p.cle)}]`;
            const valeur = p.typeValeur.genre === 'nombre' ? `AgentsAppareil.nombre(${lu})` : p.typeValeur.genre === 'booleen' ? `AgentsAppareil.booleen(${lu})` : `AgentsAppareil.texte(${lu})`;
            const nom = this.nomLocal(p.nom);
            e.ligne(`var ${nom}: Any? = ${valeur}`);
            this.v.portee.variables.set(p.nom, nom);
          }
          for (const x of outil.corps) this.action(e, x, { ...c, essai: true, formulaire: false, etiquette: undefined, outil: etiquette });
          e.ligne(outil.rend ? '"null"' : 'null');
          this.v.portee.variables.clear();
          for (const [n, code] of avant) this.v.portee.variables.set(n, code);
        });
      }
      e.ligne(`AgentsAppareil.${c.essai ? 'parlerOuEchouer' : 'parler'}(${chaineKotlin(a.agent)}, ${this.v.t(a.message)}, outilsAgent) { ${reponse} = it }`);
    });
  }

  /** Un nom de variable locale qui ne cache rien de la page. */
  private nomLocal(nom: string): string {
    const base = nomKotlin(nom);
    return [...this.v.portee.variables.values()].includes(base) ? `${base}${++this.numero}` : base;
  }

  /** Une action sur le compte : dans « essayer », l'erreur passe ; sinon elle s'affiche et la suite s'arrête. */
  private compte(e: EcrivainKotlin, c: Cadre, appel: string, objet = 'Session.'): void {
    if (c.essai) e.ligne(`${objet}${appel}`);
    else e.ligne(`if (!Session.afficherSiRefus { ${objet}${appel} }) ${sortie(c)}`);
  }

  private message(e: EcrivainKotlin, a: Extract<Action, { type: 'message' }>): void {
    const reglages = [
      ...(a.duree ? [`duree = ${this.v.n(a.duree)}.toLong()`] : []),
      ...(a.persistant ? ['persistant = true'] : []),
    ];
    if (a.action) {
      const f = `actionMessage${++this.numero}`;
      e.bloc(`suspend fun ${f}() {`, () => this.branche(e, a.action!.actions, { essai: false, fonction: false }));
      reglages.push(`action = ${chaineKotlin(a.action.libelle)} to suspend { ${f}() }`);
    }
    e.ligne(`Messages.afficher(${this.v.t(a.texte)}, ${chaineKotlin(a.genre)}${reglages.length ? `, ${reglages.join(', ')}` : ''})`);
  }

  private navigation(e: EcrivainKotlin, a: Extract<Action, { type: 'navigation' }>): void {
    const ecrite = a.ecran.type === 'texte' && !a.ecran.versions && a.ecran.parties.every((p) => 'texte' in p) ? a.ecran.parties.map((p) => ('texte' in p ? p.texte : '')).join('') : undefined;
    if (ecrite === undefined) {
      // « rediriger vers adresse » : une adresse sûre (https, http, mailto, tel) s'ouvre dehors ; sinon une page de
      // l'application, par son adresse ou son nom, comme sur le web.
      e.ligne(a.continuer ? `continuerVers(nav, depuisChemin(${this.v.t(a.ecran)}) ?: PAGES_PAR_NOM[${this.v.t(a.ecran)}.trim('/')] ?: ${this.v.t(a.ecran)})` : `ouvrirLien(nav, ${this.v.t(a.ecran)})`);
      return;
    }
    const lue = lireCible(ecrite);
    if (lue.externe) {
      e.ligne(`ouvrirExterne(${chaineKotlin(ecrite)})`);
      return;
    }
    if (lue.ancre !== undefined) {
      const aller = this.hote.allerAncre(lue.page, lue.ancre, a.arguments);
      if (aller) e.ligne(aller);
      return;
    }
    if (!lue.page) return;
    const route = this.hote.route(lue.page, a.arguments);
    if (!route) return this.hote.refuser(`« aller a "${lue.page}" » : cette page n'existe pas`);
    e.ligne(a.continuer ? `continuerVers(nav, ${route})` : `allerVers(nav, ${route})`);
  }

  // ─── Le serveur ──────────────────────────────────────────────────────────

  /** `fiche("email" to champEmail)` : les données envoyées. */
  private donnees(valeurs: Valeur[], cles: (string | undefined)[] | undefined, versLeServeur: boolean): string {
    const paires = valeurs.map((v, i) => {
      const ecrite = cles?.[i];
      const cle =
        ecrite !== undefined
          ? versLeServeur && /^[A-Za-z_]\w*$/.test(ecrite)
            ? cleJson(ecrite)
            : ecrite
          : v.type === 'champ'
            ? (this.hote.clesChamps.get(v.id) ?? v.id)
            : v.type === 'variable'
              ? cleJson(v.nom)
              : v.type === 'champDonnee'
                ? cleJson(v.champ)
                : 'valeur';
      return `${chaineKotlin(cle)} to ${this.v.x(v)}`;
    });
    return `fiche(${paires.join(', ')})`;
  }

  /** L'adresse d'un appel : un texte, ou ses morceaux et ses valeurs (« organisations/{organisation}/problemes »). */
  private adresse(a: { adresse: string; morceaux?: MorceauAdresseRI[] }): string {
    if (!a.morceaux) return chaineKotlin(a.adresse);
    const { textes, valeurs } = decouperAdresse(a.morceaux);
    return `adresseAvec(listOf(${textes.map(chaineKotlin).join(', ')}), ${valeurs.map((v) => this.v.x(v)).join(', ')})`;
  }

  /** « … et recevoir chaque evenement : » : le bloc se joue à chaque fiche ; la page ferme la réponse en partant. */
  private recevoirChaque(e: EcrivainKotlin, a: Extract<Action, { type: 'requete' }>, c: Cadre): void {
    const nom = this.nomLocal(a.recu!.nom), n = ++this.numero, corps = a.corps!;
    const filtres = (a.filtrant ?? []).map((f) => `${chaineKotlin(f.cle)} to ${f.valeur.type === 'texte' ? this.v.t(f.valeur) : `parametre(${this.v.x(f.valeur)})`}`);
    const reglages = `${this.adresse(a)}, ${this.donnees(a.donnees, a.cles, false)}, Sources.${nomKotlin(a.source!)}${filtres.length ? `, filtres = listOf(${filtres.join(', ')})` : ''}, page = suites`;
    // Hors de « essayer », un envoi refusé dans le bloc arrête l'événement : la réponse se ferme, la suite n'est pas jouée.
    const refus = `refus${n}`, bloc = new EcrivainKotlin();
    const avant = this.v.portee.variables.get(a.recu!.nom);
    this.v.portee.variables.set(a.recu!.nom, nom);
    this.branche(bloc, corps, { ...c, formulaire: false, ensemble: c.essai ? undefined : refus, etiquette: `suite${n}` });
    if (avant !== undefined) this.v.portee.variables.set(a.recu!.nom, avant);
    else this.v.portee.variables.delete(a.recu!.nom);
    const texte = bloc.texte().trimEnd(), arrete = texte.includes(`${refus} = true`);
    if (arrete) e.ligne(`var ${refus} = false`);
    e.ligne(`${c.essai ? 'Serveur.recevoirOuEchouer' : `val recu${n} = Serveur.recevoir`}(${reglages}${arrete ? `, tantQue = { !${refus} }` : ''}) suite${n}@{ ${nom} ->`);
    if (texte) e.indenter(() => texte.split('\n').forEach((l) => e.ligne(l)));
    e.ligne('}');
    if (!c.essai) e.ligne(`if (!recu${n}${arrete ? ` || ${refus}` : ''}) ${sortie(c)}`);
  }

  private readonly photos = new Map<number, { nom: string; repere: string; forme: FormeGardee }[]>();

  /** « … hors ligne » vers une source : gardé avec ce qu'il a changé à l'écran, puis envoyé. */
  private plusTard(e: EcrivainKotlin, a: { source?: string; photo?: number }, methode: string, adresse: string, reste: string[], c: Cadre): void {
    const photo = a.photo === undefined ? [] : this.photos.get(a.photo) ?? [];
    const ecran = photo.flatMap((v) => { const lue = this.variable(v.nom); return lue ? [`ChangementHumalis(${formeKotlin(v.forme)}, ${chaineKotlin(v.repere)}, ecran${a.photo}[${chaineKotlin(v.repere)}], ${lue})`] : []; });
    const appel = `(Sources.${nomKotlin(a.source!)}, ${[chaineKotlin(methode), adresse, ...reste, ...(ecran.length ? [`ecran = listOf(${ecran.join(', ')})`] : [])].join(', ')})`;
    e.ligne(c.essai ? `EnvoisDesSources.envoyer${appel}` : `if (!EnvoisDesSources.envoyerReussi${appel}) ${sortie(c)}`);
  }

  private requete(e: EcrivainKotlin, a: Extract<Action, { type: 'requete' }>, c: Cadre): void {
    if (a.corps) return this.recevoirChaque(e, a, c);
    const resultat = a.resultat !== undefined ? this.variable(a.resultat) : undefined;
    if (a.resultat !== undefined && !resultat) return this.hote.refuser(`« dans ${a.resultat} » : cette variable est inconnue ici`);
    const suivie = a.resultat !== undefined && this.v.portee.etatsRequetes.has(a.resultat);
    const options: string[] = [];
    if (a.mode === 'envoyer') options.push(`envoi = ${this.donnees(a.donnees, a.cles, a.source === undefined)}`);
    if (a.mode === 'lireUn') options.push(`id = identifiant(${this.v.x(a.donnees[0])})`);
    if (a.source !== undefined) options.push(`source = Sources.${nomKotlin(a.source)}`);
    if (a.resultat !== undefined && this.v.portee.horsLigne?.has(a.resultat)) options.push('horsLigne = true');
    // Un nombre part écrit pour une machine (« 1000 », pas « 1 000 ») : parametre.
    if (a.filtrant?.length) options.push(`filtres = listOf(${a.filtrant.map((f) => `${chaineKotlin(f.cle)} to ${f.valeur.type === 'texte' ? this.v.t(f.valeur) : `parametre(${this.v.x(f.valeur)})`}`).join(', ')})`);
    if (a.dans !== undefined) options.push(`dans = ${chaineKotlin(a.dans)}`);
    if (a.rend !== undefined) options.push(`rend = ${chaineKotlin(a.rend)}`);
    // « La dernière requête gagne » : pour une même variable, seule la dernière demande partie écrit la valeur et son état. Une
    // variable partagée a un seul registre pour toute l'application : la demande d'un autre composant compte aussi.
    const registre = resultat?.startsWith('Partage.') ? 'JetonsRequetes.partages' : 'jetons';
    const jeton = `jeton${++this.jetonsEcrits}`;
    const derniere = `${registre}.estDernier(${chaineKotlin(a.resultat ?? '')}, ${jeton})`;
    // La réponse s'écrit par « prendre » ; ce qu'elle demande : une autre demande qui pose la même question répond aussi bien (JetonsRequetes).
    const prise = derniere.replace('.estDernier(', '.prendre(');
    const question = a.mode === 'envoyer' || !resultat ? '' : [a.source !== undefined ? chaineKotlin(a.source) : undefined, this.adresse(a), a.mode === 'lireUn' ? this.v.x(a.donnees[0]) : undefined, ...(a.filtrant ?? []).flatMap((f) => [chaineKotlin(f.cle), this.v.x(f.valeur)])]
      .flatMap((q) => (q === undefined ? [] : [`, ${q}`])).join('');
    const numeroter = () => e.ligne(`val ${jeton} = ${registre}.nouveau(${chaineKotlin(a.resultat ?? '')}${question})`);
    if (suivie) options.push(`suivi = { if (${derniere}) ${nomEtatRequete(a.resultat!)} = it }`);
    // La forme de la réponse, pour y poser ce qu'un envoi « hors ligne » a changé à l'écran.
    if (a.pose && a.garde !== 'preparer') options.push(`pose = PoseHumalis(${[formeKotlin(a.pose.forme), ...a.pose.variables.map((v) => `${chaineKotlin(v.repere)} to listOf(${v.chemin.map(chaineKotlin).join(', ')})`)].join(', ')})`);
    const fin = options.length ? `, ${options.join(', ')}` : '';
    const adresse = this.adresse(a);

    if (!resultat && a.enAttente && a.source !== undefined) return this.plusTard(e, a, 'POST', adresse, [`envoi = ${this.donnees(a.donnees, a.cles, false)}`], c);
    // « … hors ligne » : sans réseau, l'envoi attend sur l'appareil et part quand la connexion revient.
    if (!resultat && a.enAttente) {
      const garde = `${adresse}, envoi = ${this.donnees(a.donnees, a.cles, a.source === undefined)}`;
      e.ligne(c.essai ? `Serveur.appelOuGarder(${garde})` : `if (!Serveur.appelReussiOuGarder(${garde})) ${sortie(c)}`);
      return;
    }
    if (!resultat) {
      if (c.essai) e.ligne(`Serveur.appel(${adresse}${fin}, sansReponse = true)`);
      else if (a.mode === 'envoyer') e.ligne(`if (!Serveur.appelReussi(${adresse}${fin})) ${sortie(c)}`);
      else e.ligne(`Serveur.appelReussi(${adresse}${fin})`);
      return;
    }
    const n = ++this.numero;
    // « pages gardees sur l'appareil » : la réponse se garde (LecturesGardees.kt) ; dans une page préparée d'avance, elle ne sert qu'à garder.
    if (a.garde === 'preparer') {
      e.ligne(`LecturesGardees.preparer(${adresse}${fin})?.let { ${resultat} = it }`);
      return;
    }
    const lecteur = a.garde ? 'LecturesGardees' : 'Serveur';
    const appel = c.essai ? `${lecteur}.appel(${adresse}${fin})` : `${lecteur}.lire(${adresse}${fin})`;
    // « en direct » : tant que la page est ouverte, une annonce du serveur la fait relire. Une écoute par route ; la dernière lecture écrite gagne.
    const ecouter = (relire: string): void => {
      if (!a.direct || a.source !== undefined) return;
      const cle = chaineKotlin(`direct:${a.adresse}`);
      e.ligne(`if (relances.put(${cle}, ${relire}) == null) vieHumalis.affichage.launch { ecouterDirect(${adresse}) { annoncee -> vieHumalis.relireDevant(${cle}, annoncee) { relances[${cle}]?.invoke() } } }`);
    };
    // Au chargement : ce qui est gardé tout de suite, le serveur derrière (`chargementHumalis`, posé par la page).
    const gardeeDAbord = a.garde === 'montrer' || a.garde === 'rejouer' || a.garde === 'peindre';
    const lireGardee = (): void => {
      const jetonGarde = `jeton${++this.jetonsEcrits}`, dernier = `${registre}.estDernier(${chaineKotlin(a.resultat!)}, ${jetonGarde})${a.pose ? ' || EnvoisDesSources.relecture' : ''}`;
      const options = fin.replaceAll(derniere, () => dernier);
      e.ligne(`val ${jetonGarde} = ${registre}.nouveau(${chaineKotlin(a.resultat!)}${question})`);
      e.ligne(`chargementHumalis.lire(${chaineKotlin(a.garde!)}, ${adresse}${options}${c.essai ? ', essai = true' : ''}) { if (${dernier.replace('.estDernier(', '.prendre(')}) ${resultat} = it }`);
    };
    // Une lecture sait se rejouer : « recharger » s'en sert.
    if (a.mode !== 'envoyer' && !c.essai) {
      // « suite » : ce qui suit chaque lecture réussie (un message arrivé, un appel), relectures en direct comprises.
      e.bloc(`val charger${n}: suspend () -> Unit = charge${n}@{`, () => {
        numeroter();
        if (!a.suite?.length) return e.ligne(`${appel}?.let { if (${prise}) ${resultat} = it }`);
        e.ligne(`val lu${n} = ${appel} ?: return@charge${n}`);
        e.ligne(`if (!${prise}) return@charge${n}`);
        e.ligne(`${resultat} = lu${n}`);
        this.branche(e, a.suite, { ...c, essai: false, formulaire: false, ensemble: undefined, etiquette: `charge${n}` });
      });
      e.ligne(`${relancesDe(a.resultat!)}[${chaineKotlin(a.resultat!)}] = charger${n}`);
      if (gardeeDAbord) lireGardee();
      else e.ligne(`charger${n}()`);
      ecouter(`charger${n}`);
      return;
    }
    if (gardeeDAbord) {
      lireGardee();
      if (a.direct) {
        e.bloc(`val relire${n}: suspend () -> Unit = {`, () => e.ligne(`LecturesGardees.lire(${adresse}${fin})?.let { ${resultat} = it }`));
        ecouter(`relire${n}`);
      }
      return;
    }
    numeroter();
    if (c.essai) {
      e.ligne(`val lu${n} = ${appel}`);
      e.ligne(`if (${prise}) ${resultat} = lu${n}`);
    } else this.envoiSuivi(e, `Serveur.appel(${adresse}${fin})`, resultat!, c, suivie, prise);
    if (c.essai && a.direct) {
      // Dans « essayer », la lecture lève son erreur ; la relecture, elle, se contente de la dire.
      e.bloc(`val relire${n}: suspend () -> Unit = {`, () => e.ligne(`Serveur.lire(${adresse}${fin})?.let { ${resultat} = it }`));
      ecouter(`relire${n}`);
    }
  }

  /** Un envoi dont la réponse se garde : refusé, il arrête la suite ; une réponse vide laisse la variable comme elle est. */
  private envoiSuivi(e: EcrivainKotlin, appel: string, resultat: string | undefined, c: Cadre, muet = false, derniere = 'true'): void {
    const n = ++this.numero;
    const tente = `Serveur.tenter${muet ? '(muet = true)' : ''} { ${appel} }`;
    if (resultat === undefined) return void e.ligne(`if (${tente} == null) ${sortie(c)}`);
    e.ligne(`val envoi${n} = ${tente}`);
    e.ligne(`if (envoi${n} == null) ${sortie(c)}`);
    e.ligne(`envoi${n}.valeur?.let { ${derniere === 'true' ? '' : `if (${derniere}) `}${resultat} = it }`);
  }

  private ecriture(e: EcrivainKotlin, a: Extract<Action, { type: 'suppression' | 'modification' }>, c: Cadre): void {
    const source = a.source !== undefined ? `, source = Sources.${nomKotlin(a.source)}` : '';
    const id = `identifiant(${this.v.x(a.objet)})`;
    const avecId = a.seul ? '' : `, id = ${id}`;
    const adresse = this.adresse(a);
    let options: string;
    const paires = (a.type === 'suppression' ? a.confirmations ?? [] : a.changements).map((ch) => `${chaineKotlin(a.source === undefined ? cleJson(ch.champ) : ch.champ)} to ${this.v.x(ch.valeur)}`);
    if (a.type === 'suppression') options = `methode = "DELETE"${paires.length ? `, envoi = fiche(${paires.join(', ')})` : ''}${avecId}${source}`;
    else {
      options = `methode = ${a.remplacement ? '"PUT"' : '"PATCH"'}, envoi = fiche(${paires.join(', ')})${avecId}${source}`;
    }
    if (a.enAttente && a.source !== undefined) return this.plusTard(e, a, a.type === 'suppression' ? 'DELETE' : a.remplacement ? 'PUT' : 'PATCH', adresse, [...(paires.length || a.type === 'modification' ? [`envoi = fiche(${paires.join(', ')})`] : []), ...(a.seul ? [] : [`id = ${id}`])], c);
    if (a.enAttente) {
      // Gardé sur l'appareil sans réseau, vers une route du serveur de l'application.
      const appel = a.type === 'suppression' ? `${adresse}, "DELETE", null, ${id}` : `${adresse}, ${a.remplacement ? '"PUT"' : '"PATCH"'}, fiche(${a.changements.map((ch) => `${chaineKotlin(cleJson(ch.champ))} to ${this.v.x(ch.valeur)}`).join(', ')}), ${id}`;
      e.ligne(c.essai ? `Serveur.appelOuGarder(${appel})` : `if (!Serveur.appelReussiOuGarder(${appel})) ${sortie(c)}`);
      return;
    }
    if (c.essai) e.ligne(`Serveur.appel(${adresse}, ${options}, sansReponse = true)`);
    else e.ligne(`if (!Serveur.appelReussi(${adresse}, ${options})) ${sortie(c)}`);
  }
}
