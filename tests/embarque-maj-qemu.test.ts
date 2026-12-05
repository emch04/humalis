import { describe, it, expect } from 'vitest';
import { spawn, spawnSync } from 'node:child_process';
import { createServer } from 'node:http';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { compiler } from '../src/compilateur.js';
import { genererMicrologiciel } from '../src/cibles/carte/projet.js';
import { creerClesDeSignature, signerMicrologicielHybride } from '../src/embarque/signature.js';
import { programme } from './analyse/aide.js';
import { dossierDEssai } from './aide-installation.js';

// PQ1 en vrai : le micrologiciel construit par ESP-IDF, puis une mise à jour jouée dans le QEMU d'Espressif (ESP32-S3),
// par le réseau émulé (open_eth) depuis un serveur HTTP de cette machine. Le serveur sert, dans l'ordre : une mise à
// jour à moitié signée (ML-DSA nulle), une sans signature ML-DSA, une dont l'ECDSA est fausse, puis la bonne (la version
// 2, le micrologiciel B) ; la carte redémarre sur B, qui se valide ; puis une version plus ancienne (1) et la même (2).
// Le réseau n'est ajouté que par l'essai (essai-reseau.c, par --wrap) : le code produit reste celui d'une vraie carte.
// Lancer avec HUMALIS_ESP_IDF (et IDF_TOOLS_PATH si besoin) ; QEMU : idf_tools.py install qemu-xtensa.

const idf = process.env.HUMALIS_ESP_IDF || process.env.IDF_PATH;
const outils = process.env.IDF_TOOLS_PATH || `${process.env.HOME ?? ''}/.espressif`;
const qemu = Boolean(idf) && existsSync(join(outils, 'tools', 'qemu-xtensa')) && existsSync(join(idf ?? '', 'tools', 'idf.py'));
const racine = dossierDEssai('embarque-maj-qemu');
mkdirSync(racine, { recursive: true });

/** Le réseau de QEMU (open_eth), monté avant la première mise à jour : seulement pour l'essai. */
const ESSAI_RESEAU_C = String.raw`/* Essai seulement : le réseau émulé de QEMU (open_eth), monté avant la première mise à jour. */
#include <stdbool.h>
#include <stddef.h>
#include "esp_eth.h"
#include "esp_eth_mac_openeth.h"
#include "esp_event.h"
#include "esp_log.h"
#include "esp_netif.h"
#include "freertos/FreeRTOS.h"
#include "freertos/event_groups.h"

int __real_hcs_mettre_a_jour(const char *adresse, const char *cle, char *raison, size_t place);
static EventGroupHandle_t essai_groupe;

static void essai_ip(void *arg, esp_event_base_t base, int32_t id, void *donnees) {
  (void)arg; (void)base; (void)id; (void)donnees;
  xEventGroupSetBits(essai_groupe, 1);
}

static void essai_reseau(void) {
  static bool fait = false;
  if (fait) return;
  fait = true;
  essai_groupe = xEventGroupCreate();
  esp_netif_init();
  esp_event_loop_create_default();
  esp_netif_config_t reglage = ESP_NETIF_DEFAULT_ETH();
  esp_netif_t *netif = esp_netif_new(&reglage);
  eth_mac_config_t mac_reglage = ETH_MAC_DEFAULT_CONFIG();
  eth_phy_config_t phy_reglage = ETH_PHY_DEFAULT_CONFIG();
  phy_reglage.autonego_timeout_ms = 100;
  esp_eth_mac_t *mac = esp_eth_mac_new_openeth(&mac_reglage);
  esp_eth_phy_t *phy = esp_eth_phy_new_generic(&phy_reglage);
  esp_eth_config_t eth_reglage = ETH_DEFAULT_CONFIG(mac, phy);
  esp_eth_handle_t eth = NULL;
  ESP_ERROR_CHECK(esp_eth_driver_install(&eth_reglage, &eth));
  ESP_ERROR_CHECK(esp_netif_attach(netif, esp_eth_new_netif_glue(eth)));
  esp_event_handler_register(IP_EVENT, IP_EVENT_ETH_GOT_IP, essai_ip, NULL);
  ESP_ERROR_CHECK(esp_eth_start(eth));
  xEventGroupWaitBits(essai_groupe, 1, pdFALSE, pdTRUE, pdMS_TO_TICKS(15000));
  printf("essai : réseau de QEMU prêt\n");
}

int __wrap_hcs_mettre_a_jour(const char *adresse, const char *cle, char *raison, size_t place) {
  essai_reseau();
  return __real_hcs_mettre_a_jour(adresse, cle, raison, place);
}
`;

function source(nom: string, adresse: string, cle: string): string {
  return programme(
    'tache maj toutes les 3 secondes, priorite basse, memoire 16 kilooctets :',
    '>essayer :',
    `>>mettre a jour depuis "${adresse}" signee par "${cle}"`,
    '>si erreur :',
    '>>afficher "refusée : {raison}"',
    '',
    'micrologiciel pour "esp32-s3" :',
    `>afficher "micrologiciel ${nom}"`,
    '>valider la mise a jour',
  );
}

/** Écrit le projet produit, puis l'ajout de l'essai (le réseau de QEMU). */
function ecrireProjet(dossier: string, texte: string): void {
  const r = compiler(texte);
  expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  for (const [chemin, contenu] of genererMicrologiciel(r.application!, { nom: 'station', source: 'station.humalis', simulee: false })) {
    mkdirSync(join(dossier, chemin, '..'), { recursive: true });
    writeFileSync(join(dossier, chemin), contenu);
  }
  writeFileSync(join(dossier, 'main', 'essai-reseau.c'), ESSAI_RESEAU_C);
  const cmake = readFileSync(join(dossier, 'main', 'CMakeLists.txt'), 'utf8')
    .replace(/PRIV_REQUIRES ([^\n]*)/, 'PRIV_REQUIRES $1 esp_eth esp_netif esp_event')
    .concat('target_sources(${COMPONENT_LIB} PRIVATE "essai-reseau.c")\ntarget_link_options(${COMPONENT_LIB} INTERFACE "-Wl,--wrap=hcs_mettre_a_jour")\n');
  writeFileSync(join(dossier, 'main', 'CMakeLists.txt'), cmake);
  writeFileSync(join(dossier, 'sdkconfig.defaults'), readFileSync(join(dossier, 'sdkconfig.defaults'), 'utf8') + '\n# Essai : le réseau émulé de QEMU ; et sans la console USB secondaire, dont la surveillance attend au démarrage un étalonnage du PLL que QEMU n\'émule pas.\nCONFIG_ETH_ENABLED=y\nCONFIG_ETH_USE_OPENETH=y\nCONFIG_ESP_CONSOLE_SECONDARY_NONE=y\n');
}

describe.skipIf(!qemu)('la mise à jour hybride dans QEMU (ESP32-S3)', () => {
  it('une bonne mise à jour passe ; à moitié signée, fausse ou plus ancienne : refusée ; la mesure de ML-DSA-65', async () => {
    const dossier = mkdtempSync(join(racine, 'projet-'));
    const cles = join(dossier, '..', `cles-${Date.now()}`);
    creerClesDeSignature(cles);
    const cle = readFileSync(join(cles, 'cle-publique.pem'), 'utf8').trim().split('\n').join(' ');
    const privees = { privee: readFileSync(join(cles, 'cle-privee.pem'), 'utf8'), priveeMlDsa: readFileSync(join(cles, 'cle-privee-ml-dsa.pem'), 'utf8') };

    // Le serveur : une réponse par demande, dans l'ordre ; ensuite, la version 2 encore.
    const reponses: Buffer[] = [];
    let demandes = 0;
    const serveur = createServer((_, res) => {
      const corps = reponses[Math.min(demandes, reponses.length - 1)]!;
      demandes++;
      res.writeHead(200, { 'Content-Type': 'application/octet-stream', 'Content-Length': corps.length });
      res.end(corps);
    });
    await new Promise<void>((ok) => serveur.listen(0, '127.0.0.1', ok));
    const port = (serveur.address() as AddressInfo).port;
    const adresse = `http://10.0.2.2:${port}/station.signe.bin`;

    // A, puis B construit dans le même dossier (seul programme.c change : la seconde construction est courte).
    ecrireProjet(dossier, source('A', adresse, cle));
    const env = { ...process.env, IDF_TOOLS_PATH: outils };
    const construire = (etape: string) => {
      const fini = spawnSync('bash', ['-c', `. "${idf}/export.sh" >/dev/null 2>&1 && ${etape}`], { cwd: dossier, encoding: 'utf8', timeout: 1_200_000, env });
      expect(fini.status, fini.stdout.slice(-5000) + fini.stderr.slice(-3000)).toBe(0);
      return fini.stdout;
    };
    construire('idf.py set-target esp32s3 >/dev/null && idf.py build >/dev/null && cd build && python -m esptool --chip esp32s3 merge-bin --fill-flash-size 4MB -o flash.bin @flash_args >/dev/null');
    const appA = readFileSync(join(dossier, 'build', 'station.bin'));
    const r = compiler(source('B', adresse, cle));
    writeFileSync(join(dossier, 'main', 'programme.c'), genererMicrologiciel(r.application!, { nom: 'station', source: 'station.humalis', simulee: false }).get('main/programme.c')!);
    construire('idf.py build >/dev/null');
    const appB = readFileSync(join(dossier, 'build', 'station.bin'));
    expect(appB.equals(appA)).toBe(false);

    const v2 = signerMicrologicielHybride(appB, { ...privees, version: 2 });
    const moitie = Buffer.from(v2);
    moitie.fill(0, moitie.length - 3309);
    const ecdsaFausse = Buffer.from(v2);
    ecdsaFausse.fill(0, 46 + appB.length, 46 + appB.length + 64);
    reponses.push(moitie, v2.subarray(0, v2.length - 3309), ecdsaFausse, v2, signerMicrologicielHybride(appA, { ...privees, version: 1 }), v2);

    // QEMU, en arrière-plan : le serveur répond pendant ce temps.
    const binaires = spawnSync('bash', ['-c', `ls -d "${outils}"/tools/qemu-xtensa/*/qemu/bin | head -1`], { encoding: 'utf8' }).stdout.trim();
    // Les octets bruts, décodés à la fin : un caractère accentué peut tomber à cheval sur deux morceaux.
    const journal: Buffer[] = [];
    // La ligne entière : la sortie de QEMU arrive par morceaux, et la fin de la ligne peut arriver après son début.
    const fin = /version 2 est déjà installée sur la carte\.\r?\n/;
    const machine = spawn(join(binaires, 'qemu-system-xtensa'), ['-nographic', '-machine', 'esp32s3', '-drive', `file=${join(dossier, 'build', 'flash.bin')},if=mtd,format=raw`, '-nic', 'user,model=open_eth'], { stdio: ['ignore', 'pipe', 'pipe'] });
    await new Promise<void>((termine) => {
      const minuterie = setTimeout(termine, 240_000);
      machine.stdout.on('data', (o: Buffer) => {
        journal.push(o);
        if (fin.test(Buffer.concat(journal).toString('utf8'))) {
          clearTimeout(minuterie);
          termine();
        }
      });
      machine.on('exit', () => termine());
    });
    machine.kill('SIGKILL');
    serveur.close();
    const texte = Buffer.concat(journal).toString('utf8');
    writeFileSync(join(racine, 'qemu.log'), texte);
    const lignes = texte.split('\n').map((l) => l.trim()).filter((l) => /^(micrologiciel [AB]|refusée :|Mise à jour)/.test(l));
    const refus = (raison: string) => `refusée : la mise à jour depuis « ${adresse} » n'a pas eu lieu : ${raison}`;
    expect(lignes, texte.slice(-6000)).toEqual([
      'micrologiciel A',
      refus('la signature ML-DSA-65 ne correspond pas : le micrologiciel est refusé.'),
      refus('la longueur du fichier ne correspond pas à son en-tête : le micrologiciel est refusé.'),
      refus('la signature ECDSA ne correspond pas : le micrologiciel est refusé.'),
      'Mise à jour 2 installée, signatures ECDSA et ML-DSA-65 vérifiées : la carte redémarre.',
      'micrologiciel B',
      refus('la version 1 est plus ancienne que celle de la carte (2) : le micrologiciel est refusé.'),
      refus('la version 2 est déjà installée sur la carte.'),
    ]);
    // La mesure : une ligne par vérification complète (la bonne, et la moitié signée dont ML-DSA tombe).
    const mesures = texte.split('\n').filter((l) => l.includes('ML-DSA-65') && l.includes('µs'));
    expect(mesures.length).toBeGreaterThanOrEqual(2);
    writeFileSync(join(racine, 'mesures.txt'), mesures.join('\n') + '\n');
    console.log(`Mesures de QEMU (${join(racine, 'mesures.txt')}) :\n${mesures.join('\n')}`);
  }, 1_800_000);
});
