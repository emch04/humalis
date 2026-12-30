import { describe, it, expect } from 'vitest';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { compiler } from '../../src/compilateur.js';
import { genererMicrologiciel, verifierPourCarte } from '../../src/cibles/carte/projet.js';
import { CARTE_ESP32_C } from '../../src/cibles/carte/esp32.js';

const ccPresent = spawnSync(process.env.CC || 'cc', ['--version'], { encoding: 'utf8' }).status === 0;

function executerCarteSimulee(source: string, scenario = 'fin a 100 ms\n'): { status: number | null; stdout: string; stderr: string } {
  const r = compiler(source);
  expect(r.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => `${d.ligne} : ${d.message}`)).toEqual([]);
  expect(verifierPourCarte(r.application!, 'm.humalis')).toEqual([]);
  const dossier = mkdtempSync(join(tmpdir(), 'revue-carbon-carte-'));
  try {
    const produits = genererMicrologiciel(r.application!, { nom: 'm', source: 'm.humalis', simulee: true });
    for (const [chemin, contenu] of produits) {
      mkdirSync(join(dossier, chemin, '..'), { recursive: true });
      writeFileSync(join(dossier, chemin), contenu, 'utf8');
    }
    const maj = produits.has('hm-mldsa.c') ? ['-DHC_AVEC_OTA', '-I.', 'hm-mldsa.c'] : [];
    const cc = spawnSync(
      process.env.CC || 'cc',
      ['-O1', '-std=c11', '-pthread', '-Wall', '-Wextra', '-DH_CARTE', '-DH_CARTE_SIMULEE', '-o', 'micrologiciel', 'programme.c', 'humalis.c', 'carte-simulee.c', ...maj, '-lm'],
      { cwd: dossier, encoding: 'utf8' },
    );
    expect(cc.stderr).not.toMatch(/warning|error/);
    writeFileSync(join(dossier, 'scenario.txt'), scenario, 'utf8');
    const exec = spawnSync(join(dossier, 'micrologiciel'), ['scenario.txt'], { cwd: dossier, encoding: 'utf8', timeout: 15_000 });
    return { status: exec.status, stdout: exec.stdout, stderr: exec.stderr };
  } finally {
    rmSync(dossier, { recursive: true, force: true });
  }
}

describe('Revue Carbon — Embarqué (ESP32 et micrologiciel C) : bornes Wi-Fi, anti-Evil-Twin et HTTPS OTA', () => {
  it.skipIf(!ccPresent)('refuse un SSID > 32 octets, une clé Wi-Fi >= 64 octets et impose WIFI_AUTH_WPA2_PSK sur ESP32', () => {
    const source = [
      'micrologiciel pour "esp32-s3" :',
      '    essayer :',
      '        se connecter au wifi "ReseauTresLongQuiDepasseTrenteDeuxOctets" avec "motdepasse"',
      '        afficher "ssid-trop-long-accepte"',
      '    si erreur :',
      '        afficher "refus-ssid : {raison}"',
      '    essayer :',
      `        se connecter au wifi "Atelier" avec "${'k'.repeat(70)}"`,
      '        afficher "cle-70-acceptee"',
      '    si erreur :',
      '        afficher "refus-cle : {raison}"',
      '',
    ].join('\n');

    const res = executerCarteSimulee(source);
    expect(res.stdout).not.toContain('ssid-trop-long-accepte');
    expect(res.stdout).not.toContain('cle-70-acceptee');
    expect(res.stdout).toContain('refus-ssid : le nom du réseau Wi-Fi fait au plus 32 octets.');
    expect(res.stdout).toContain('refus-cle : la clé du réseau Wi-Fi fait au plus 63 octets.');

    // Sur ESP32 : exiger au minimum WPA2-PSK dès qu'une clé est fournie (empêche un Evil Twin ouvert) et terminer password par \0.
    expect(CARTE_ESP32_C).toContain('WIFI_AUTH_WPA2_PSK');
    expect(CARTE_ESP32_C).not.toContain('strncpy((char *)w.sta.password, cle, sizeof w.sta.password)');
  });

  it.skipIf(!ccPresent)('refuse une mise à jour OTA en HTTP clair vers un hôte distant (compilation et exécution) et bloque les redirections OTA', () => {
    const cleFactice = '-----BEGIN PUBLIC KEY----- MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAETV9i7V7gtrGgppIUFMolAGhmqocjuD/bhp2Obtq1AykxbUvpKOkrmtKmPCJTZhT71GjdvoBOZbkGAfrQMahS9Q== -----END PUBLIC KEY-----';

    // 1. Adresse littérale http:// distante : refusée dès la vérification de cible carte.
    const compileHttp = compiler([
      'tache maj toutes les 1 heure :',
      `    mettre a jour depuis "http://maj.exemple/station.signe.bin" signee par "${cleFactice}"`,
      '',
      'micrologiciel pour "esp32-s3" :',
      '    valider la mise a jour',
      '',
    ].join('\n'));
    const refusCarte = verifierPourCarte(compileHttp.application!, 'station.humalis');
    expect(refusCarte.some((d) => d.gravite === 'erreur' && /https:\/\//i.test(d.message))).toBe(true);

    // 2. Adresse dynamique (p. ex. variable mémorisée modifiée par Bluetooth) en http:// distant ou usurpant 10.0.2.2@attaquant : refusée à l'exécution avant tout appel réseau.
    const sourceDynamique = [
      'variable adresse_maj = "http://nom:secret@maj.exemple/station.signe.bin" avec memorisee en secret',
      'variable adresse_piege = "http://10.0.2.2@attaquant.test/station.signe.bin" avec memorisee en secret',
      '',
      'micrologiciel pour "esp32-s3" :',
      '    essayer :',
      `        mettre a jour depuis adresse_maj signee par "${cleFactice}"`,
      '    si erreur :',
      '        afficher "maj1 : {raison}"',
      '    essayer :',
      `        mettre a jour depuis adresse_piege signee par "${cleFactice}"`,
      '    si erreur :',
      '        afficher "maj2 : {raison}"',
      '    valider la mise a jour',
      '',
    ].join('\n');

    const res = executerCarteSimulee(sourceDynamique);
    expect(res.stdout).toContain('https://');
    expect(res.stdout).not.toContain('secret@');
    expect(res.stdout).toContain('maj2 :');
    expect(CARTE_ESP32_C).toContain('.disable_auto_redirect = true');
  });
});
