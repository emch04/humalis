import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CONNEXIONS_SWIFT } from '../src/cibles/apple/systeme.js';

/**
 * Au retour de Google, macOS appelle la fonction de fin depuis un fil secondaire. Écrite dans une classe du fil principal, elle en
 * héritait : Swift 6 arrêtait l'application juste avant l'ouverture de la session. Le vrai code est joué ici avec une fausse
 * session du système, qui répond comme macOS.
 */
const debut = CONNEXIONS_SWIFT.indexOf('let reponse: URL = try await withCheckedThrowingContinuation');
const bloc = CONNEXIONS_SWIFT.slice(debut, CONNEXIONS_SWIFT.indexOf('let lus = URLComponents(url: reponse', debut));

const ENTETE = `#import <Foundation/Foundation.h>
typedef void (^RetourSession)(NSURL *_Nullable url, NSError *_Nullable erreur);
@interface ASWebAuthenticationSession : NSObject
@property (nonatomic, weak, nullable) id presentationContextProvider;
- (nonnull instancetype)initWithURL:(nonnull NSURL *)url callbackURLScheme:(nullable NSString *)schema completionHandler:(nonnull RetourSession)fin;
- (BOOL)start;
@end
`;
const CORPS = `#import "Session.h"
@implementation ASWebAuthenticationSession { RetourSession _fin; }
- (instancetype)initWithURL:(NSURL *)url callbackURLScheme:(NSString *)schema completionHandler:(RetourSession)fin { self = [super init]; _fin = [fin copy]; return self; }
- (BOOL)start {
  RetourSession fin = _fin; BOOL refus = NSProcessInfo.processInfo.arguments.count > 1;
  dispatch_async(dispatch_get_global_queue(0, 0), ^{ if (refus) fin(nil, [NSError errorWithDomain:@"essai" code:1 userInfo:nil]); else fin([NSURL URLWithString:@"essai:/retour"], nil); });
  return YES;
}
@end
`;
const PROGRAMME = `import Foundation
import Session
struct ASWebAuthenticationSessionError: Error { enum Code { case canceledLogin }; let code: Code }
enum ErreurHumalis: Error { case refus(String) }
@MainActor final class Connexion {
    func jeton(url: URL, schema: String) async throws -> URL {
        ${bloc}
        return reponse
    }
}
@main struct Essai {
    @MainActor static func main() async {
        do { print("revenu", try await Connexion().jeton(url: URL(string: "essai:/")!, schema: "essai")) } catch { print("refus") }
    }
}
`;

describe('la connexion avec Google sur Mac', () => {
  it.skipIf(process.platform !== 'darwin' || spawnSync('swiftc', ['--version']).status !== 0)('le retour du système depuis un autre fil n’arrête pas l’application', () => {
    expect(debut).toBeGreaterThan(0);
    const d = mkdtempSync(join(tmpdir(), 'humalis-google-fil-'));
    try {
      mkdirSync(join(d, 'Session'));
      writeFileSync(join(d, 'Session/Session.h'), ENTETE);
      writeFileSync(join(d, 'Session/Session.m'), CORPS);
      writeFileSync(join(d, 'Session/module.modulemap'), 'module Session { header "Session.h" export * }\n');
      writeFileSync(join(d, 'essai.swift'), PROGRAMME);
      const lancer = (c: string, a: string[]) => spawnSync(c, a, { cwd: d, encoding: 'utf8', timeout: 100_000 });
      const objet = lancer('clang', ['-fobjc-arc', '-c', 'Session/Session.m', '-o', 'session.o']);
      expect(objet.stderr).toBe('');
      const swift = lancer('swiftc', ['-swift-version', '6', '-parse-as-library', '-I', 'Session', '-module-cache-path', join(d, 'mc'), 'essai.swift', 'session.o', '-o', 'essai']);
      expect(swift.status, swift.stderr).toBe(0);
      expect(lancer('./essai', []).stdout.trim()).toBe('revenu essai:/retour');
      expect(lancer('./essai', ['refus']).stdout.trim()).toBe('refus');
    } finally {
      rmSync(d, { recursive: true, force: true });
    }
  }, 120_000);
});
