import { describe, it, expect } from 'vitest';
import { spawn, spawnSync } from 'node:child_process';
import { createServer } from 'node:http';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { compiler } from '../../src/compilateur.js';
import { genererMicrologiciel } from '../../src/cibles/carte/projet.js';
import { creerClesDeSignature, signerMicrologicielHybride } from '../../src/embarque/signature.js';
import { programme } from '../analyse/aide.js';
import { racine } from './aide-carte-z5.js';

// Revue 4.0.0, zone E, sous QEMU (ESP32-S3, le vrai code ESP-IDF produit), par le réseau émulé (open_eth) depuis un
// serveur HTTP hostile de cette machine. Le réseau est monté avant le lancement du micrologiciel, par --wrap : le code
// produit reste celui d'une vraie carte.
//
// R400-Z5-2 : la carte, construite en version 3, n'a encore validé aucune mise à jour ; le serveur lui sert la version 2,
// bien signée : sur le commit figé, « Mise à jour 2 installée » ; elle doit être refusée. Puis la version 4 arrive au
// compte-gouttes (1 ko toutes les 400 ms pendant 12 s, avec « chien de garde 5 secondes ») : elle s'installe, et
// l'anti-retour retient 4. (Le chien de garde des tâches ne se déclenche pas sous QEMU, même pour un tour bloqué :
// un redémarrage pendant un téléchargement lent reste à essayer sur une vraie carte.)
//
//   HUMALIS_ESP_IDF=/Volumes/MacSSD/outils/esp-idf IDF_TOOLS_PATH=/Volumes/MacSSD/outils/espressif \
//     npx vitest run tests/revue-400/carte-z5-qemu.test.ts

const idf = process.env.HUMALIS_ESP_IDF || process.env.IDF_PATH;
const outils = process.env.IDF_TOOLS_PATH || '/Volumes/MacSSD/outils/espressif';
const qemu = Boolean(idf) && existsSync(join(outils, 'tools', 'qemu-xtensa')) && existsSync(join(idf ?? '', 'tools', 'idf.py'));

const ESSAI_RESEAU_C = String.raw`/* Essai seulement : le réseau émulé de QEMU (open_eth), monté avant le lancement du micrologiciel. */
#include <stdbool.h>
#include <stddef.h>
#include "esp_eth.h"
#include "esp_eth_mac_openeth.h"
#include "esp_event.h"
#include "esp_netif.h"
#include "freertos/FreeRTOS.h"
#include "freertos/event_groups.h"

struct HMicrologiciel;
int __real_hc_lancer(struct HMicrologiciel *m);
static EventGroupHandle_t essai_groupe;

static void essai_ip(void *arg, esp_event_base_t base, int32_t id, void *donnees) {
  (void)arg; (void)base; (void)id; (void)donnees;
  xEventGroupSetBits(essai_groupe, 1);
}

int __wrap_hc_lancer(struct HMicrologiciel *m) {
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
  return __real_hc_lancer(m);
}
`;

function source(adresse: string, cle: string): string {
  return programme(
    'chien de garde 5 secondes',
    '',
    'tache maj toutes les 3 secondes, priorite basse, memoire 16 kilooctets :',
    '>essayer :',
    `>>mettre a jour depuis "${adresse}" signee par "${cle}"`,
    '>si erreur :',
    '>>afficher "refusée : {raison}"',
    '',
    'micrologiciel pour "esp32-s3" :',
    '>afficher "micrologiciel A"',
    '>valider la mise a jour',
  );
}

describe.skipIf(!qemu)('R400-Z5-2 dans QEMU (ESP32-S3) : une version plus ancienne que celle de la carte neuve, puis un serveur lent', () => {
  it('construite en version 3 : la version 2 est refusée ; un serveur lent ne fait pas tomber la carte ; puis l’anti-retour tient', async () => {
    const dossier = mkdtempSync(join(racine, 'qemu-'));
    const cles = join(dossier, 'cles');
    creerClesDeSignature(cles);
    const cle = readFileSync(join(cles, 'cle-publique.pem'), 'utf8').trim().split('\n').join(' ');
    const privees = { privee: readFileSync(join(cles, 'cle-privee.pem'), 'utf8'), priveeMlDsa: readFileSync(join(cles, 'cle-privee-ml-dsa.pem'), 'utf8') };

    // Le serveur : une réponse par demande, dans l'ordre ; la deuxième au compte-gouttes.
    const reponses: { corps: Buffer; lent: boolean }[] = [];
    let demandes = 0;
    const serveur = createServer((_, res) => {
      const { corps, lent } = reponses[Math.min(demandes, reponses.length - 1)]!;
      demandes++;
      res.writeHead(200, { 'Content-Type': 'application/octet-stream', 'Content-Length': corps.length });
      if (!lent) return void res.end(corps);
      let envoye = 0;
      const goutte = setInterval(() => {
        if (envoye >= 30 * 1024) {
          clearInterval(goutte);
          res.end(corps.subarray(envoye));
          return;
        }
        res.write(corps.subarray(envoye, envoye + 1024));
        envoye += 1024;
      }, 400);
      res.on('close', () => clearInterval(goutte));
    });
    await new Promise<void>((ok) => serveur.listen(0, '127.0.0.1', ok));
    const port = (serveur.address() as AddressInfo).port;
    const adresse = `http://10.0.2.2:${port}/station.signe.bin`;

    const r = compiler(source(adresse, cle));
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    for (const [chemin, contenu] of genererMicrologiciel(r.application!, { nom: 'station', source: 'station.humalis', simulee: false, version: 3 } as Parameters<typeof genererMicrologiciel>[1])) {
      mkdirSync(join(dossier, chemin, '..'), { recursive: true });
      writeFileSync(join(dossier, chemin), contenu);
    }
    writeFileSync(join(dossier, 'main', 'essai-reseau.c'), ESSAI_RESEAU_C);
    const cmake = readFileSync(join(dossier, 'main', 'CMakeLists.txt'), 'utf8')
      .replace(/PRIV_REQUIRES ([^\n]*)/, 'PRIV_REQUIRES $1 esp_eth esp_netif esp_event')
      .concat('target_sources(${COMPONENT_LIB} PRIVATE "essai-reseau.c")\ntarget_link_options(${COMPONENT_LIB} INTERFACE "-Wl,--wrap=hc_lancer")\n');
    writeFileSync(join(dossier, 'main', 'CMakeLists.txt'), cmake);
    writeFileSync(join(dossier, 'sdkconfig.defaults'), readFileSync(join(dossier, 'sdkconfig.defaults'), 'utf8') + '\nCONFIG_ETH_ENABLED=y\nCONFIG_ETH_USE_OPENETH=y\nCONFIG_ESP_CONSOLE_SECONDARY_NONE=y\n');
    const env = { ...process.env, IDF_TOOLS_PATH: outils };
    const fini = spawnSync('bash', ['-c', `. "${idf}/export.sh" >/dev/null 2>&1 && idf.py set-target esp32s3 >/dev/null && idf.py build >/dev/null && cd build && python -m esptool --chip esp32s3 merge-bin --fill-flash-size 4MB -o flash.bin @flash_args >/dev/null`], { cwd: dossier, encoding: 'utf8', timeout: 1_200_000, env });
    expect(fini.status, fini.stdout.slice(-5000) + fini.stderr.slice(-3000)).toBe(0);
    const app = readFileSync(join(dossier, 'build', 'station.bin'));
    const signe = (version: number) => signerMicrologicielHybride(app, { ...privees, version });
    reponses.push({ corps: signe(2), lent: false }, { corps: signe(4), lent: true }, { corps: signe(2), lent: false }, { corps: signe(4), lent: false });

    const binaires = spawnSync('bash', ['-c', `ls -d "${outils}"/tools/qemu-xtensa/*/qemu/bin | head -1`], { encoding: 'utf8' }).stdout.trim();
    const journal: Buffer[] = [];
    const fin = /version 4 est déjà installée sur la carte\.\r?\n/;
    const machine = spawn(join(binaires, 'qemu-system-xtensa'), ['-nographic', '-machine', 'esp32s3', '-drive', `file=${join(dossier, 'build', 'flash.bin')},if=mtd,format=raw`, '-nic', 'user,model=open_eth'], { stdio: ['ignore', 'pipe', 'pipe'] });
    await new Promise<void>((termine) => {
      const minuterie = setTimeout(termine, 300_000);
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
    writeFileSync(join(racine, 'qemu-z5.log'), texte);
    const lignes = texte.split('\n').map((l) => l.trim()).filter((l) => /^(micrologiciel A|refusée :|Mise à jour|E \(\d+\) task_wdt|Task watchdog)/.test(l));
    const refus = (raison: string) => `refusée : la mise à jour depuis « ${adresse} » n'a pas eu lieu : ${raison}`;
    // Avant la correction : « Mise à jour 2 installée, signatures ECDSA et ML-DSA-65 vérifiées : la carte redémarre. »
    expect(lignes.filter((l) => !/task_wdt/.test(l)), texte.slice(-6000)).toEqual([
      'micrologiciel A',
      refus('la version 2 est plus ancienne que celle de la carte (3) : le micrologiciel est refusé.'),
      'Mise à jour 4 installée, signatures ECDSA et ML-DSA-65 vérifiées : la carte redémarre.',
      'micrologiciel A',
      refus('la version 2 est plus ancienne que celle de la carte (4) : le micrologiciel est refusé.'),
      refus('la version 4 est déjà installée sur la carte.'),
    ]);
  }, 1_800_000);
});
