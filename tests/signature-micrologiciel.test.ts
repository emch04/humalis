import { describe, it, expect } from 'vitest';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { creerClesDeSignature, signerMicrologiciel, verifierMicrologiciel, pointPublic } from '../src/embarque/signature.js';
import { dossierDEssai } from './aide-installation.js';

// La mise à jour à distance (« mettre a jour depuis … signee par … ») : la carte télécharge le micrologiciel suivi de sa
// signature (64 octets, r puis s, ECDSA P-256 sur SHA-256) et la vérifie avec la clé publique écrite dans le fichier.
// Ici : les clés, la signature, et la lecture de la clé publique telle que la fait carte-esp32.c.

const racine = dossierDEssai('signature-micrologiciel');
mkdirSync(racine, { recursive: true });

describe('la signature d’un micrologiciel', () => {
  it('crée une paire de clés : la privée lisible par son seul propriétaire, la publique à écrire dans le fichier', () => {
    const dossier = mkdtempSync(join(racine, 'cles-'));
    const { privee, publique } = creerClesDeSignature(dossier);
    expect(readFileSync(publique, 'utf8')).toMatch(/^-----BEGIN PUBLIC KEY-----\n/);
    expect(readFileSync(privee, 'utf8')).toMatch(/^-----BEGIN PRIVATE KEY-----\n/);
    expect(statSync(privee).mode & 0o777).toBe(0o600);
    // Une seconde fois : les clés existantes ne sont jamais écrasées (une carte déjà livrée garde sa clé publique).
    expect(() => creerClesDeSignature(dossier)).toThrow(/existe déjà/);
  });

  it('signe, vérifie, et refuse un micrologiciel modifié ou signé par une autre clé', () => {
    const dossier = mkdtempSync(join(racine, 'signe-'));
    const { privee, publique } = creerClesDeSignature(dossier);
    const autre = creerClesDeSignature(mkdtempSync(join(racine, 'autre-')));
    const micrologiciel = Buffer.from(Array.from({ length: 5000 }, (_, i) => (i * 7) & 0xff));
    const signe = signerMicrologiciel(micrologiciel, readFileSync(privee, 'utf8'));
    expect(signe.length).toBe(micrologiciel.length + 64);
    expect(signe.subarray(0, micrologiciel.length).equals(micrologiciel)).toBe(true);
    expect(verifierMicrologiciel(signe, readFileSync(publique, 'utf8'))).toBe(true);
    const abime = Buffer.from(signe);
    abime[100] = abime[100]! ^ 1;
    expect(verifierMicrologiciel(abime, readFileSync(publique, 'utf8'))).toBe(false);
    expect(verifierMicrologiciel(signe, readFileSync(autre.publique, 'utf8'))).toBe(false);
  });

  it('la clé publique se lit comme sur la carte : 91 octets, le point non compressé à partir du 27e', () => {
    const { publique } = creerClesDeSignature(mkdtempSync(join(racine, 'point-')));
    const point = pointPublic(readFileSync(publique, 'utf8'));
    expect(point.length).toBe(65);
    expect(point[0]).toBe(0x04);
    // carte-esp32.c (hcs_point_public) : base64 entre les lignes BEGIN et END, 91 octets, point en der[26].
    const der = Buffer.from(readFileSync(publique, 'utf8').replace(/-----[^-]+-----/g, '').replace(/\s/g, ''), 'base64');
    expect(der.length).toBe(91);
    expect(der.subarray(26).equals(point)).toBe(true);
  });

  it('refuse une clé qui n’est pas P-256', () => {
    const rsa = spawnSync('openssl', ['genpkey', '-algorithm', 'RSA', '-pkeyopt', 'rsa_keygen_bits:2048'], { encoding: 'utf8' });
    if (rsa.status !== 0) return;
    expect(() => signerMicrologiciel(Buffer.from('x'), rsa.stdout)).toThrow(/P-256/);
  });
});

describe('« humalis signer »', () => {
  const cli = new URL('../dist/cli.js', import.meta.url).pathname;
  it.skipIf(!existsSync(cli))('crée les clés, puis signe un micrologiciel construit', () => {
    const dossier = mkdtempSync(join(racine, 'cli-'));
    const cles = spawnSync(process.execPath, [cli, 'signer', 'cles', join(dossier, 'cles')], { encoding: 'utf8' });
    expect(cles.status, cles.stderr).toBe(0);
    expect(cles.stdout).toContain('cle-publique.pem');
    writeFileSync(join(dossier, 'station.bin'), Buffer.alloc(3000, 0x5a));
    const r = spawnSync(process.execPath, [cli, 'signer', join(dossier, 'station.bin'), '--cle', join(dossier, 'cles', 'cle-privee.pem')], { encoding: 'utf8' });
    expect(r.status, r.stderr).toBe(0);
    const signe = readFileSync(join(dossier, 'station.signe.bin'));
    expect(verifierMicrologiciel(signe, readFileSync(join(dossier, 'cles', 'cle-publique.pem'), 'utf8'))).toBe(true);
    expect(spawnSync(process.execPath, [cli, 'signer', join(dossier, 'station.bin')], { encoding: 'utf8' }).status).toBe(2);
  });
});
