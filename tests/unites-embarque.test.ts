import { describe, it, expect } from 'vitest';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { compiler } from '../src/compilateur.js';
import { genererProgramme } from '../src/cibles/programme/projet.js';
import { programme, erreurs } from './analyse/aide.js';
import { dossierDEssai } from './aide-installation.js';

// Les unités de l'embarqué (validées par le responsable le 1er déc. 2026, niveau 4) : fréquences, durées courtes, température,
// pression, pourcentage, éclairement, résistance, courants et tensions faibles, énergie, tours, mémoire. Elles valent
// sur toutes les cibles : à l'exécution, une mesure reste un nombre rangé dans l'unité de base.

function lancer(source: string) {
  const r = compiler(source);
  expect(r.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => `${d.ligne} : ${d.message}`)).toEqual([]);
  const parent = dossierDEssai('unites-embarque');
  mkdirSync(parent, { recursive: true });
  const dossier = mkdtempSync(join(parent, 'u-'));
  try {
    writeFileSync(join(dossier, 'programme.mjs'), genererProgramme(r.application!, { nom: 'u', source: 'u.humalis' }).get('programme.mjs')!);
    const fini = spawnSync(process.execPath, ['programme.mjs'], { cwd: dossier, encoding: 'utf8', timeout: 20_000 });
    expect(fini.stderr).toBe('');
    return fini.stdout;
  } finally {
    rmSync(dossier, { recursive: true, force: true });
  }
}

const e = ' ';

describe('les unités de l’embarqué', () => {
  it('fréquences, durées courtes, température, pression, pourcentage', () => {
    const sortie = lancer(
      programme(
        'programme :',
        '>variable f = 25 kilohertz',
        '>afficher "{f} ; {f en kilohertz} ; {2 megahertz en kilohertz}"',
        '>variable periode = 20 millisecondes',
        '>afficher "{1 / periode en hertz} ; {periode en microsecondes}"',
        '>variable t = 21,5 degres celsius',
        '>afficher "{t} ; {t + 2 degres celsius}"',
        '>variable p = 1013 hectopascals',
        '>afficher "{p en hectopascals} ; {p}"',
        '>variable humidite = 65 %',
        '>afficher "{humidite} ; {humidite + 5 pourcents}"',
      ),
    );
    expect(sortie).toBe(
      [
        `25\u202f000${e}Hz ; 25${e}kHz ; 2\u202f000${e}kHz`,
        `50${e}Hz ; 20\u202f000${e}µs`,
        `21,5${e}°C ; 23,5${e}°C`,
        `1\u202f013${e}hPa ; 101\u202f300${e}Pa`,
        `65${e}% ; 70${e}%`,
        '',
      ].join('\n'),
    );
  });

  it('électricité, énergie, éclairement, tours, mémoire', () => {
    const sortie = lancer(
      programme(
        'programme :',
        '>variable courant = 3,3 volts / 1000 ohms',
        '>afficher "{courant en milliamperes} ; {1200 millivolts} ; {20 milliamperes * 5 volts en watts}"',
        '>variable energie = 2 wattheures',
        '>afficher "{energie en joules} ; {energie}"',
        '>afficher "{350 lux}"',
        '>variable rotation = 3000 tours par minute',
        '>afficher "{rotation en tours par minute} ; {rotation en tours par seconde}"',
        '>variable zone = 16 kilooctets',
        '>afficher "{zone} ; {zone en kilooctets} ; {512 octets}"',
      ),
    );
    expect(sortie).toBe(
      [
        `3,3${e}mA ; 1,2${e}V ; 0,1${e}W`,
        `7\u202f200${e}J ; 7\u202f200${e}J`,
        `350${e}lx`,
        `3\u202f000${e}tr/min ; 50${e}tr/s`,
        `16\u202f384${e}o ; 16${e}ko ; 512${e}o`,
        '',
      ].join('\n'),
    );
  });

  it('concentration : microgrammes par metre cube, et le volume en metres cubes', () => {
    const sortie = lancer(
      programme(
        'programme :',
        '>variable pm = 12 microgrammes par metre cube',
        '>afficher "{pm en microgrammes par metre cube} ; {pm + 3 microgrammes par metre cube en microgrammes par metre cube}"',
        '>variable cuve = 2 metres cubes',
        '>afficher "{cuve} ; {500 microgrammes en grammes} ; {pm * cuve en microgrammes}"',
      ),
    );
    expect(sortie).toBe([`12${e}µg/m³ ; 15${e}µg/m³`, `2${e}m³ ; 0,001${e}g ; 24${e}µg`, ''].join('\n'));
    expect(erreurs(programme('programme :', '>afficher 12 microgrammes par metre cube + 2 metres cubes'))[0]).toContain('un volume (m³)');
  });

  it('les sortes différentes restent refusées, avec leur nom', () => {
    expect(erreurs(programme('programme :', '>afficher 21 degres celsius + 3 metres'))[0]).toContain('une température (°C)');
    expect(erreurs(programme('programme :', '>afficher 65 % + 2 volts'))[0]).toContain('un pourcentage (%)');
    expect(erreurs(programme('programme :', '>afficher 25 kilohertz + 1 seconde'))[0]).toContain('une fréquence (Hz)');
    expect(erreurs(programme('programme :', '>afficher 1013 hectopascals + 2 ohms'))[0]).toContain('une pression (Pa)');
    expect(erreurs(programme('programme :', '>variable m = 4 kilooctets', '>afficher "{m en secondes}"'))[0]).toContain('« secondes » mesure une durée (s)');
  });

  it('« attendre » et « 30 degres » gardent leur sens', () => {
    expect(lancer(programme('programme :', '>attendre 5 millisecondes', '>afficher "{sinus de 30 degres}"', '>afficher "{2 metres par seconde en kilometres par heure}"'))).toBe(`0,5\n7,2${e}km/h\n`);
  });

  it('un type écrit avec son unité (« rend degres celsius », « (volts) ») ; « (octets) » est le type des données binaires, et [0x42, 0x4D] y entre', () => {
    const fonctions = [
      'fonction chauffer avec t (degres celsius) rend degres celsius :',
      '>rendre t + 2 degres celsius',
      '',
      'fonction premier avec trame (octets) rend nombre :',
      '>rendre element 1 de trame',
      '',
    ];
    expect(lancer(programme(...fonctions, 'programme :', '>afficher "{chauffer(20 degres celsius)}"', '>afficher premier([0x42, 0x4D])'))).toBe(`22${e}°C\n66\n`);
    expect(erreurs(programme(...fonctions, 'programme :', '>afficher chauffer(3 metres)'))[0]).toContain('une longueur (m)');
    expect(erreurs(programme('fonction f avec v (volts) rend nombre :', '>rendre v / 1 volt', '', 'programme :', '>afficher f(2 secondes)'))[0]).toContain('une durée (s)');
    expect(erreurs(programme(...fonctions, 'programme :', '>afficher premier([0x42, 300])'))[0]).toContain('un octet va de 0 à 255');
  });
});
