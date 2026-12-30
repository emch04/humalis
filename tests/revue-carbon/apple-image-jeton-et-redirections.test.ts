import { execFile, execFileSync } from 'node:child_process';
import { createServer, type Server } from 'node:http';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const execFileAsync = promisify(execFile);
import { compiler } from '../../src/compilateur.js';
import { pourLaCible } from '../../src/ri/plateforme.js';
import { genererProjetApple } from '../../src/cibles/apple/projet.js';

const PNG_1X1 = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  'base64',
);

const SOURCE = `site :
    adresse "https://vitrine.tiers.test"

serveur "api" :
    donnee photo :
        titre : texte

page "accueil" :
    si utilisateur est connecte :
        image "/api/photos/1/fichier" avec description "Photo privée"
`;

function trouverContenant(fichiers: Map<string, string | Uint8Array>, motif: string): string {
  for (const v of fichiers.values()) {
    if (typeof v === 'string' && v.includes(motif)) return v;
  }
  throw new Error(`Fichier produit contenant « ${motif} » introuvable`);
}

describe('C13 — Protection du jeton Bearer dans ImageHumalis et RedirectionsSuresHumalis sur Apple', () => {
  let serveurApi: Server;
  let serveurTiers: Server;
  let portApi = 0;
  let portTiers = 0;
  const recusApi: { url: string; auth: string }[] = [];
  const recusTiers: { url: string; auth: string }[] = [];

  beforeAll(async () => {
    serveurTiers = createServer((req, res) => {
      recusTiers.push({ url: req.url ?? '', auth: String(req.headers.authorization ?? '') });
      res.writeHead(200, { 'Content-Type': 'image/png' });
      res.end(PNG_1X1);
    });
    await new Promise<void>((r) => serveurTiers.listen(0, '127.0.0.1', () => r()));
    portTiers = (serveurTiers.address() as { port: number }).port;

    serveurApi = createServer((req, res) => {
      recusApi.push({ url: req.url ?? '', auth: String(req.headers.authorization ?? '') });
      if (req.url === '/api/photos/1/fichier') {
        if (req.headers.authorization !== 'Bearer jeton-secret-alice') {
          res.writeHead(401).end('non autorise');
          return;
        }
        res.writeHead(200, { 'Content-Type': 'image/png' });
        res.end(PNG_1X1);
        return;
      }
      if (req.url === '/api/photos/redirection-autre-port') {
        res.writeHead(302, { Location: `http://127.0.0.1:${portTiers}/image-tiers.png` });
        res.end();
        return;
      }
      if (req.url === '/logo-du-site.png') {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end('<!doctype html><title>Accueil</title>');
        return;
      }
      res.writeHead(404).end('absent');
    });
    await new Promise<void>((r) => serveurApi.listen(0, '127.0.0.1', () => r()));
    portApi = (serveurApi.address() as { port: number }).port;
  });

  afterAll(async () => {
    await new Promise<void>((r) => serveurApi.close(() => r()));
    await new Promise<void>((r) => serveurTiers.close(() => r()));
  });

  it('ne divulgue jamais le jeton Bearer à Configuration.adresseDuSite ni lors d’une redirection vers un autre port/origine (exécution Swift réelle)', async () => {
    recusApi.length = 0;
    recusTiers.length = 0;

    const { application, diagnostics } = compiler(SOURCE, 'essai.humalis');
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const { fichiers } = genererProjetApple(pourLaCible(application!, 'apple'), {
      nom: 'essai',
      source: 'essai.humalis',
      serveur: `http://127.0.0.1:${portApi}`,
    } as never);

    const valeursSwift = trouverContenant(fichiers, 'final class ReponseBorneeHumalis:');
    const systemeSwift = trouverContenant(fichiers, 'class RedirectionsSuresHumalis:');
    const elementsSwift = trouverContenant(fichiers, 'struct ImageHumalis: View');

    // Extraire ReponseBorneeHumalis et RedirectionsSuresHumalis.
    const idxReponse = valeursSwift.indexOf('final class ReponseBorneeHumalis:');
    expect(idxReponse).toBeGreaterThan(0);
    const codeReponseBornee = valeursSwift.slice(idxReponse, valeursSwift.indexOf('\n}\n', idxReponse) + 3);

    const idxRedir = systemeSwift.indexOf('private class RedirectionsSuresHumalis:');
    expect(idxRedir).toBeGreaterThan(0);
    const codeRedir = systemeSwift
      .slice(idxRedir, systemeSwift.indexOf('struct LignesBorneesHumalis:', idxRedir))
      .replace('private class RedirectionsSuresHumalis:', 'final class RedirectionsSuresHumalis:');

    // Extraire le bloc de chargement HTTP d'ImageHumalis (ou sa fonction dédiée si présente).
    const aFonctionImage = elementsSwift.includes('func chargerImageDistanteHumalis(');
    const codeImage = aFonctionImage
      ? elementsSwift.slice(
          elementsSwift.indexOf('func memeServeurPourJetonHumalis('),
          elementsSwift.indexOf('// FIN_CHARGEMENT_IMAGE_HUMALIS'),
        )
      : `
func chargerImageDistanteHumalis(_ adresse: String) async -> Data? {
    if let url = URL(string: adresse.hasPrefix("/") ? (Configuration.adresseDuSite.isEmpty ? Configuration.serveur : Configuration.adresseDuSite) + adresse : adresse) {
        var demande = URLRequest(url: url)
        if adresse.hasPrefix("/"), let jeton = Coffre.lire("humalis.jeton").flatMap({ String(data: $0, encoding: .utf8) }) {
            demande.setValue("Bearer \\(jeton)", forHTTPHeaderField: "Authorization")
            demande.setValue("1", forHTTPHeaderField: "x-humalis-mobile")
        }
        return try? await ReponseBorneeHumalis.lire(demande).0
    }
    return nil
}
`;

    const dir = mkdtempSync(join(tmpdir(), 'humalis-c13-swift-'));
    try {
      const mainSwift = `
import Foundation

enum Configuration {
    static let serveur = "http://127.0.0.1:${portApi}"
    static let adresseDuSite = "http://127.0.0.1:${portTiers}"
}

enum Coffre {
    static func lire(_ cle: String) -> Data? {
        cle == "humalis.jeton" ? Data("jeton-secret-alice".utf8) : nil
    }
}

enum ErreurHumalis: Error { case refus(String) }
${codeReponseBornee}
${codeRedir}
${codeImage}

@main
struct EssaiC13 {
    static func main() async throws {
        // 1. Image privée sur le serveur API alors que adresseDuSite pointe vers un autre hôte/port.
        let privee = await chargerImageDistanteHumalis("/api/photos/1/fichier")
        // 2. Image du site vitrine absente de l'API (repli vers adresseDuSite, sans jeton).
        let vitrine = await chargerImageDistanteHumalis("/banniere-publique.png")
        // 2 bis. Le serveur répond sa page d'accueil à toute adresse inconnue : l'image vient du site.
        let logo = await chargerImageDistanteHumalis("/logo-du-site.png")
        // 3. Redirection 302 depuis l'API authentifiée vers un autre port du même hôte.
        let redirigee = await chargerImageDistanteHumalis("/api/photos/redirection-autre-port")

        // 4. Contrôle direct de RedirectionsSuresHumalis sur une requête HTTPS authentifiée redirigée vers un autre port du même hôte.
        let delegue = RedirectionsSuresHumalis()
        let session = URLSession(configuration: .ephemeral, delegate: delegue, delegateQueue: nil)
        defer { session.invalidateAndCancel() }
        var reqHttps = URLRequest(url: URL(string: "https://api.exemple.test:8443/secret")!)
        reqHttps.setValue("Bearer jeton-secret-alice", forHTTPHeaderField: "Authorization")
        let tacheFactice = session.dataTask(with: reqHttps)
        defer { tacheFactice.cancel() }
        let rep302 = HTTPURLResponse(url: reqHttps.url!, statusCode: 302, httpVersion: nil, headerFields: nil)!
        var versAutrePort = URLRequest(url: URL(string: "https://api.exemple.test:9443/ailleurs")!)
        versAutrePort.setValue("Bearer jeton-secret-alice", forHTTPHeaderField: "Authorization")
        let redirHttpsAutrePort: URLRequest? = await withCheckedContinuation { suite in
            delegue.urlSession(session, task: tacheFactice, willPerformHTTPRedirection: rep302, newRequest: versAutrePort) { suite.resume(returning: $0) }
        }
        let fuiteRedirHttps = (redirHttpsAutrePort?.value(forHTTPHeaderField: "Authorization") ?? "") != ""

        print("OCTETS|\\(privee?.count ?? -1)|\\(vitrine?.count ?? -1)|\\(redirigee?.count ?? -1)|\\(logo?.count ?? -1)|FUITE_HTTPS:\\(fuiteRedirHttps)")
    }
}
`;
      const srcPath = join(dir, 'main.swift');
      const binPath = join(dir, 'essai');
      writeFileSync(srcPath, mainSwift);
      execFileSync('swiftc', ['-parse-as-library', srcPath, '-o', binPath]);
      const { stdout } = await execFileAsync(binPath, []);
      const sortie = stdout.trim();

      // Aucune requête reçue par serveurTiers ne doit jamais porter le jeton Bearer !
      expect(recusTiers.filter((r) => r.auth !== '')).toEqual([]);
      // Et l'image privée de l'API ainsi que la bannière publique ont bien été chargées, sans fuite HTTPS inter-ports.
      expect(sortie).toBe(`OCTETS|${PNG_1X1.length}|${PNG_1X1.length}|${PNG_1X1.length}|${PNG_1X1.length}|FUITE_HTTPS:false`);
      expect(recusApi.some((r) => r.url === '/api/photos/1/fichier' && r.auth === 'Bearer jeton-secret-alice')).toBe(true);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
