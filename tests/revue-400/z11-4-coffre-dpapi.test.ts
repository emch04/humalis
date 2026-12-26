/**
 * Revue 4.0.0, zone 11 (cible Windows), piste 4 : le coffre (session, jeton de renouvellement, `memorisee en secret`),
 * chiffré par DPAPI (`CryptProtectData`, crypt32.dll).
 *
 * Lecture du code produit, sur cette machine (DPAPI n'existe que sous Windows) :
 * - portée de la personne connectée : jamais `CRYPTPROTECT_LOCAL_MACHINE` (0x4), qui laisserait tout compte de
 *   l'ordinateur déchiffrer ; jamais de fenêtre (`CRYPTPROTECT_UI_FORBIDDEN`, 0x1) ;
 * - depuis la zone 11, chaque valeur est liée à l'application et à sa clé (entropie) : une autre application de la
 *   même personne qui appelle CryptUnprotectData, ou un fichier recopié sous une autre clé, ne se relit pas ; un
 *   coffre écrit avant est relu une fois puis réécrit lié.
 *
 * Ce que DPAPI fait vraiment (un autre compte, SYSTEM, ne relit pas ; un fichier recopié sous une autre clé non plus ;
 * un octet changé non plus) se prouve dans la séance Windows (LISEZMOI-SEANCE.txt, partie 4).
 */
import { describe, expect, it } from 'vitest';
import { SYSTEME_CS } from '../../src/cibles/windows/bibliotheque/systeme.js';

const coffre = SYSTEME_CS.slice(SYSTEME_CS.indexOf('public static class Coffre'));

describe('revue 4.0.0, Z11-4 — le coffre DPAPI (lecture du code produit)', () => {
  it('portée de la personne connectée, sans fenêtre : seul CRYPTPROTECT_UI_FORBIDDEN est passé', () => {
    expect(coffre).toContain('private const int SansFenetre = 0x1;');
    for (const appel of coffre.match(/Crypt(?:Un)?ProtectData\(ref entree[^;]*;/g)!) {
      expect(appel).toContain('SansFenetre, ref sortie');
      expect(appel).not.toMatch(/0x4|LocalMachine|LOCAL_MACHINE/);
    }
  });

  it('les fichiers du coffre sont dans le profil de la personne (%LOCALAPPDATA%), nommés par l\'empreinte de la clé', () => {
    expect(SYSTEME_CS).toContain('Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), Configuration.Identifiant');
    expect(coffre).toContain('var dossier = Path.Combine(Memoire.Dossier, "coffre");');
    expect(coffre).toContain('Convert.ToHexString(System.Security.Cryptography.SHA256.HashData(Encoding.UTF8.GetBytes(cle)))');
  });

  it('chaque valeur est liée à l\'application et à sa clé (entropie), à l\'écriture comme à la lecture', () => {
    expect(coffre).toContain('Encoding.UTF8.GetBytes("humalis-coffre\\n" + Configuration.Identifiant + "\\n" + cle)');
    expect(coffre).toContain('Transformer(Encoding.UTF8.GetBytes(valeur), true, Entropie(cle))');
    expect(coffre).toContain('var clair = Transformer(octets, false, Entropie(cle));');
    expect(coffre).toMatch(/CryptProtectData\(ref entree, null, blobEntropie,/);
    expect(coffre).toMatch(/CryptUnprotectData\(ref entree, IntPtr\.Zero, blobEntropie,/);
  });

  it('un coffre écrit avant la zone 11 est relu une fois, puis réécrit lié', () => {
    expect(coffre).toMatch(/if \(clair is null && Transformer\(octets, false\) is \{ \} ancien\)\s*\{[^}]*Transformer\(ancien, true, Entropie\(cle\)\) is \{ \} lie\) Memoire\.Remplacer\(chemin, lie, sur: true\);/);
  });

  it('la mémoire native de l\'entropie est libérée', () => {
    expect(coffre).toContain('if (octetsEntropie != IntPtr.Zero) Marshal.FreeHGlobal(octetsEntropie);');
    expect(coffre).toContain('if (blobEntropie != IntPtr.Zero) Marshal.FreeHGlobal(blobEntropie);');
  });
});
