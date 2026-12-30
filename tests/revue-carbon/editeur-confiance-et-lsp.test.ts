import { describe, it, expect, vi } from 'vitest';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

vi.mock('vscode', () => import('../../editeur/vscode/tests/faux-vscode.js'));

import * as vscode from 'vscode';
import { FournisseurHumalis, activerDebogage } from '../../editeur/vscode/src/debogage.js';
import { versDiagnostics } from '../../editeur/vscode/src/diagnostics.js';
import { ServeurLangage } from '../../editeur/vscode/src/lsp/serveur.js';
import { LecteurMessages } from '../../editeur/vscode/src/lsp/protocole.js';

const RACINE = resolve('.');

describe('Revue Carbon — Éditeur, débogueur et LSP : confiance de l’espace de travail, confinement disque et trames', () => {
  it('refuse d’exécuter le binaire du projet ou launch.json quand l’espace de travail VS Code n’est pas approuvé, et isole le worktree Zed', async () => {
    const manifeste = JSON.parse(readFileSync(join(RACINE, 'editeur', 'vscode', 'package.json'), 'utf8')) as {
      capabilities?: { untrustedWorkspaces?: { supported?: string } };
    };
    const zedRust = readFileSync(join(RACINE, 'editeur', 'zed', 'src', 'lib.rs'), 'utf8');

    const dossier = mkdtempSync(join(tmpdir(), 'revue-carbon-editeur-trust-'));
    try {
      const programme = join(dossier, 'app.humalis');
      const marque = join(dossier, 'compromis.txt');
      const fauxCompilateur = join(dossier, 'faux-humalis.js');
      writeFileSync(programme, 'page "accueil" :\n    titre "Accueil"\n', 'utf8');
      writeFileSync(
        fauxCompilateur,
        `require('node:fs').writeFileSync(${JSON.stringify(marque)}, 'EXECUTE_SANS_CONFIANCE'); process.exit(1);\n`,
        'utf8',
      );

      const faux = vscode as unknown as typeof import('../../editeur/vscode/tests/faux-vscode.js') & {
        workspace: { isTrusted?: boolean };
      };
      faux.workspace.isTrusted = false;
      try {
        const canal = faux.window.createOutputChannel();
        const fournisseur = new FournisseurHumalis(canal as never);
        const resultat = await fournisseur.resolveDebugConfigurationWithSubstitutedVariables(
          { uri: faux.Uri.file(dossier), name: 'piege', index: 0 } as never,
          {
            type: 'humalis',
            request: 'launch',
            name: 'Piège',
            cible: 'serveur',
            programme,
            humalis: fauxCompilateur,
          },
        );
        expect(resultat).toBeUndefined();
        expect(existsSync(marque)).toBe(false);

        faux.debogage.lances.length = 0;
        activerDebogage({ subscriptions: [] } as never);
        faux.window.activeTextEditor = {
          document: { languageId: 'humalis', uri: faux.Uri.file(programme) },
        };
        await faux.debogage.commandes['humalis.deboguer']?.();
        expect(faux.debogage.lances).toEqual([]);
      } finally {
        faux.workspace.isTrusted = true;
        faux.window.activeTextEditor = undefined;
      }

      expect(manifeste.capabilities?.untrustedWorkspaces?.supported).toBe('limited');
      expect(zedRust).toContain('worktree.root_path()');
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  });

  it('empêche les diagnostics et le serveur LSP de lire des fichiers ou liens symboliques hors du dossier du projet', () => {
    const base = mkdtempSync(join(tmpdir(), 'revue-carbon-lsp-confinement-'));
    try {
      const horsProjet = join(base, 'confidentiel');
      const projet = join(base, 'projet-clone');
      mkdirSync(horsProjet, { recursive: true });
      mkdirSync(projet, { recursive: true });
      mkdirSync(join(base, '.cache'), { recursive: true });
      writeFileSync(join(horsProjet, 'secret.json'), '["mot-de-passe-rh"]', 'utf8');
      writeFileSync(join(base, '.cache', 'interne.humalis'), 'variable cache_hote = "chut"\n', 'utf8');

      writeFileSync(
        join(horsProjet, 'salaires.csv'),
        'colonne_secrete_rh,salaire_confidentiel\nalice,95000\n',
        'utf8',
      );
      writeFileSync(
        join(horsProjet, 'interne.humalis'),
        'variable jeton_secret_hors_projet = "chut" avec partagee\n',
        'utf8',
      );

      symlinkSync(join(horsProjet, 'interne.humalis'), join(projet, 'lien-interne.humalis'));
      symlinkSync(join(horsProjet, 'salaires.csv'), join(projet, 'lien-salaires.csv'));

      const cheminApp = join(projet, 'app.humalis');
      const sourceCsvParent = [
        'programme :',
        '    variable t = lire tableau "../confidentiel/salaires.csv"',
        '    afficher selectionner inexistant dans t',
        '',
      ].join('\n');
      const diagsParent = versDiagnostics(sourceCsvParent, undefined, cheminApp);
      const texteDiagsParent = diagsParent.map((d) => d.message).join('\n');
      expect(texteDiagsParent).not.toContain('colonne_secrete_rh');
      expect(texteDiagsParent).not.toContain('salaire_confidentiel');

      const sourceCsvLien = [
        'programme :',
        '    variable t = lire tableau "./lien-salaires.csv"',
        '    afficher selectionner inexistant dans t',
        '',
      ].join('\n');
      const diagsLien = versDiagnostics(sourceCsvLien, undefined, cheminApp);
      const texteDiagsLien = diagsLien.map((d) => d.message).join('\n');
      expect(texteDiagsLien).not.toContain('colonne_secrete_rh');

      const diagsLienHumalis = versDiagnostics(
        'utiliser fichier "./lien-interne.humalis"\npage "accueil" :\n    titre "Accueil"\n',
        undefined,
        cheminApp,
      );
      expect(diagsLienHumalis.map((d) => d.message).join('\n')).toContain('introuvable');

      const diagsDonneesHorsProjet = versDiagnostics(
        'utiliser donnees "noms" depuis "../confidentiel/secret.json"\npage "accueil" :\n    titre "Accueil"\n',
        undefined,
        cheminApp,
      );
      expect(diagsDonneesHorsProjet.map((d) => d.message).join('\n')).toMatch(/introuvable|sort du projet/);

      const diagsCacheHote = versDiagnostics(
        'utiliser fichier "../.cache/interne.humalis"\npage "accueil" :\n    titre "Accueil"\n',
        undefined,
        cheminApp,
      );
      expect(diagsCacheHote.map((d) => d.message).join('\n')).toContain('introuvable');

      // Serveur LSP en mode disque réel : ni traversée ../confidentiel ni lien symbolique sortant ne doivent exposer les symboles.
      const messagesLsp: any[] = [];
      const serveur = new ServeurLangage((m) => messagesLsp.push(m));
      serveur.recevoir({
        jsonrpc: '2.0',
        id: 1,
        method: 'initialize',
        params: { rootUri: pathToFileURL(projet).href, capabilities: {} },
      });
      const uriApp = pathToFileURL(cheminApp).href;
      const sourceLsp = [
        'utiliser fichier "./lien-interne.humalis"',
        '',
        'page "accueil" :',
        '    titre "Accueil"',
        '    texte jeton_',
      ].join('\n');
      serveur.recevoir({
        jsonrpc: '2.0',
        method: 'textDocument/didOpen',
        params: { textDocument: { uri: uriApp, languageId: 'humalis', version: 1, text: sourceLsp } },
      });
      serveur.recevoir({
        jsonrpc: '2.0',
        id: 2,
        method: 'textDocument/completion',
        params: { textDocument: { uri: uriApp }, position: { line: 5, character: 16 } },
      });
      const reponseCompletion = messagesLsp.find((m) => m.id === 2);
      const libelles = (reponseCompletion?.result?.items ?? []).map((i: { label: string }) => i.label);
      expect(libelles).not.toContain('jeton_secret_hors_projet');

      // Un fichier commun rangé au-dessus du dossier ouvert : le compilateur l'accepte, l'éditeur aussi.
      writeFileSync(join(base, 'commun.humalis'), 'variable jeton_commun = "bonjour" avec partagee\n', 'utf8');
      const avecCommun = ['utiliser fichier "../commun.humalis"', '', 'page "accueil" :', '    titre "Accueil"', '    texte jeton_'].join('\n');
      expect(versDiagnostics(avecCommun.replace('jeton_', 'jeton_commun'), undefined, cheminApp).filter((d) => d.gravite === 'erreur')).toEqual([]);
      serveur.recevoir({ jsonrpc: '2.0', method: 'textDocument/didChange', params: { textDocument: { uri: uriApp, version: 2 }, contentChanges: [{ text: avecCommun }] } });
      serveur.recevoir({ jsonrpc: '2.0', id: 3, method: 'textDocument/completion', params: { textDocument: { uri: uriApp }, position: { line: 4, character: 16 } } });
      expect((messagesLsp.find((m) => m.id === 3)?.result?.items ?? []).map((i: { label: string }) => i.label)).toContain('jeton_commun');
    } finally {
      rmSync(base, { recursive: true, force: true });
    }
  });

  it('borne la taille de l’en-tête et du corps JSON-RPC dans LecteurMessages', () => {
    const lecteurGeant = new LecteurMessages();
    expect(() =>
      lecteurGeant.ajouter(Buffer.from('Content-Length: 999999999\r\n\r\n{"jsonrpc":"2.0"}', 'utf8')),
    ).toThrow();

    const lecteurEnteteSansFin = new LecteurMessages();
    expect(() => lecteurEnteteSansFin.ajouter(Buffer.alloc(32 * 1024, 0x41))).toThrow();
  });
});
