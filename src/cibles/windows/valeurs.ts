import { peutRefuser } from '../commun/valeurs-affichees.js';
import { affecterCs, emploiDuTempsCs, fichierModeleCs, optimiserCs, tourneesCs } from './optim.js';
import { symboliqueCs } from './symbolique.js';
import { defautsCs } from './salons.js';
import { estOperationPersistance } from '../../analyse/persistance.js';
import { nomDeLaCopie } from '../../ri/medias.js';
/**
 * Les valeurs et les conditions Humalis en expressions C#. Toute valeur est un `object?`
 * (rien, nombre, texte, vrai ou faux, liste, fiche) : les opérations du langage passent
 * par la classe V de la bibliothèque, qui les fait comme sur le web.
 */
import { ecrireNoyau, noyauTransformer } from '../commun/gpu.js';
import type { PartieVariable, PartiesTexte, Test, Valeur } from '../../ri/types.js';
import { estCombine } from '../../ri/types.js';
import type { NoeudTableau } from '../../ri/tableaux.js';
import { planStatique } from '../commun/tableaux-plan.js';
import { chaineCs, cleEtatCs, cleJson, nomCs, nomMethode, nombreCs } from './noms.js';
import { repereNonLu } from '../../ri/jeux.js';
import { estEntierEcrit, estEntierNatif, genreEntier, ouParametre, signatureNative, type FonctionsConnues } from '../commun/entiers-natifs.js';

/** Comment un nom se lit et s'écrit dans le code : une variable suivie (Signal), une variable locale, un calcul. */
export interface Lieu {
  /** L'expression qui lit la valeur. */
  lire: string;
  /** Le Signal à écrire (variable de page, partagée, filtre). */
  signal?: string;
  /** La variable C# à affecter (variable locale, de boucle, paramètre de fonction). */
  locale?: string;
}

/** Un champ de la page : son Signal et sa sorte. */
export interface ChampPage {
  signal: string;
  /** Dans un « pour chaque » : le nom de ses signaux, un par ligne (ChampsDeLignes) ; `signal` est celui de la ligne. */
  lignes?: string;
  sorte: string;
  libelle: string;
  cle: string;
}

export interface Portee {
  variables: Map<string, Lieu>;
  champs: Map<string, ChampPage>;
  /** Les fonctions écrites en haut du fichier, avec leurs paramètres et ce qu'elles rendent. */
  fonctions: FonctionsConnues;
  /** Dans une fonction : les paramètres « nombre entier » gardés tels quels, des long en C#. */
  entiers?: Set<string>;
  /** Dans une fonction : les listes qu'elle change sur place ; lues comme une valeur entière, elles sont recopiées. */
  enPlace?: Set<string>;
}

/** Une expression C# connue à la compilation : des textes, des nombres, « true », « false » et « null », sans variable ni appel. */
const estConstanteCs = (code: string): boolean => (code.replace(/"(?:[^"\\]|\\.)*"|\b\d[\w.]*/g, '').match(/[\p{L}_@$][\p{L}\p{N}_]*/gu) ?? []).every((mot) => ['true', 'false', 'null', 'object'].includes(mot));

export class ExpressionsCs {
  private numero = 0;

  /** Pendant l'affichage (la page, ses calculs) : une valeur qui se refuse est vide. Dans une action, l'erreur arrive à « essayer », ou s'affiche. */
  affichage = false;

  /** Dans une fonction qui attend : la tâche en cours (« tacheHumalis »), passée à chaque attente. */
  tache: string | undefined;

  /** « lancer tache f(x) dans t » : les valeurs sont calculées tout de suite ; f les reçoit, avec sa tâche (Taches.cs). */
  tacheLancee(v: { fonction: string; arguments: Valeur[]; relances: number; ligne: number }): string {
    const calculees = v.arguments.map((a, i) => `var v${i} = ${this.argument(v.fonction, i, a)}; `).join('');
    const args = [...v.arguments.map((_, i) => `v${i}`), 'tache'];
    return `((Func<TacheHumalis>)(() => { ${calculees}return Taches.Lancer(${chaineCs(v.fonction)}, ${v.ligne}, ${v.relances}, tache => Taches.Finir(Fonctions.${nomMethode(v.fonction)}(${args.join(', ')}))); }))()`;
  }

  constructor(
    readonly portee: Portee,
    private readonly refuser: (quoi: string) => void,
  ) {}

  /** Un nom unique pour une variable de lambda (« hE1 »). */
  nouveauNom(base: string): string {
    return `h${base}${++this.numero}`;
  }

  /** Exécute `faire` avec des noms en plus dans la portée, puis la remet comme avant. */
  avec<T>(noms: [string, Lieu][], faire: () => T): T {
    const avant = new Map(this.portee.variables);
    const entiersAvant = this.portee.entiers;
    for (const [nom, lieu] of noms) this.portee.variables.set(nom, lieu);
    // Un nom ajouté (variable de boucle, valeur reçue) cache le paramètre entier du même nom.
    if (entiersAvant) this.portee.entiers = new Set([...entiersAvant].filter((nom) => !noms.some(([n]) => n === nom)));
    try {
      return faire();
    } finally {
      this.portee.variables.clear();
      for (const [n, l] of avant) this.portee.variables.set(n, l);
      this.portee.entiers = entiersAvant;
    }
  }

  variable(nom: string): string {
    const lieu = this.portee.variables.get(nom);
    if (!lieu) {
      this.refuser(`la variable « ${nom} », inconnue ici,`);
      return '(object?)null';
    }
    return lieu.lire;
  }

  /** Une liste lue sans être gardée (« element … de », « nombre de », « trier »…) : une liste changée sur place n'est pas recopiée. */
  lue(v: Valeur): string {
    return v.type === 'variable' && this.portee.enPlace?.has(v.nom) ? this.variable(v.nom) : this.expr(v);
  }

  /** La valeur donnée à une liste changée sur place : une copie à elle, sauf si la lecture l'a déjà recopiée. */
  pourListeEnPlace(nom: string, v: Valeur): string {
    if (!this.portee.enPlace?.has(nom)) return this.expr(v);
    return v.type === 'variable' && this.portee.enPlace.has(v.nom) ? this.expr(v) : `V.Copie(${this.expr(v)})`;
  }

  /** « m fois n », « transformer … avec f », « somme de … » sur la carte graphique : en C#, sur le processeur (CarteGraphique.cs). */
  private ctxOptim() {
    return {
      expr: (v: Valeur) => this.expr(v),
      avecLocales: <T>(noms: { nom: string; code: string }[], f: () => T): T => {
        const avant = new Map(this.portee.variables);
        for (const n of noms) this.portee.variables.set(n.nom, { lire: n.code, locale: n.code });
        try {
          return f();
        } finally {
          this.portee.variables.clear();
          for (const [k, val] of avant) this.portee.variables.set(k, val);
        }
      },
    };
  }

  private valeurGpu(v: Extract<Valeur, { type: 'gpu' }>): string {
    switch (v.operation) {
      case 'somme':
        return `CarteGraphiqueHumalis.Somme(${this.expr(v.liste!)})`;
      case 'produitMatrices':
        return `CarteGraphiqueHumalis.Produit(${this.expr(v.gauche!)}, ${this.expr(v.droite!)})`;
      case 'transformer': {
        const k = noyauTransformer(v.fonction!, v.noyau.fonctions);
        const cpu = ecrireNoyau('csharp', k.noyau, k.corps, k.variable, v.noyau.definitions ?? [], 'noyau').code;
        // Une fonction écrite sur place : (p, b) => { … le noyau … ; noyau(p, b); }.
        return `CarteGraphiqueHumalis.Transformer(${this.expr(v.liste!)}, (p_, b_) => { ${cpu.replace(/\n/g, ' ')} noyau(p_, b_); })`;
      }
    }
  }

  /** Une valeur lue pendant une partie : touches, manette, souris, collisions (JeuHumalis, Humalis/Jeux.cs). */
  private valeurJeu(v: Extract<Valeur, { type: 'jeu' }>): string {
    switch (v.operation) {
      case 'touche':
        return `JeuHumalis.Touche(${chaineCs(v.touche ?? '')})`;
      case 'bouton':
        return `JeuHumalis.Bouton(${chaineCs(v.bouton ?? 'a')}, ${v.manette ?? 1})`;
      case 'axe':
        return `JeuHumalis.Axe(${chaineCs(v.axe ?? 'horizontal')}, ${v.manette ?? 1})`;
      case 'sceneTouchee':
        return `JeuHumalis.SceneTouchee(${chaineCs(v.scene ?? '')})`;
      case 'point':
        return `JeuHumalis.Point(${chaineCs(v.scene ?? '')})`;
      case 'collision':
        return `JeuHumalis.Collision(${this.expr(v.gauche!)}, ${this.expr(v.droite!)})`;
      case 'collisions':
        return `JeuHumalis.Collisions(${this.expr(v.gauche!)}, ${this.expr(v.droite!)}, ${v.negation ? 'true' : 'false'})`;
      case 'doigts':
        return `JeuHumalis.DoigtsPoses(${chaineCs(v.scene ?? '')})`;
      case 'deplacer':
        return `JeuHumalis.Deplacer(${this.expr(v.gauche!)}, ${chaineCs(v.fichier ?? '')}, ${chaineCs(v.couche ?? '')})`;
      case 'rebondir':
        return `JeuHumalis.Rebondir(${this.expr(v.gauche!)}, ${this.expr(v.droite!)})`;
      case 'souris':
        return `JeuHumalis.Souris(${chaineCs(v.axe ?? 'horizontal')})`;
      case 'objetTouche':
        return `Camera3dHumalis.ObjetTouche(${this.expr(v.gauche!)})`;
      // La physique (Humalis/Physique.cs, Jolt).
      case 'vitesse':
        return `PhysiqueHumalis.Vitesse(${this.expr(v.gauche!)})`;
      case 'rayon':
        return `PhysiqueHumalis.Rayon(${this.expr(v.gauche!)}, ${(v.vecteur ?? []).map((c) => this.enNombre(c)).join(', ')}, ${v.distance ? this.enNombre(v.distance) : '1.0'})`;
      case 'corps':
        return `PhysiqueHumalis.${v.liste ? 'RelireListe' : 'Relire'}(${this.expr(v.gauche!)}, new[] { ${(v.champs ?? ['x', 'y', 'z']).map(chaineCs).join(', ')} })`;
      case 'hauteurTerrain':
        return `Camera3dHumalis.HauteurTerrain(${chaineCs(v.fichier ?? '')}, ${chaineCs(`${nomDeLaCopie(v.fichier ?? '')}.hterr`)}, ${this.enNombre(v.gauche!)}, ${this.enNombre(v.droite!)})`;
      case 'zoneChargee':
        return `Camera3dHumalis.ZoneChargee(${chaineCs(v.zone ?? '')})`;
      case 'repere':
        throw repereNonLu(v);
      case 'mesures':
        return `MesuresHumalis.FicheDe(${chaineCs(v.scene ?? '')})`;
      // La suite des jeux : les chemins (Humalis/Navigation3D.cs).
      case 'chemin':
        return `NavigationHumalis.Chemin(${chaineCs(v.fichier ?? '')}, ${this.expr(v.gauche!)}, ${this.expr(v.droite!)})`;
    }
  }

  /** La valeur en C#, de type object?. */
  /**
   * Le code C# qui construit un tableau : son plan en JSON, ses valeurs dans l'ordre du descripteur JavaScript, ses
   * entrées. Un tableau d'une variable de la page (« bilan », calculé à part) est lu tel quel :
   * RienAMontrerHumalis tant qu'il n'est pas prêt.
   */
  tableauCs(noeud: NoeudTableau): string {
    if (noeud.op === 'source') return `TableauxPage.Present(${this.expr(noeud.valeur)})`;
    const valeurs = noeud.valeurs.map((v) => this.expr(v));
    if (noeud.op === 'lire') valeurs.unshift(`TableauxPage.Chemin(${this.expr(noeud.chemin)})`);
    else if (noeud.op === 'liste') valeurs.unshift(this.expr(noeud.liste));
    else if (noeud.op === 'premiers') valeurs.unshift(this.expr(noeud.nombre));
    const entrees = [
      ...('source' in noeud ? [`source: ${this.tableauCs(noeud.source)}`] : []),
      ...(noeud.op === 'joindre' ? [`autre: ${this.tableauCs(noeud.autre)}`] : []),
    ];
    return `new TableauHumalis(${chaineCs(JSON.stringify(planStatique(noeud, cleJson)))}, new object?[] { ${valeurs.join(', ')} }${entrees.map((x) => `, ${x}`).join('')})`;
  }

  expr(v: Valeur): string {
    // Entre entiers, un dépassement se refuse aussi.
    if (!this.affichage || (!peutRefuser(v) && !(v.type === 'calcul' && this.entier(v)))) return this.exprNue(v);
    // Le calcul entier devient vide, jamais un morceau remplacé au milieu : ce qu'il contient n'est pas gardé à part.
    this.affichage = false;
    const code = this.exprNue(v);
    this.affichage = true;
    if (code === '(object?)null') return code;
    return this.entier(v) ? `V.OuVide(() => ${code}, 0L)` : `V.OuVide(() => ${code})`;
  }

  private exprNue(v: Valeur): string {
    switch (v.type) {
      case 'nomsDeLApi':
        return `Sources.${v.source.replace(/(^|[_-])(\w)/g, (_, __, c: string) => c.toUpperCase())}.Noms!.DeLApi(${this.expr(v.valeur)})`;
      case 'texte':
        return this.texte(v);
      case 'nombre':
        return nombreCs(v.valeur);
      case 'booleen':
        return v.valeur ? 'true' : 'false';
      case 'localeChargee':
        return `(${this.expr(v.cache)} ?? ${this.expr(v.depart)})`;
      case 'rien':
        return '(object?)null';
      case 'liste':
        return `V.ListeDe(${v.elements.map((e) => this.expr(e)).join(', ')})`;
      case 'intervalle':
        return `V.Intervalle(${this.expr(v.debut)}, ${this.expr(v.fin)})`;
      case 'variable':
        return this.portee.enPlace?.has(v.nom) ? `V.Copie(${this.variable(v.nom)})` : this.variable(v.nom);
      case 'champ': {
        const champ = this.portee.champs.get(v.id);
        if (!champ) {
          this.refuser(`le champ « ${v.id} », introuvable dans cette page,`);
          return '""';
        }
        return `${champ.signal}.Lire()`;
      }
      case 'calcul': {
        const nom = { '+': 'Plus', '-': 'Moins', '*': 'Fois', '/': 'Divise' }[v.operateur];
        // Entre deux entiers : « + », « - », « * » restent des long exacts (un dépassement est une erreur).
        if (this.entier(v)) return `V.${nom}Entier(${this.long(v.gauche)}, ${this.long(v.droite)})`;
        return `V.${nom}(${this.expr(v.gauche)}, ${this.expr(v.droite)})`;
      }
      case 'compte':
        return `V.Compte(${this.lue(v.liste)})`;
      case 'fiche':
        return `V.FicheDe(${v.champs.map((c) => `(${chaineCs(cleJson(c.nom))}, ${this.expr(c.valeur)})`).join(', ')})`;
      case 'appel':
        // « f(x) », f étant une valeur reçue : appelée par V.Appeler, qui dit l'erreur si f n'est pas une fonction.
        if (v.valeur) return `V.Appeler(${chaineCs(v.nom)}, ${this.variable(v.nom)}${v.arguments.map((a) => `, ${this.expr(a)}`).join('')})`;
        if (!this.portee.fonctions.has(v.nom)) {
          this.refuser(`la fonction « ${v.nom} », inconnue ici,`);
          return '(object?)null';
        }
        // Une fonction qui attend : son appel est attendu, avec la tâche en cours en dernier.
        if (v.attend) return `(await Fonctions.${nomMethode(v.nom)}(${[...v.arguments.map((a, i) => this.argument(v.nom, i, a)), this.tache ?? 'null'].join(', ')}))`;
        return `Fonctions.${nomMethode(v.nom)}(${v.arguments.map((a, i) => this.argument(v.nom, i, a)).join(', ')})`;
      case 'systeme':
        this.refuser('« fichiers du dossier », « le fichier … existe » et « environnement », qui s\'écrivent dans un programme (--cible programme),');
        return '(object?)null';
      // Les tâches et les canaux (Taches.cs).
      case 'lectureBroche':
      case 'valeurRos':
      case 'listeBornee':
      case 'lectureBus':
      case 'appelPilote':
        throw new Error('les broches et les listes bornées s\'écrivent dans un micrologiciel (--cible carte)');
      case 'canalVide':
        return 'new CanalHumalis()';
      case 'reception':
        return `(await Taches.Recevoir(${this.expr(v.canal)}, ${this.tache ?? 'null'}))`;
      case 'tacheLancee':
        return this.tacheLancee(v);
      // Une fonction passée comme valeur : un FonctionHumalis, qui reçoit ses valeurs dans un tableau.
      case 'fonctionNommee': {
        const n = this.portee.fonctions.get(v.nom)?.parametres.length ?? 0;
        const recues = this.nouveauNom('Recues');
        return `new FonctionHumalis(${n}, ${recues} => Fonctions.${nomMethode(v.nom)}(${Array.from({ length: n }, (_, i) => this.convertir(v.nom, i, `${recues}[${i}]`)).join(', ')}))`;
      }
      case 'fonctionAnonyme': {
        const recues = this.nouveauNom('Recues');
        const noms = v.parametres.map((p): [string, Lieu] => [p.nom, { lire: nomCs(p.nom), locale: nomCs(p.nom) }]);
        const corps = this.avec(noms, () => this.expr(v.corps));
        const lignes = v.parametres.map((p, i) => `object? ${nomCs(p.nom)} = ${recues}[${i}]; `).join('');
        return `new FonctionHumalis(${v.parametres.length}, ${recues} => { ${lignes}return ${corps}; })`;
      }
      case 'listeAvecFonction': {
        const f = this.expr(v.fonction);
        if (v.operation === 'cumuler') return `V.Cumuler(${this.lue(v.liste)}, ${f}, ${this.expr(v.depart!)})`;
        if (v.operation === 'trier') return `V.TrierAvec(${this.lue(v.liste)}, ${f}${v.decroissant ? ', true' : ''})`;
        if (v.parallele) return `V.${v.operation === 'transformer' ? 'TransformerEnParallele' : 'FiltrerEnParallele'}(${this.lue(v.liste)}, ${f})`;
        return `V.${v.operation === 'transformer' ? 'Transformer' : 'Filtrer'}(${this.lue(v.liste)}, ${f})`;
      }
      case 'agregat':
        return `V.${{ moyenne: 'Moyenne', somme: 'Somme', minimum: 'Minimum', maximum: 'Maximum' }[v.operation]}(${this.lue(v.liste)})`;
      case 'arrondi':
        return `V.Arrondi(${this.expr(v.valeur)}, ${v.chiffres ?? 0})`;
      case 'hasard':
        return `V.Hasard(${this.expr(v.minimum)}, ${this.expr(v.maximum)})`;
      case 'dateDuJour':
        return v.maintenant ? 'V.Maintenant()' : 'V.Aujourdhui()';
      case 'dateDecalee':
        return `V.Decaler(${this.expr(v.date)}, ${this.expr(v.nombre)}, ${chaineCs(v.unite)}, ${v.signe})`;
      case 'joursEntre':
        return `V.JoursEntre(${this.expr(v.debut)}, ${this.expr(v.fin)})`;
      case 'champs':
        return `V.Champs(${this.lue(v.liste)}, ${chaineCs(cleJson(v.champ))})`;
      case 'filtre': {
        const element = this.nouveauNom('E');
        const page = new Map(this.portee.variables);
        const noms: [string, Lieu][] = v.champs.map((c) => [c, { lire: `V.Champ(${element}, ${chaineCs(cleJson(c))})` }]);
        const condition = this.avec(noms, () => this.condition(v.test, page));
        return `V.Filtrer(${this.lue(v.liste)}, ${element} => ${condition})`;
      }
      case 'test':
        return `(${this.condition(v.test)})`;
      case 'choix':
        return `(${this.condition(v.test)} ? (object?)(${this.expr(v.alors)}) : (object?)(${this.expr(v.sinon)}))`;
      case 'tri':
        return `V.Trier(${this.lue(v.liste)}, ${v.champ !== undefined ? chaineCs(cleJson(v.champ)) : 'null'}, ${v.decroissant})`;
      case 'groupement':
        return `V.Grouper(${this.expr(v.liste)}, ${chaineCs(cleJson(v.champ))})`;
      case 'premier':
        return `V.Premier(${this.lue(v.liste)})`;
      case 'premiers':
        return `V.Premiers(${this.expr(v.nombre)}, ${this.lue(v.liste)})`;
      // Hors de la liste, par zéro, une racine négative : une erreur qui dit pourquoi (Valeurs.cs).
      case 'element':
        return `V.Element(${this.expr(v.position)}, ${this.lue(v.liste)})`;
      case 'listeRepetee':
        return `V.ListeDeFois(${this.expr(v.nombre)}, ${this.expr(v.valeur)})`;
      case 'operationNombre':
        if (this.entier(v)) return `V.${v.operation === 'reste' ? 'Reste' : 'Quotient'}Entier(${this.long(v.valeur)}, ${this.long(v.diviseur!)})`;
        return v.operation === 'racine' ? `V.Racine(${this.expr(v.valeur)})` : `V.${v.operation === 'reste' ? 'Reste' : 'Quotient'}(${this.expr(v.valeur)}, ${this.expr(v.diviseur!)})`;
      // Le texte, le JSON et les dictionnaires (Valeurs.cs).
      case 'generaliste': {
        switch (v.operation) {
          case 'compresserOctets': case 'decompresserOctets':
            this.refuser('la compression gzip s’utilise dans un programme en ligne de commande');
            return '(object?)null';
          case 'lireXml': case 'creerXml': case 'nomXml': case 'texteXml': case 'enXml':
          case 'enfantsXml': case 'enfantsXmlNom': case 'premierEnfantXml':
          case 'attributXml': case 'aAttributXml': case 'ajouterXml': {
            const nom = {
              lireXml: 'Lire', creerXml: 'Creer', nomXml: 'Nom', texteXml: 'Texte', enXml: 'Ecrire',
              enfantsXml: 'Enfants', enfantsXmlNom: 'EnfantsNom', premierEnfantXml: 'PremierEnfant',
              attributXml: 'Attribut', aAttributXml: 'AAttribut', ajouterXml: 'Ajouter',
            }[v.operation];
            return `XmlHumalis.${nom}(${v.arguments.map((argument) => this.lue(argument)).join(', ')})`;
          }
        }

        if (estOperationPersistance(v.operation)) return `PartiesHumalis.${v.operation}(${v.arguments.map((argument) => this.lue(argument)).join(', ')})`;
        const nom = {
          enDecimal: 'EnDecimal', additionDecimale: 'AdditionDecimale', soustractionDecimale: 'SoustractionDecimale', produitDecimal: 'ProduitDecimal', divisionDecimale: 'DivisionDecimale',
          comparerDecimaux: 'ComparerDecimaux', formaterDecimal: 'FormaterDecimal', octetsDe: 'OctetsDe', texteDesOctets: 'TexteDesOctets',
          compterOctets: 'CompterOctets', elementOctets: 'ElementOctets',
          decimalDuServeur: 'DecimalDuServeur', octetsDuServeur: 'OctetsDuServeur',
          trierDecimaux: 'TrierDecimaux', agregatDecimal: 'AgregatDecimal', comparerOctets: 'ComparerOctets', comparerDates: 'ComparerDates',
          decouper: 'Decouper', joindre: 'Joindre', caracteres: 'Caracteres', place: 'Place', sansEspaces: 'SansEspaces', enNombre: 'EnNombre', lireJson: 'LireJson', enJson: 'EcrireJson', dictionnaireVide: 'Dictionnaire', valeurDans: 'ValeurDans', cles: 'Cles', aLaCle: 'ALaCle',
          puissance: 'Puissance', valeurAbsolue: 'ValeurAbsolue', arrondiInferieur: 'ArrondiInferieur', arrondiSuperieur: 'ArrondiSuperieur', sinus: 'Sinus', cosinus: 'Cosinus', pi: 'Pi', hasardGraine: 'HasardGraine',
          heureLocale: 'HeureLocale', heureDansFuseau: 'HeureDansFuseau', dateEtHeure: 'DateEtHeure', fuseauHoraire: 'FuseauHoraire',
          annee: 'AnneeDe', mois: 'MoisDe', jourDuMois: 'JourDuMoisDe', jourDeLaSemaine: 'JourDeLaSemaine', correspond: 'Correspond', trouverMotif: 'TrouverMotif', remplacerMotif: 'RemplacerMotif',
          ensembleVide: 'EnsembleVide', ensembleDe: 'EnsembleDe', union: 'Union', intersection: 'Intersection', difference: 'Difference',
          logarithme: 'Logarithme', exponentielle: 'Exponentielle', tangente: 'Tangente', mediane: 'Mediane', ecartType: 'EcartType', inverse: 'Inverse', sansDoublons: 'SansDoublons',
          tranche: 'Tranche', empreinte: 'Empreinte', identifiantUnique: 'IdentifiantUnique', enBase64: 'EnBase64', depuisBase64: 'DepuisBase64', enHexadecimal: 'EnHexadecimal', lireCsv: 'LireCsv', enCsv: 'EnCsv',
          matrice: 'Matrice', produitMatrices: 'ProduitMatrices', additionMatrices: 'AdditionMatrices', soustractionMatrices: 'SoustractionMatrices', echelleMatrice: 'EchelleMatrice',
          transposee: 'Transposee', determinant: 'Determinant', inverseMatrice: 'InverseMatrice', identite: 'Identite', produitScalaire: 'ProduitScalaire', elementMatrice: 'ElementMatrice',
          resoudreSysteme: 'ResoudreSysteme', valeursPropres: 'ValeursPropres', vecteursPropres: 'VecteursPropres',
          decompositionLu: 'DecompositionLu', decompositionQr: 'DecompositionQr', decompositionCholesky: 'DecompositionCholesky', decompositionSvd: 'DecompositionSvd',
          variance: 'Variance', ecartTypeEchantillon: 'EcartTypeEchantillon', quantile: 'Quantile', covariance: 'Covariance', correlation: 'Correlation', regressionLineaire: 'RegressionLineaire', testStudent: 'TestStudent',
          transformeeFourier: 'TransformeeFourier', spectre: 'Spectre', transformeeInverseFourier: 'TransformeeInverseFourier', resoudreEdo: 'ResoudreEdo',
          etBinaire: 'EtBinaire', ouBinaire: 'OuBinaire', ouExclusif: 'OuExclusif', nonBinaire: 'NonBinaire', decalageGauche: 'DecalageGauche', decalageDroite: 'DecalageDroite', bit: 'Bit', entierDeOctets: 'EntierDeOctets',
          visionGris: 'VisionGris', visionRedimensionner: 'VisionRedimensionner', visionFlou: 'VisionFlou', visionBords: 'VisionBords',
          visionTaches: 'VisionTaches', visionLignes: 'VisionLignes', visionCodesQr: 'VisionCodesQr', visionPixel: 'VisionPixel',
          visionLargeur: 'VisionLargeur', visionHauteur: 'VisionHauteur', visionMarqueurs: 'VisionMarqueurs', visionObjets: 'VisionObjets', visionMouvement: 'VisionMouvement', plusGrandeDe: 'PlusGrandeDe',
        }[v.operation];
        return `V.${nom}(${v.arguments.map((a) => this.lue(a)).join(', ')})`;
      }
      case 'operationTexte':
        return `V.${{ majuscules: 'Majuscules', minuscules: 'Minuscules', longueur: 'Longueur', initiales: 'Initiales' }[v.operation]}(${this.expr(v.valeur)})`;
      case 'remplacement':
        return `V.Remplacer(${this.expr(v.cherche)}, ${this.expr(v.remplace)}, ${this.expr(v.dans)})`;
      case 'champDonnee':
        return `V.Champ(${this.expr(v.objet)}, ${chaineCs(cleJson(v.champ))})`;
      case 'utilisateur':
        if (v.etat === 'connecte') return 'Session.Connecte';
        if (v.etat === 'admin') return 'Session.Admin';
        return `Session.ARole(${v.etat.slice(5).split(',').map((r) => chaineCs(r.trim())).join(', ')})`;
      case 'etatRequete':
        return `Etat(${cleEtatCs(v.variable)}).Est(${chaineCs(v.etat)})`;
      case 'erreurRequete':
        return `V.T(Etat(${cleEtatCs(v.variable)}).Message.Lire())`;
      case 'mouvementReduit':
        return '!SystemParameters.ClientAreaAnimation';
      // « verification humaine » : refusée sur Windows avec sa ligne (le contrôle d'un site) ; un texte vide ici.
      case 'jetonVerification':
        return '""';
      case 'adresseSource':
        return `Sources.${v.source.replace(/(^|[_-])(\w)/g, (_: string, __: string, c: string) => c.toUpperCase())}.Adresse`;
      case 'jeu':
        return this.valeurJeu(v);
      // Une conversation, un son, un fil remonté (Humalis/Voix.cs, Humalis/Sons.cs, Interface.cs).
      case 'voix':
        return `V.B(${v.etat === 'microCoupe' ? 'ConversationHumalis.MicroCoupe' : v.etat === 'sonJoue' ? 'SonsHumalis.Joue' : v.etat === 'enregistre' ? 'EnregistrementSansFenetre.EnCours' : v.etat === 'dicte' ? 'DicteeHumalis.EnCours' : v.etat === 'dicteePossible' ? 'DicteeHumalis.Possible()' : `FilsHumalis.Fil(${chaineCs(v.fil ?? '')}).Remonte`}.Lire())`;
      // Le multijoueur (Humalis/Salons.cs).
      case 'salon':
        switch (v.operation) {
          case 'joueurs': return `SalonHumalis.Joueurs(${defautsCs(v.typeValeur?.genre === 'liste' ? v.typeValeur.de : undefined)})`;
          case 'connecte': return 'SalonHumalis.Connecte';
          case 'code': return 'SalonHumalis.Code';
          case 'evenement': return 'SalonHumalis.Evenement';
          case 'expediteur': return 'SalonHumalis.Expediteur';
        }
        break;
      case 'gpu':
        return this.valeurGpu(v);
      // Les tableaux de données (Tableaux.cs, TableauxPages.cs) : construits dans une fermeture qui peut lever.
      case 'tableau':
        return `TableauxPage.Sur(() => ${this.tableauCs(v.noeud)})`;
      case 'lectureTableau': {
        const l = v.lecture;
        const args = [chaineCs(l.genre), ...('colonne' in l ? [chaineCs(l.colonne)] : []), ...(l.genre === 'agregat' ? [chaineCs(l.operation)] : [])];
        return `TableauxPage.Lecture(() => (${this.tableauCs(v.tableau)}).Lu(${args.join(', ')}))`;
      }
      case 'optimiser':
        return optimiserCs(v, this.ctxOptim());
      case 'fichierModele':
        return fichierModeleCs(v, this.ctxOptim());
      case 'tournees':
        return tourneesCs(v, this.ctxOptim());
      case 'emploiDuTemps':
        return emploiDuTempsCs(v, this.ctxOptim());
      case 'affecter':
        return affecterCs(v, this.ctxOptim());
      case 'symbolique':
        return symboliqueCs(v, (val) => this.expr(val));
      case 'themeSombre':
        return 'Apparence.Sombre';
      case 'themeAutomatique':
        return 'Apparence.Automatique';
      case 'horsLigne':
        return 'HorsLigneHumalis.Oui';
      case 'derniereLecture':
        return 'HorsLigneHumalis.DerniereLecture';
      case 'langueAutomatique':
        return 'Langues.Automatique';
      case 'experience':
        // La variante tirée pour cette personne (Humalis/Experiences.cs) ; la première lecture compte l'affichage.
        return `ExperiencesHumalis.Variante(${chaineCs(v.nom)})`;
    }
  }

  /** La valeur tenue pour un long à la compilation (src/cibles/commun/entiers-natifs.ts). */
  entier(v: Valeur): boolean {
    return estEntierNatif(v, this.portee.entiers, this.portee.fonctions);
  }

  /** Un opérande long : un nombre entier écrit tel quel, sinon l'entier natif. */
  private long(v: Valeur): string {
    return estEntierEcrit(v) ? String(v.valeur) : this.expr(v);
  }

  /** La valeur passée au paramètre i de la fonction : convertie vers son type natif (long, long?, liste d'entiers). */
  private argument(fonction: string, i: number, a: Valeur): string {
    const f = this.portee.fonctions.get(fonction);
    const p = f?.parametres[i];
    const genre = p && genreEntier(p.type, p.ouRien);
    // Un nombre entier écrit : tel quel vers un paramètre typé, en Long vers un paramètre resté souple.
    if ((genre === 'entier' || genre === 'entierOuRien') && estEntierEcrit(a)) return signatureNative(f!).has(p!.nom) ? this.long(a) : `${a.valeur}L`;
    if ((genre === 'entier' || genre === 'entierOuRien') && this.entier(a)) return this.long(a);
    if (genre === 'listeEntiers' && a.type === 'liste' && a.elements.every(estEntierEcrit)) return `V.ListeDe(${a.elements.map((e) => `${this.long(e)}L`).join(', ')})`;
    return this.convertir(fonction, i, this.expr(a));
  }

  /** Une valeur souple convertie vers le type natif du paramètre i ; telle quelle pour les autres. */
  private convertir(fonction: string, i: number, code: string): string {
    const p = this.portee.fonctions.get(fonction)?.parametres[i];
    const genre = p && genreEntier(p.type, p.ouRien);
    if (!genre) return code;
    const outil = { entier: 'Entier', entierOuRien: 'EntierOuRien', listeEntiers: 'ListeEntiers' }[genre];
    return `V.${outil}(${code}, ${chaineCs(ouParametre(fonction, p.nom))})`;
  }

  /** La valeur rendue par une fonction qui rend un nombre entier : un long (ou rien), vérifié s'il le faut. */
  versEntier(v: Valeur, ou: string, ouRien: boolean): string {
    if (estEntierEcrit(v) || this.entier(v)) return this.long(v);
    if (ouRien && v.type === 'rien') return 'null';
    return `V.${ouRien ? 'EntierOuRien' : 'Entier'}(${this.lue(v)}, ${chaineCs(ou)})`;
  }

  /** « n est inferieur ou egal a 1 » entre entiers : les opérateurs de C#, sur des long. */
  private comparaisonEntiere(test: Test): string | undefined {
    if (estCombine(test) || test.negation) return undefined;
    const op = ({ egal: '==', different: '!=', inferieur: '<', superieur: '>', inferieurOuEgal: '<=', superieurOuEgal: '>=' } as Record<string, string>)[test.operateur];
    const d = test.droite;
    if (!op || !d) return undefined;
    const ok = (v: Valeur) => this.entier(v) || estEntierEcrit(v);
    if (!ok(test.gauche) || !ok(d) || (!this.entier(test.gauche) && !this.entier(d))) return undefined;
    return `(${this.long(test.gauche)} ${op} ${this.long(d)})`;
  }

  /** Une valeur en texte C# (string). */
  enTexte(v: Valeur): string {
    if (v.type === 'texte') return this.texte(v);
    return `V.T(${this.expr(v)})`;
  }

  /** Une valeur en nombre C# (double). */
  enNombre(v: Valeur): string {
    if (v.type === 'nombre') return nombreCs(v.valeur);
    return `V.N(${this.expr(v)})`;
  }

  /** Un texte et ses {variables}, écrits à la française. Les autres langues viendront avec « changer langue ». */
  texte(v: Extract<Valeur, { type: 'texte' }>): string {
    if (v.versions?.length) return `Langues.T(${v.versions.map((ver) => `(${chaineCs(ver.code)}, ${this.parties(ver.parties)})`).join(', ')})`;
    return this.parties(v.parties);
  }

  parties(parties: PartiesTexte): string {
    if (parties.length === 0) return '""';
    const morceaux = parties.map((p) => ('texte' in p ? chaineCs(p.texte) : this.partie(p)));
    return morceaux.length === 1 && 'texte' in parties[0] ? morceaux[0] : morceaux.length === 1 ? morceaux[0] : `(${morceaux.join(' + ')})`;
  }

  private partie(p: PartieVariable): string {
    const valeur = p.expression ?? this.cheminVersValeur(p.variable);
    const e = this.expr(valeur);
    let lu: string;
    if (p.pluriel) lu = `V.Accorder(${e}, ${chaineCs(p.pluriel)})`;
    else if (p.format === 'nombre') lu = `V.Nombre(${e})`;
    else if (p.format === 'date') lu = `V.Date(${e})`;
    else if (p.format === 'dateLongue') lu = `V.DateLongue(${e})`;
    else if (p.format === 'depuis') lu = `V.Depuis(${e})`;
    else if (p.format === 'lettres') lu = `V.EnLettres(${e})`;
    else if (p.format === 'Ko' || p.format === 'Mo') lu = `V.Taille(${e}, ${chaineCs(p.format)})`;
    else if (p.format) lu = `V.Argent(${e}, ${chaineCs(p.format)})`;
    else lu = `V.T(${e})`;
    return p.majuscule ? `V.AvecMajuscule(${lu})` : lu;
  }

  private cheminVersValeur(chemin: string): Valeur {
    const [premier, ...reste] = chemin.split('.');
    return reste.reduce<Valeur>((objet, champ) => ({ type: 'champDonnee', objet, champ }), { type: 'variable', nom: premier });
  }

  // ─── Conditions ──────────────────────────────────────────────────────────

  /** Une condition C# (bool). `droitePage` : dans « produits dont … », la droite d'une comparaison garde le sens de la page. */
  condition(test: Test, droitePage?: Map<string, Lieu>): string {
    if (estCombine(test)) {
      const partie = (t: Test) => `(${this.condition(t, droitePage)})`;
      return `${partie(test.gauche)} ${test.operateur === 'et' ? '&&' : '||'} ${partie(test.droite)}`;
    }
    if (test.negation) return `!(${this.condition({ ...test, negation: false }, droitePage)})`;
    const entiers = this.comparaisonEntiere(test);
    if (entiers) return entiers;
    const gauche = this.expr(test.gauche);
    const droite = (): string => {
      if (!test.droite) return '(object?)null';
      if (!droitePage) return this.expr(test.droite);
      const ici = new Map(this.portee.variables);
      this.portee.variables.clear();
      for (const [n, l] of ici) if (!droitePage.has(n)) this.portee.variables.set(n, l);
      for (const [n, l] of droitePage) this.portee.variables.set(n, l);
      try {
        return this.expr(test.droite);
      } finally {
        this.portee.variables.clear();
        for (const [n, l] of ici) this.portee.variables.set(n, l);
      }
    };
    switch (test.operateur) {
      case 'vrai':
        return `V.B(${gauche})`;
      case 'faux':
        return `!V.B(${gauche})`;
      case 'vide':
        return `V.Vide(${gauche})`;
      case 'rien':
        // Une valeur écrite sur place (le texte vide donné à un composant) : C# répondrait à « is null » avant l'exécution, avec un avertissement
        // pour un texte et une erreur pour un nombre.
        return estConstanteCs(gauche) ? `V.Rien(${gauche})` : `(${gauche} is null)`;
      case 'dans':
        return `V.Contient(${droite()}, ${gauche})`;
      case 'contient':
        return `V.Contient(${gauche}, ${droite()})`;
      case 'commencePar':
        return `V.CommencePar(${gauche}, ${droite()})`;
      case 'finitPar':
        return `V.FinitPar(${gauche}, ${droite()})`;
      case 'egal':
        return `V.Egal(${gauche}, ${droite()})`;
      case 'different':
        return `!V.Egal(${gauche}, ${droite()})`;
      case 'inferieur':
        return `V.PlusPetit(${gauche}, ${droite()})`;
      case 'superieur':
        return `V.PlusGrand(${gauche}, ${droite()})`;
      case 'inferieurOuEgal':
        return `V.AuPlus(${gauche}, ${droite()})`;
      case 'superieurOuEgal':
        return `V.AuMoins(${gauche}, ${droite()})`;
    }
  }
}
