/**
 * Le serveur de langage Humalis (LSP), pour les éditeurs autres que VS Code
 * (plan `2026-10-29-outils-editeur.md`). Il sert les mêmes réponses
 * que l'extension, au-dessus des mêmes fonctions pures (`../langage/`) et
 * des mêmes diagnostics (`../diagnostics.ts`).
 *
 * Positions du protocole : lignes et caractères à partir de 0, en unités
 * UTF-16 (le défaut du protocole, et celui des chaînes JavaScript).
 */
import { fileURLToPath, pathToFileURL } from 'node:url';
import paquet from '../../package.json';
import { formaterSource } from '../../../../src/outils/formatage.js';
import { codeDuMessage } from '../../../../src/analyse/codes.js';
import { creerLecteurEditeur, lireSurLeDisque, listerSurLeDisque, verifierAvec, versDiagnostics } from '../diagnostics.js';
import { lireProjet, type Lecteur } from '../langage/projet.js';
import { indexer, type Index } from '../langage/portees.js';
import { survoler } from '../langage/survol.js';
import { completerSource, type GenreProposition } from '../langage/completion.js';
import { definir, type Lieu } from '../langage/definition.js';
import { preparerRenommage, renommer, usages } from '../langage/references.js';
import { symbolesDuDocument, type GenreSymboleDocument, type SymboleDocument } from '../langage/symboles.js';
import { encoderJetons, jetonsSemantiques, MODIFICATEURS_JETONS, TYPES_JETONS } from '../langage/semantique.js';
import { markdownVersTexte } from './texte-brut.js';

interface Message {
  jsonrpc?: string;
  id?: number | string | null;
  method?: string;
  params?: any;
}

interface PositionLsp {
  line: number;
  character: number;
}

const ERREUR_METHODE_INCONNUE = -32601;
/** « RequestFailed » du protocole : la demande est comprise, mais elle ne peut pas être faite. */
const ERREUR_DEMANDE_REFUSEE = -32803;
const ERREUR_INTERNE = -32603;
const ERREUR_PARAMETRES = -32602;
const ERREUR_ARRET = -32600;

/** CompletionItemKind du protocole. */
const GENRES_COMPLETION: Record<GenreProposition, number> = {
  fonction: 2,
  motCle: 14,
  variable: 6,
  page: 9,
  composant: 7,
  route: 18,
  element: 5,
  valeur: 12,
  donnee: 22,
  champ: 10,
  evenement: 23,
  parametre: 6,
};

/** SymbolKind du protocole. */
const GENRES_SYMBOLE: Record<GenreSymboleDocument, number> = {
  programme: 2,
  page: 2,
  composant: 5,
  composantExterne: 5,
  serveur: 4,
  donnee: 23,
  champ: 8,
  route: 11,
  variable: 13,
  parametre: 26,
  fonction: 12,
  type: 23,
  methode: 6,
  role: 11,
};

const offsetDe = (texte: string, pos: PositionLsp): number => {
  let ligne = 0;
  let i = 0;
  while (ligne < pos.line && i < texte.length) {
    if (texte.charCodeAt(i++) === 10) ligne++;
  }
  return Math.min(texte.length, i + Math.max(0, pos.character));
};

const appliquerChangements = (source: string, changements: { range?: { start: PositionLsp; end: PositionLsp }; text: string }[]): string => {
  let resultat = source;
  for (const c of changements) {
    if (!c.range) {
      resultat = c.text.replace(/\r\n?/g, '\n');
    } else {
      const debut = offsetDe(resultat, c.range.start);
      const fin = offsetDe(resultat, c.range.end);
      resultat = resultat.slice(0, debut) + c.text.replace(/\r\n?/g, '\n') + resultat.slice(fin);
    }
  }
  return resultat;
};
const cheminDe = (uri: string): string | undefined => {
  try {
    return uri.startsWith('file:') ? fileURLToPath(uri) : undefined;
  } catch {
    return undefined;
  }
};

const plage = (ligne: number, debut: number, fin: number) => ({
  start: { line: ligne - 1, character: debut - 1 },
  end: { line: ligne - 1, character: fin - 1 },
});

export class ServeurLangage {
  /** Les documents ouverts, en fins de ligne « \n » (les positions LSP ne comptent pas les fins de ligne). */
  private readonly documents = new Map<string, string>();
  /** Les documents écrits en fins de ligne Windows (« \r\n ») : la mise en forme les leur rend. */
  private readonly finsWindows = new Set<string>();
  /**
   * Ce que le client accepte, lu dans « initialize ». Seul un client qui le
   * dit (Visual Studio) reçoit du texte brut au survol et des symboles à plat ;
   * sans indication, Markdown et arbre de symboles.
   */
  private survolEnTexte = false;
  private symbolesAPlat = false;
  private racinesEspace: string[] = [];

  private garder(uri: string, texte: string): void {
    if (texte.includes('\r\n')) this.finsWindows.add(uri);
    else this.finsWindows.delete(uri);
    this.documents.set(uri, texte.replace(/\r\n?/g, '\n'));
  }
  private arretDemande = false;

  /**
   * `envoyer` : écrit un message vers l'éditeur ; `lireDisque` : lit un
   * fichier utilisé qui n'est pas ouvert ; `quitter` : termine le processus.
   */
  constructor(
    private readonly envoyer: (message: unknown) => void,
    private readonly lireDisque: Lecteur = lireSurLeDisque,
    private readonly quitter: (code: number) => void = (code) => process.exit(code),
  ) {}

  /** Un fichier ouvert dans l'éditeur, par son chemin disque. */
  private readonly lireOuvert: Lecteur = (chemin) => {
    for (const [uri, texte] of this.documents) if (cheminDe(uri) === chemin) return texte;
    return undefined;
  };

  private lecteurPour(uri: string) {
    return creerLecteurEditeur(cheminDe(uri), {
      lireDisque: this.lireDisque,
      lister: listerSurLeDisque,
      lireOuvert: this.lireOuvert,
      racinesEspace: this.racinesEspace,
    });
  }

  recevoir(message: Message): void {
    const { id, method, params } = message;
    if (method === undefined) return; // une réponse de l'éditeur : rien n'est demandé de ce côté
    const demande = id !== undefined && id !== null;
    try {
      if (this.arretDemande && demande && method !== 'shutdown') {
        this.repondreErreur(id, ERREUR_ARRET, 'le serveur est en train de s’arrêter');
        return;
      }
      if (demande && method.startsWith('textDocument/')) {
        const recus = params as { textDocument?: { uri?: unknown }; position?: { line?: unknown; character?: unknown } } | null | undefined;
        if (!recus || typeof recus.textDocument?.uri !== 'string') {
          this.repondreErreur(id, ERREUR_PARAMETRES, 'paramètres invalides : il manque textDocument.uri');
          return;
        }
        // Une position qui n'est pas dans le document (ligne négative, au-delà de la fin) n'a rien à montrer.
        if (recus.position !== undefined) {
          const { line, character } = recus.position;
          const lignes = (this.documents.get(recus.textDocument.uri) ?? '').split('\n').length;
          if (!Number.isInteger(line) || !Number.isInteger(character) || (line as number) < 0 || (character as number) < 0 || (line as number) >= lignes) {
            this.envoyer({ jsonrpc: '2.0', id, result: null });
            return;
          }
        }
      }
      const resultat = this.traiter(method, params);
      if (demande) {
        if (resultat === INCONNUE) this.repondreErreur(id, ERREUR_METHODE_INCONNUE, `méthode inconnue : ${method}`);
        else this.envoyer({ jsonrpc: '2.0', id, result: resultat ?? null });
      }
    } catch (erreur) {
      // Un renommage refusé : l'éditeur montre la raison, ce n'est pas une panne.
      if (erreur instanceof Refus) {
        if (demande) this.repondreErreur(id, ERREUR_DEMANDE_REFUSEE, erreur.message.charAt(0).toUpperCase() + erreur.message.slice(1) + '.');
        return;
      }
      const detail = erreur instanceof Error ? erreur.message : String(erreur);
      if (demande) this.repondreErreur(id, ERREUR_INTERNE, `erreur interne du serveur Humalis, merci de la signaler : ${detail}`);
    }
  }

  private repondreErreur(id: Message['id'], code: number, message: string): void {
    this.envoyer({ jsonrpc: '2.0', id, error: { code, message } });
  }

  private traiter(method: string, params: any): unknown {
    switch (method) {
      case 'initialize': {
        const racines = new Set<string>();
        if (typeof params?.rootUri === 'string') {
          const r = cheminDe(params.rootUri);
          if (r) racines.add(r);
        }
        if (typeof params?.rootPath === 'string' && params.rootPath) racines.add(params.rootPath);
        if (Array.isArray(params?.workspaceFolders)) {
          for (const dossier of params.workspaceFolders) {
            if (typeof dossier?.uri === 'string') {
              const r = cheminDe(dossier.uri);
              if (r) racines.add(r);
            }
          }
        }
        this.racinesEspace = [...racines];
        const capacites = params?.capabilities?.textDocument;
        const formats: unknown = capacites?.hover?.contentFormat;
        this.survolEnTexte = Array.isArray(formats) && formats.length > 0 && !formats.includes('markdown');
        this.symbolesAPlat = capacites?.documentSymbol !== undefined && capacites.documentSymbol.hierarchicalDocumentSymbolSupport !== true;
        return {
          capabilities: {
            textDocumentSync: 2,
            hoverProvider: true,
            definitionProvider: true,
            referencesProvider: true,
            renameProvider: { prepareProvider: true },
            documentSymbolProvider: true,
            documentFormattingProvider: true,
            completionProvider: { triggerCharacters: ['"', '.'] },
            semanticTokensProvider: {
              legend: { tokenTypes: [...TYPES_JETONS], tokenModifiers: [...MODIFICATEURS_JETONS] },
              full: true,
            },
          },
          serverInfo: { name: 'humalis', version: paquet.version },
        };
      }
      case 'initialized':
      case '$/cancelRequest':
      case '$/setTrace':
      case 'workspace/didChangeConfiguration':
        return undefined;
      case 'shutdown':
        this.arretDemande = true;
        return null;
      case 'exit':
        this.quitter(this.arretDemande ? 0 : 1);
        return undefined;
      case 'textDocument/didOpen':
        this.garder(params.textDocument.uri, params.textDocument.text);
        this.publier(params.textDocument.uri);
        return undefined;
      case 'textDocument/didChange': {
        const changements = params.contentChanges as { range?: { start: PositionLsp; end: PositionLsp }; text: string }[];
        if (changements.length > 0) {
          const actuel = this.documents.get(params.textDocument.uri) ?? '';
          this.garder(params.textDocument.uri, appliquerChangements(actuel, changements));
        }
        this.publier(params.textDocument.uri);
        return undefined;
      }
      case 'textDocument/didSave':
        return undefined;
      case 'textDocument/didClose':
        this.documents.delete(params.textDocument.uri);
        this.finsWindows.delete(params.textDocument.uri);
        this.envoyer({ jsonrpc: '2.0', method: 'textDocument/publishDiagnostics', params: { uri: params.textDocument.uri, diagnostics: [] } });
        return undefined;
      case 'textDocument/hover':
        return this.survol(params.textDocument.uri, params.position);
      case 'textDocument/formatting': {
        const source = this.documents.get(params.textDocument.uri);
        if (source === undefined) return [];
        try {
          const resultat = formaterSource(source);
          if (resultat === source) return [];
          const lignes = source.split('\n');
          const texte = this.finsWindows.has(params.textDocument.uri) ? resultat.replace(/\n/g, '\r\n') : resultat;
          return [{ range: { start: { line: 0, character: 0 }, end: { line: lignes.length - 1, character: lignes.at(-1)!.length } }, newText: texte }];
        } catch { return []; }
      }
      case 'textDocument/completion':
        return this.completion(params.textDocument.uri, params.position);
      case 'textDocument/definition':
        return this.definition(params.textDocument.uri, params.position);
      case 'textDocument/references': {
        const index = this.index(params.textDocument.uri);
        const trouves = index && usages(index, params.position.line + 1, params.position.character + 1, { sansDeclaration: params.context?.includeDeclaration === false });
        return trouves ? trouves.lieux.map((l) => this.lieu(params.textDocument.uri, l)) : [];
      }
      case 'textDocument/prepareRename': {
        const index = this.index(params.textDocument.uri);
        if (!index) return null;
        const pret = preparerRenommage(index, params.position.line + 1, params.position.character + 1);
        if ('refus' in pret) throw new Refus(pret.refus);
        return { range: plage(pret.lieu.ligne, pret.lieu.colonne, pret.lieu.fin), placeholder: pret.symbole.nom };
      }
      case 'textDocument/rename': {
        const index = this.index(params.textDocument.uri);
        if (!index) return null;
        if (typeof params.newName !== 'string') throw new Refus('il manque le nouveau nom');
        const resultat = renommer(index, params.position.line + 1, params.position.character + 1, params.newName);
        if ('refus' in resultat) throw new Refus(resultat.refus);
        // Chaque fichier du projet reçoit ses changements : rien n'est renommé à moitié.
        const changes: Record<string, unknown[]> = {};
        for (const l of resultat.lieux) {
          const { uri, range } = this.lieu(params.textDocument.uri, l);
          (changes[uri] ??= []).push({ range, newText: params.newName });
        }
        return { changes };
      }
      case 'textDocument/documentSymbol':
        return this.symboles(params.textDocument.uri);
      case 'textDocument/semanticTokens/full':
        return this.semantique(params.textDocument.uri);
      default:
        return INCONNUE;
    }
  }

  private index(uri: string): Index | undefined {
    const texte = this.documents.get(uri);
    if (texte === undefined) return undefined;
    const ctx = this.lecteurPour(uri);
    return indexer(lireProjet(texte, cheminDe(uri), ctx.lire, [], ctx.lister));
  }

  private publier(uri: string): void {
    const texte = this.documents.get(uri) ?? '';
    const lignes = texte.split('\n');
    const verifier = verifierAvec(this.lireDisque, listerSurLeDisque, {
      lireOuvert: this.lireOuvert,
      racinesEspace: () => this.racinesEspace,
    });
    const diagnostics = versDiagnostics(texte, verifier, cheminDe(uri)).map((d) => {
      const index = Math.max(0, Math.min(d.ligne - 1, lignes.length - 1));
      const ligne = lignes[index] ?? '';
      const debut = d.colonne !== undefined ? Math.min(d.colonne - 1, ligne.length) : ligne.length - ligne.trimStart().length;
      // Le code stable du message (« HUM-0142 »), comme « humalis verifier --json » : un outil ou un agent s'y retrouve.
      const code = codeDuMessage(d.message);
      return {
        range: { start: { line: index, character: debut }, end: { line: index, character: ligne.length } },
        severity: d.gravite === 'erreur' ? 1 : 2,
        source: 'Humalis',
        ...(code ? { code } : {}),
        message: d.message,
      };
    });
    this.envoyer({ jsonrpc: '2.0', method: 'textDocument/publishDiagnostics', params: { uri, diagnostics } });
  }

  private survol(uri: string, position: PositionLsp) {
    const index = this.index(uri);
    const s = index && survoler(index, position.line + 1, position.character + 1);
    if (!s) return null;
    const contents = this.survolEnTexte ? { kind: 'plaintext', value: markdownVersTexte(s.markdown) } : { kind: 'markdown', value: s.markdown };
    return { contents, range: plage(s.plage.ligne, s.plage.colonne, s.plage.fin) };
  }

  private completion(uri: string, position: PositionLsp) {
    const texte = this.documents.get(uri);
    if (texte === undefined) return null;
    const ctx = this.lecteurPour(uri);
    const { debut, propositions } = completerSource(texte, position.line + 1, position.character + 1, cheminDe(uri), ctx.lire, ctx.lister);
    const range = plage(position.line + 1, debut, position.character + 1);
    return {
      isIncomplete: false,
      items: propositions.map((p) => ({
        label: p.libelle,
        kind: GENRES_COMPLETION[p.genre],
        ...(p.detail ? { detail: p.detail } : {}),
        ...(p.documentation ? { documentation: { kind: 'markdown', value: p.documentation } } : {}),
        ...(p.filtre ? { filterText: p.filtre } : {}),
        insertTextFormat: p.extrait ? 2 : 1,
        textEdit: { range, newText: p.insertion ?? p.libelle },
      })),
    };
  }

  private lieu(uri: string, lieu: Lieu) {
    return {
      uri: lieu.fichier !== undefined ? pathToFileURL(lieu.fichier).href : uri,
      range: plage(lieu.ligne, lieu.colonne, lieu.fin),
    };
  }

  private definition(uri: string, position: PositionLsp) {
    const index = this.index(uri);
    const lieu = index && definir(index, position.line + 1, position.character + 1);
    return lieu ? this.lieu(uri, lieu) : null;
  }

  private symboles(uri: string) {
    const index = this.index(uri);
    if (!index) return null;
    const vers = (s: SymboleDocument): unknown => ({
      name: s.nom,
      kind: GENRES_SYMBOLE[s.genre],
      range: { start: { line: s.debut - 1, character: 0 }, end: { line: s.fin - 1, character: s.finColonne - 1 } },
      selectionRange: plage(s.selection.ligne, s.selection.colonne, s.selection.fin),
      children: s.enfants.map(vers),
    });
    if (!this.symbolesAPlat) return symbolesDuDocument(index).map(vers);
    // Liste à plat (SymbolInformation), chaque symbole avec le nom de son parent.
    const plats: unknown[] = [];
    const aplatir = (s: SymboleDocument, parent?: string): void => {
      plats.push({
        name: s.nom,
        kind: GENRES_SYMBOLE[s.genre],
        location: { uri, range: { start: { line: s.debut - 1, character: 0 }, end: { line: s.fin - 1, character: s.finColonne - 1 } } },
        ...(parent !== undefined ? { containerName: parent } : {}),
      });
      for (const e of s.enfants) aplatir(e, s.nom);
    };
    for (const s of symbolesDuDocument(index)) aplatir(s);
    return plats;
  }

  private semantique(uri: string) {
    const index = this.index(uri);
    return index ? { data: encoderJetons(jetonsSemantiques(index)) } : null;
  }
}

/** Marque une méthode que le serveur ne connaît pas. */
const INCONNUE = Symbol('méthode inconnue');

/** Une demande comprise mais refusée, avec sa raison en clair (un renommage qui casserait le programme). */
class Refus extends Error {}
