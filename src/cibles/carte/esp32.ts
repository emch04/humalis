/**
 * carte-esp32.c : la bibliothèque de l'ESP32 et de l'ESP32-S3, pour ESP-IDF (FreeRTOS, GPIO, LEDC, ADC, esp_timer,
 * chien de garde des tâches). Elle fournit les fonctions hcs_… de humalis-carte.h.
 *
 * - Chaque tâche est une tâche FreeRTOS statique (sa pile est un tableau de programme.c), sur le cœur demandé.
 * - Les variables de la carte se lisent sous une section critique (portMUX : deux cœurs).
 * - Une interruption de broche ne fait que déposer son numéro dans la file des événements ; une minuterie (esp_timer,
 *   dans la tâche des minuteries) aussi. La tâche des événements joue leur bloc.
 * - Le chien de garde (esp_task_wdt) suit chaque tour d'une tâche périodique ; un tour trop long fait redémarrer.
 * - La modulation passe par le LEDC, à la résolution la plus fine que permet la fréquence ; l'analogique par l'ADC1
 *   en lecture simple, étalonné (courbe sur l'ESP32-S3, droite sur l'ESP32), rendu en volts.
 *
 * Écrit avec String.raw : le C s'écrit tel quel.
 */
import { NOEUDS_RCLC_C } from './ros2.js';
import { HMUP_C } from '../../embarque/mise-a-jour-carte.js';

export const CARTE_ESP32_C = String.raw`/*
 * carte-esp32.c : la carte d'un micrologiciel Humalis, pour l'ESP32 et l'ESP32-S3 (ESP-IDF).
 * Produit par Humalis. Voir humalis-carte.h pour ce que chaque fonction doit faire.
 */
#include "humalis.h"

#include <math.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#include "esp_log.h"
#include "freertos/FreeRTOS.h"
#include "freertos/task.h"
#include "freertos/queue.h"
#include "freertos/semphr.h"
#include "driver/gpio.h"
/* Le LEDC et l'ADC ne sont liés que si le micrologiciel a une modulation ou une entrée analogique (main/CMakeLists.txt). */
#ifdef HC_AVEC_LEDC
#include "driver/ledc.h"
#endif
#ifdef HC_AVEC_I2C
#include "driver/i2c_master.h"
#endif
#ifdef HC_AVEC_SPI
#include "driver/spi_master.h"
#endif
#ifdef HC_AVEC_UART
#include "driver/uart.h"
#endif
#ifdef HC_AVEC_ADC
#include "esp_adc/adc_oneshot.h"
#include "esp_adc/adc_cali.h"
#include "esp_adc/adc_cali_scheme.h"
#endif
#include "esp_timer.h"
#include "esp_task_wdt.h"
#include "esp_system.h"
#include "esp_sleep.h"
#include "nvs_flash.h"
#include "nvs.h"
#include "soc/soc_caps.h"
#ifdef HC_AVEC_WIFI
#include "esp_wifi.h"
#include "esp_netif.h"
#include "esp_event.h"
#include "freertos/event_groups.h"
#endif
#ifdef HC_AVEC_MQTT
#include "mqtt_client.h"
#include "esp_crt_bundle.h"
#endif
#ifdef HC_AVEC_OTA
#include "esp_http_client.h"
#include "esp_ota_ops.h"
#include "esp_crt_bundle.h"
#include "psa/crypto.h"
#endif
#ifdef HC_AVEC_BLE
#include "nimble/nimble_port.h"
#include "nimble/nimble_port_freertos.h"
#include "host/ble_hs.h"
#include "services/gap/ble_svc_gap.h"
#include "services/gatt/ble_svc_gatt.h"
#endif
#ifdef HC_AVEC_PM
#include "esp_pm.h"
#endif

#define HCS_BROCHES 64
#define HCS_TACHES 32
#define HCS_BUS 8

/* ─── Le journal, les verrous, le temps ───────────────────────────────── */

void hcs_ligne(const char *texte, size_t octets, bool erreur) {
  (void)erreur;
  fwrite(texte, 1, octets, stdout);
  fputc('\n', stdout);
  fflush(stdout);
}

/* « journal … » : le journal d'ESP-IDF, au niveau de l'événement (étiquette Humalis). */
void hcs_journal(int niveau, const char *texte, size_t octets) {
  switch (niveau) {
    case 0: ESP_LOGD("Humalis", "%.*s", (int)octets, texte); break;
    case 2: ESP_LOGW("Humalis", "%.*s", (int)octets, texte); break;
    case 3: ESP_LOGE("Humalis", "%.*s", (int)octets, texte); break;
    default: ESP_LOGI("Humalis", "%.*s", (int)octets, texte); break;
  }
}

H_SANS_RETOUR void hcs_arreter(const char *raison) {
  printf("%s La carte redémarre.\n", raison);
  fflush(stdout);
  esp_restart();
}

static portMUX_TYPE hcs_section = portMUX_INITIALIZER_UNLOCKED;
void hcs_verrouiller(void) { portENTER_CRITICAL(&hcs_section); }
void hcs_deverrouiller(void) { portEXIT_CRITICAL(&hcs_section); }

static StaticSemaphore_t hcs_textes_place, hcs_adc_place;
static SemaphoreHandle_t hcs_textes = NULL, hcs_adc = NULL;
void hcs_textes_prendre(void) { if (hcs_textes) xSemaphoreTake(hcs_textes, portMAX_DELAY); }
void hcs_textes_rendre(void) { if (hcs_textes) xSemaphoreGive(hcs_textes); }

int64_t hcs_maintenant(void) { return esp_timer_get_time(); }

static TickType_t hcs_tics(int64_t us) {
  if (us <= 0) return 0;
  int64_t ms = (us + 999) / 1000;
  TickType_t t = pdMS_TO_TICKS(ms);
  return t ? t : 1;
}

void hcs_dormir(int64_t us) {
  TickType_t t = hcs_tics(us);
  if (t) vTaskDelay(t);
}

/* Le réveil avance d'une période à chaque fois : l'heure visée ne dérive pas, même si un tour a duré. */
void hcs_attendre_jusqua(int64_t *reveil, int64_t periode) {
  *reveil += periode;
  int64_t maintenant = esp_timer_get_time();
  if (*reveil < maintenant) *reveil = maintenant;
  hcs_dormir(*reveil - maintenant);
}

/* ─── Les files ───────────────────────────────────────────────────────── */

size_t hcs_place_file(size_t places, size_t taille) { return sizeof(StaticQueue_t) + places * taille + 16; }

void *hcs_file(void *place, size_t places, size_t taille) {
  StaticQueue_t *tete = (StaticQueue_t *)place;
  uint8_t *valeurs = (uint8_t *)(tete + 1);
  return xQueueCreateStatic((UBaseType_t)places, (UBaseType_t)taille, valeurs, tete);
}

bool hcs_deposer(void *file, const void *element) { return xQueueSend((QueueHandle_t)file, element, 0) == pdTRUE; }
void hcs_prendre(void *file, void *element) { xQueueReceive((QueueHandle_t)file, element, portMAX_DELAY); }
size_t hcs_nombre(void *file) { return (size_t)uxQueueMessagesWaiting((QueueHandle_t)file); }

/* ─── Les tâches ──────────────────────────────────────────────────────── */

typedef struct { void (*corps)(void *); void *argument; } HDepart;
static StaticTask_t hcs_tcb[HCS_TACHES];
static HDepart hcs_departs[HCS_TACHES];
static int hcs_nombre_taches = 0;

/* Une tâche FreeRTOS ne rend jamais la main : une tâche Humalis qui finit est supprimée. */
static void hcs_depart(void *p) {
  HDepart *d = (HDepart *)p;
  d->corps(d->argument);
  vTaskDelete(NULL);
}

void hcs_creer_tache(const char *nom, void (*corps)(void *), void *argument, void *pile, size_t octets_pile, int priorite, int coeur) {
  if (hcs_nombre_taches == HCS_TACHES) hcs_arreter("trop de tâches pour cette carte.");
  int i = hcs_nombre_taches++;
  hcs_departs[i].corps = corps;
  hcs_departs[i].argument = argument;
  TaskHandle_t t = xTaskCreateStaticPinnedToCore(hcs_depart, nom, (uint32_t)octets_pile, &hcs_departs[i], (UBaseType_t)priorite, (StackType_t *)pile, &hcs_tcb[i], coeur < 0 ? tskNO_AFFINITY : (BaseType_t)coeur);
  if (!t) hcs_arreter("une tâche n'a pas pu être créée.");
}

int hcs_tourner(const HMicrologiciel *m) {
  (void)m;
  return 0;
}

/* ─── Le chien de garde ───────────────────────────────────────────────── */

void hcs_chien(int64_t us) {
  esp_task_wdt_config_t c = { .timeout_ms = (uint32_t)(us / 1000), .idle_core_mask = 0, .trigger_panic = true };
  if (esp_task_wdt_reconfigure(&c) != ESP_OK) esp_task_wdt_init(&c);
}
void hcs_chien_suivre(const char *tache) {
  (void)tache;
  esp_task_wdt_add(NULL);
}
void hcs_chien_lacher(void) { esp_task_wdt_delete(NULL); }

/* ─── Les broches ─────────────────────────────────────────────────────── */

static const HMicrologiciel *hcs_m = NULL;
static void hcs_ouvrir_nvs(void);
static void hcs_preparer_bus(HBus *b, int i);
/** Modulation : le canal LEDC et sa résolution. Analogique : le canal de l'ADC et son étalonnage. */
#ifdef HC_AVEC_LEDC
static int hcs_canal_ledc[HCS_BROCHES];
static int hcs_bits[HCS_BROCHES];
#endif
#ifdef HC_AVEC_ADC
static adc_channel_t hcs_canal_adc[HCS_BROCHES];
static adc_cali_handle_t hcs_etalonnage[HCS_BROCHES];
static adc_oneshot_unit_handle_t hcs_adc1 = NULL;
#endif

static void hcs_verifier(esp_err_t e, const char *quoi, const HBroche *b) {
  if (e == ESP_OK) return;
  char raison[160];
  snprintf(raison, sizeof raison, "la broche « %s » (%d, ligne %d) : %s a échoué (%s).", b->nom, b->numero, b->ligne, quoi, esp_err_to_name(e));
  hcs_arreter(raison);
}

#ifdef HC_AVEC_LEDC
static void hcs_preparer_modulation(const HBroche *b, int i, int *timers, double *frequences, int *nombre_timers, int *canaux) {
  int timer = -1;
  for (int t = 0; t < *nombre_timers; t++) if (frequences[t] == b->frequence) timer = t;
  if (timer < 0) {
    if (*nombre_timers == LEDC_TIMER_MAX) hcs_arreter("plus de 4 fréquences de modulation différentes.");
    timer = (*nombre_timers)++;
    frequences[timer] = b->frequence;
    /* La résolution la plus fine que permet la fréquence (horloge de 80 MHz). */
    int bits = (int)floor(log2(80000000.0 / b->frequence));
    if (bits > SOC_LEDC_TIMER_BIT_WIDTH) bits = SOC_LEDC_TIMER_BIT_WIDTH;
    if (bits < 1) bits = 1;
    timers[timer] = bits;
    ledc_timer_config_t c = { .speed_mode = LEDC_LOW_SPEED_MODE, .duty_resolution = (ledc_timer_bit_t)bits, .timer_num = (ledc_timer_t)timer, .freq_hz = (uint32_t)b->frequence, .clk_cfg = LEDC_AUTO_CLK };
    hcs_verifier(ledc_timer_config(&c), "la minuterie LEDC", b);
  }
  if (*canaux == LEDC_CHANNEL_MAX) hcs_arreter("plus de 8 broches en modulation.");
  int canal = (*canaux)++;
  hcs_canal_ledc[i] = canal;
  hcs_bits[i] = timers[timer];
  ledc_channel_config_t c = { .gpio_num = b->numero, .speed_mode = LEDC_LOW_SPEED_MODE, .channel = (ledc_channel_t)canal, .timer_sel = (ledc_timer_t)timer, .duty = 0, .hpoint = 0 };
  hcs_verifier(ledc_channel_config(&c), "le canal LEDC", b);
}

#endif

#ifdef HC_AVEC_ADC
static void hcs_preparer_analogique(const HBroche *b, int i) {
  adc_unit_t unite;
  hcs_verifier(adc_oneshot_io_to_channel(b->numero, &unite, &hcs_canal_adc[i]), "la lecture analogique", b);
  if (unite != ADC_UNIT_1) hcs_arreter("une broche analogique est sur l'ADC2, que garde le Wi-Fi.");
  if (!hcs_adc1) {
    adc_oneshot_unit_init_cfg_t u = { .unit_id = ADC_UNIT_1 };
    hcs_verifier(adc_oneshot_new_unit(&u, &hcs_adc1), "l'ADC1", b);
  }
  adc_oneshot_chan_cfg_t c = { .atten = ADC_ATTEN_DB_12, .bitwidth = ADC_BITWIDTH_DEFAULT };
  hcs_verifier(adc_oneshot_config_channel(hcs_adc1, hcs_canal_adc[i], &c), "le canal de l'ADC", b);
  hcs_etalonnage[i] = NULL;
#if ADC_CALI_SCHEME_CURVE_FITTING_SUPPORTED
  adc_cali_curve_fitting_config_t e = { .unit_id = ADC_UNIT_1, .chan = hcs_canal_adc[i], .atten = ADC_ATTEN_DB_12, .bitwidth = ADC_BITWIDTH_DEFAULT };
  if (adc_cali_create_scheme_curve_fitting(&e, &hcs_etalonnage[i]) != ESP_OK) hcs_etalonnage[i] = NULL;
#elif ADC_CALI_SCHEME_LINE_FITTING_SUPPORTED
  adc_cali_line_fitting_config_t e = { .unit_id = ADC_UNIT_1, .atten = ADC_ATTEN_DB_12, .bitwidth = ADC_BITWIDTH_DEFAULT };
  if (adc_cali_create_scheme_line_fitting(&e, &hcs_etalonnage[i]) != ESP_OK) hcs_etalonnage[i] = NULL;
#endif
}
#endif

void hcs_preparer(const HMicrologiciel *m) {
  hcs_m = m;
  if (m->nombre_memorisees) hcs_ouvrir_nvs();
#ifdef HC_AVEC_PM
  /* « sommeil leger autorise » : la carte s'endort seule quand aucune tâche n'a à faire. */
  esp_pm_config_t pm = { .max_freq_mhz = CONFIG_ESP_DEFAULT_CPU_FREQ_MHZ, .min_freq_mhz = 40, .light_sleep_enable = m->sommeil_leger };
  esp_pm_configure(&pm);
#endif
  for (int i = 0; i < m->nombre_bus && i < HCS_BUS; i++) hcs_preparer_bus(&m->bus[i], i);
  hcs_textes = xSemaphoreCreateMutexStatic(&hcs_textes_place);
  hcs_adc = xSemaphoreCreateMutexStatic(&hcs_adc_place);
#ifdef HC_AVEC_LEDC
  int timers[LEDC_TIMER_MAX];
  double frequences[LEDC_TIMER_MAX];
  int nombre_timers = 0, canaux = 0;
#endif
  for (int i = 0; i < m->nombre_broches && i < HCS_BROCHES; i++) {
    const HBroche *b = &m->broches[i];
    if (b->mode == HC_SORTIE || b->mode == HC_ENTREE) {
      gpio_config_t c = {
        .pin_bit_mask = 1ULL << b->numero,
        .mode = b->mode == HC_SORTIE ? GPIO_MODE_INPUT_OUTPUT : GPIO_MODE_INPUT,
        .pull_up_en = b->tirage > 0 ? GPIO_PULLUP_ENABLE : GPIO_PULLUP_DISABLE,
        .pull_down_en = b->tirage < 0 ? GPIO_PULLDOWN_ENABLE : GPIO_PULLDOWN_DISABLE,
        .intr_type = GPIO_INTR_DISABLE,
      };
      hcs_verifier(gpio_config(&c), "la configuration de la broche", b);
      if (b->mode == HC_SORTIE) gpio_set_level(b->numero, 0);
    }
#ifdef HC_AVEC_LEDC
    else if (b->mode == HC_MODULATION) hcs_preparer_modulation(b, i, timers, frequences, &nombre_timers, &canaux);
#endif
#ifdef HC_AVEC_ADC
    else if (b->mode == HC_ANALOGIQUE) hcs_preparer_analogique(b, i);
#endif
  }
}

void hcs_ecrire(const HBroche *b, int i, bool niveau) {
  (void)i;
  gpio_set_level(b->numero, niveau ? 1 : 0);
}

bool hcs_lire(const HBroche *b, int i) {
  (void)i;
  return gpio_get_level(b->numero) != 0;
}

void hcs_regler(const HBroche *b, int i, double rapport) {
  (void)b;
#ifndef HC_AVEC_LEDC
  (void)i; (void)rapport;
#else
  uint32_t plein = 1u << hcs_bits[i];
  uint32_t cycle = (uint32_t)lround(rapport * (double)plein);
  ledc_set_duty(LEDC_LOW_SPEED_MODE, (ledc_channel_t)hcs_canal_ledc[i], cycle);
  ledc_update_duty(LEDC_LOW_SPEED_MODE, (ledc_channel_t)hcs_canal_ledc[i]);
#endif
}

double hcs_tension(const HBroche *b, int i) {
#ifndef HC_AVEC_ADC
  (void)b; (void)i;
  return 0;
#else
  int mv = 0, brut = 0;
  xSemaphoreTake(hcs_adc, portMAX_DELAY);
  esp_err_t e = hcs_etalonnage[i] ? adc_oneshot_get_calibrated_result(hcs_adc1, hcs_etalonnage[i], hcs_canal_adc[i], &mv) : adc_oneshot_read(hcs_adc1, hcs_canal_adc[i], &brut);
  xSemaphoreGive(hcs_adc);
  if (e != ESP_OK) h_erreur("la lecture de « %s » (broche %d) a échoué : %s.", b->nom, b->numero, esp_err_to_name(e));
  /* Sans étalonnage : 12 bits, environ 3,1 V à pleine échelle avec 12 dB d'atténuation. */
  return hcs_etalonnage[i] ? mv / 1000.0 : brut * 3.1 / 4095.0;
#endif
}


/* ─── Les bus ──────────────────────────────────────────────── */

#define HCS_ADRESSES 16

/** Ce que la carte garde pour chaque bus : la poignée du pilote d'ESP-IDF, et les composants i2c déjà vus. */
typedef struct {
#ifdef HC_AVEC_I2C
  i2c_master_bus_handle_t i2c;
  struct { int adresse; i2c_master_dev_handle_t composant; } composants[HCS_ADRESSES];
  int nombre_composants;
#endif
#ifdef HC_AVEC_SPI
  spi_device_handle_t spi;
#endif
  int uart;
  SemaphoreHandle_t verrou;
  StaticSemaphore_t place_verrou;
} HBusEsp;

static HBusEsp hcs_bus[HCS_BUS];
/* Le bus spi et les liaisons série prennent chacun un périphérique libre (inutilisés quand il n'y en a pas). */
static int hcs_spi_hotes __attribute__((unused)) = 0, hcs_uarts __attribute__((unused)) = 0;

static HBusEsp *hcs_bus_de(HBus *b) { return (HBusEsp *)b->systeme; }

const char *hcs_erreur_bus(int code) { return esp_err_to_name((esp_err_t)code); }

static void hcs_preparer_bus(HBus *b, int i) {
  HBusEsp *e = &hcs_bus[i];
  memset(e, 0, sizeof *e);
  e->verrou = xSemaphoreCreateMutexStatic(&e->place_verrou);
  b->systeme = e;
  char raison[160];
  esp_err_t r = ESP_OK;
  if (b->genre == 0) {
#ifdef HC_AVEC_I2C
    i2c_master_bus_config_t c = { .i2c_port = -1, .sda_io_num = b->broches[0], .scl_io_num = b->broches[1], .clk_source = I2C_CLK_SRC_DEFAULT, .glitch_ignore_cnt = 7, .flags.enable_internal_pullup = true };
    r = i2c_new_master_bus(&c, &e->i2c);
#endif
  } else if (b->genre == 1) {
#ifdef HC_AVEC_SPI
    spi_host_device_t hote = hcs_spi_hotes++ == 0 ? SPI2_HOST : SPI3_HOST;
    spi_bus_config_t c = { .mosi_io_num = b->broches[1], .miso_io_num = b->broches[2], .sclk_io_num = b->broches[0], .quadwp_io_num = -1, .quadhd_io_num = -1, .max_transfer_sz = 256 };
    r = spi_bus_initialize(hote, &c, SPI_DMA_CH_AUTO);
    if (r == ESP_OK) {
      spi_device_interface_config_t d = { .clock_speed_hz = (int)b->frequence, .mode = 0, .spics_io_num = b->broches[3], .queue_size = 1 };
      r = spi_bus_add_device(hote, &d, &e->spi);
    }
#endif
  } else {
#ifdef HC_AVEC_UART
    e->uart = hcs_uarts++ == 0 ? UART_NUM_1 : UART_NUM_2;
    uart_config_t c = { .baud_rate = (int)b->frequence, .data_bits = UART_DATA_8_BITS, .parity = UART_PARITY_DISABLE, .stop_bits = UART_STOP_BITS_1, .flow_ctrl = UART_HW_FLOWCTRL_DISABLE, .source_clk = UART_SCLK_DEFAULT };
    r = uart_driver_install(e->uart, 1024, 0, 0, NULL, 0);
    if (r == ESP_OK) r = uart_param_config(e->uart, &c);
    if (r == ESP_OK) r = uart_set_pin(e->uart, b->broches[0], b->broches[1], UART_PIN_NO_CHANGE, UART_PIN_NO_CHANGE);
#endif
  }
  if (r != ESP_OK) {
    snprintf(raison, sizeof raison, "le bus « %s » (ligne %d) n'a pas pu être préparé (%s).", b->nom, b->ligne, esp_err_to_name(r));
    hcs_arreter(raison);
  }
}

#ifdef HC_AVEC_I2C
/** Le composant à cette adresse : ajouté au bus la première fois (sous le verrou du bus). */
static i2c_master_dev_handle_t hcs_composant(HBus *b, int adresse, esp_err_t *r) {
  HBusEsp *e = hcs_bus_de(b);
  i2c_master_dev_handle_t trouve = NULL;
  xSemaphoreTake(e->verrou, portMAX_DELAY);
  for (int i = 0; i < e->nombre_composants && !trouve; i++) if (e->composants[i].adresse == adresse) trouve = e->composants[i].composant;
  if (!trouve && e->nombre_composants < HCS_ADRESSES) {
    i2c_device_config_t d = { .dev_addr_length = I2C_ADDR_BIT_LEN_7, .device_address = (uint16_t)adresse, .scl_speed_hz = (uint32_t)b->frequence };
    *r = i2c_master_bus_add_device(e->i2c, &d, &trouve);
    if (*r == ESP_OK) {
      e->composants[e->nombre_composants].adresse = adresse;
      e->composants[e->nombre_composants++].composant = trouve;
    }
  } else if (!trouve) *r = ESP_ERR_NO_MEM;
  xSemaphoreGive(e->verrou);
  return trouve;
}
#endif

int hcs_i2c(HBus *b, int adresse, const uint8_t *ecrit, size_t n_ecrit, uint8_t *lu, size_t n_lu) {
#ifdef HC_AVEC_I2C
  esp_err_t r = ESP_OK;
  i2c_master_dev_handle_t c = hcs_composant(b, adresse, &r);
  if (!c) return (int)r;
  if (n_lu == 0) r = i2c_master_transmit(c, ecrit, n_ecrit, 100);
  else if (n_ecrit == 0) r = i2c_master_receive(c, lu, n_lu, 100);
  else r = i2c_master_transmit_receive(c, ecrit, n_ecrit, lu, n_lu, 100);
  if (r == ESP_ERR_INVALID_RESPONSE) return HCS_SANS_REPONSE;
  return (int)r;
#else
  (void)b; (void)adresse; (void)ecrit; (void)n_ecrit; (void)lu; (void)n_lu;
  return ESP_ERR_NOT_SUPPORTED;
#endif
}

int hcs_spi(HBus *b, const uint8_t *envoye, uint8_t *recu, size_t n) {
#ifdef HC_AVEC_SPI
  spi_transaction_t t = { .length = n * 8, .tx_buffer = envoye, .rx_buffer = recu };
  return (int)spi_device_polling_transmit(hcs_bus_de(b)->spi, &t);
#else
  (void)b; (void)envoye; (void)recu; (void)n;
  return ESP_ERR_NOT_SUPPORTED;
#endif
}

int hcs_serie_ecrire(HBus *b, const uint8_t *octets, size_t n) {
#ifdef HC_AVEC_UART
  return uart_write_bytes(hcs_bus_de(b)->uart, octets, n) < 0 ? ESP_FAIL : 0;
#else
  (void)b; (void)octets; (void)n;
  return ESP_ERR_NOT_SUPPORTED;
#endif
}

int hcs_serie_lire(HBus *b, uint8_t *octets, size_t n) {
#ifdef HC_AVEC_UART
  size_t lus = 0;
  while (lus < n) {
    int k = uart_read_bytes(hcs_bus_de(b)->uart, octets + lus, (uint32_t)(n - lus), portMAX_DELAY);
    if (k < 0) return ESP_FAIL;
    lus += (size_t)k;
  }
  return 0;
#else
  (void)b; (void)octets; (void)n;
  return ESP_ERR_NOT_SUPPORTED;
#endif
}

int hcs_serie_ligne(HBus *b, char *ligne, size_t place, size_t *n) {
#ifdef HC_AVEC_UART
  size_t k = 0;
  for (;;) {
    uint8_t c;
    if (uart_read_bytes(hcs_bus_de(b)->uart, &c, 1, portMAX_DELAY) != 1) continue;
    if (c == '\n') break;
    if (k < place) ligne[k++] = (char)c;
  }
  if (k > 0 && ligne[k - 1] == '\r') k--;
  *n = k;
  return 0;
#else
  (void)b; (void)ligne; (void)place; (void)n;
  return ESP_ERR_NOT_SUPPORTED;
#endif
}


/* ─── La flash, le Wi-Fi, la messagerie, le Bluetooth, la mise à jour, le sommeil ─── */

static nvs_handle_t hcs_nvs = 0;

static void hcs_ouvrir_nvs(void) {
  if (hcs_nvs) return;
  esp_err_t r = nvs_flash_init();
  if (r == ESP_ERR_NVS_NO_FREE_PAGES || r == ESP_ERR_NVS_NEW_VERSION_FOUND) {
    nvs_flash_erase();
    r = nvs_flash_init();
  }
  if (r == ESP_OK) nvs_open("humalis", NVS_READWRITE, &hcs_nvs);
}

bool hcs_relire(const char *cle, void *valeur, size_t *n) {
  hcs_ouvrir_nvs();
  return hcs_nvs && nvs_get_blob(hcs_nvs, cle, valeur, n) == ESP_OK;
}

/* « en secret » : la partition NVS est chiffrée quand le chiffrement de la flash est activé (voir LISEZMOI.md). */
void hcs_garder(const char *cle, const void *valeur, size_t n, bool secret) {
  (void)secret;
  hcs_ouvrir_nvs();
  if (hcs_nvs && nvs_set_blob(hcs_nvs, cle, valeur, n) == ESP_OK) nvs_commit(hcs_nvs);
}

static void *hcs_file_evenements = NULL;

/* Les blocs « quand le wifi se coupe / revient » : leur numéro va dans la file des événements. */
static void hcs_wifi_annoncer(bool revient) {
  if (!hcs_file_evenements || !hcs_m) return;
  for (int i = 0; i < hcs_m->nombre_evenements; i++) {
    const HEvenementCarte *x = &hcs_m->evenements[i];
    if (x->genre == 2 && (x->front > 0) == revient) xQueueSend((QueueHandle_t)hcs_file_evenements, &i, 0);
  }
}

#ifdef HC_AVEC_WIFI
static EventGroupHandle_t hcs_wifi_etat = NULL;
static bool hcs_wifi_relie = false;
#define HCS_WIFI_RELIE BIT0

static void hcs_wifi_evenement(void *arg, esp_event_base_t base, int32_t id, void *donnees) {
  (void)arg; (void)donnees;
  if (base == WIFI_EVENT && id == WIFI_EVENT_STA_START) esp_wifi_connect();
  else if (base == WIFI_EVENT && id == WIFI_EVENT_STA_DISCONNECTED) {
    xEventGroupClearBits(hcs_wifi_etat, HCS_WIFI_RELIE);
    if (hcs_wifi_relie) {
      hcs_wifi_relie = false;
      hcs_wifi_annoncer(false);
    }
    /* La carte réessaie seule, une seconde plus tard (sans bloquer la boucle des événements d'ESP-IDF). */
    vTaskDelay(pdMS_TO_TICKS(1000));
    esp_wifi_connect();
  } else if (base == IP_EVENT && id == IP_EVENT_STA_GOT_IP) {
    xEventGroupSetBits(hcs_wifi_etat, HCS_WIFI_RELIE);
    if (!hcs_wifi_relie) {
      bool premier = !(xEventGroupGetBits(hcs_wifi_etat) & BIT1);
      xEventGroupSetBits(hcs_wifi_etat, BIT1);
      hcs_wifi_relie = true;
      if (!premier) hcs_wifi_annoncer(true);
    }
  }
}
#endif

int hcs_wifi(const char *reseau, const char *cle, void *file) {
  hcs_file_evenements = file;
#ifdef HC_AVEC_WIFI
  if (!hcs_wifi_etat) {
    hcs_ouvrir_nvs();
    hcs_wifi_etat = xEventGroupCreate();
    esp_netif_init();
    esp_event_loop_create_default();
    esp_netif_create_default_wifi_sta();
    wifi_init_config_t c = WIFI_INIT_CONFIG_DEFAULT();
    esp_err_t r = esp_wifi_init(&c);
    if (r != ESP_OK) return (int)r;
    esp_event_handler_instance_register(WIFI_EVENT, ESP_EVENT_ANY_ID, hcs_wifi_evenement, NULL, NULL);
    esp_event_handler_instance_register(IP_EVENT, IP_EVENT_STA_GOT_IP, hcs_wifi_evenement, NULL, NULL);
    esp_wifi_set_mode(WIFI_MODE_STA);
  } else {
    esp_wifi_stop();
  }
  wifi_config_t w = { 0 };
  size_t n_reseau = strlen(reseau);
  size_t n_cle = strlen(cle);
  if (n_reseau > sizeof w.sta.ssid || n_cle >= sizeof w.sta.password) return (int)ESP_ERR_INVALID_ARG;
  memcpy(w.sta.ssid, reseau, n_reseau);
  w.sta.ssid_len = (uint8_t)n_reseau;
  memcpy(w.sta.password, cle, n_cle);
  w.sta.password[n_cle] = '\0';
  w.sta.threshold.authmode = n_cle > 0 ? WIFI_AUTH_WPA2_PSK : WIFI_AUTH_OPEN;
  w.sta.pmf_cfg.capable = true;
  esp_wifi_set_config(WIFI_IF_STA, &w);
  esp_err_t r = esp_wifi_start();
  if (r != ESP_OK) return (int)r;
  EventBits_t b = xEventGroupWaitBits(hcs_wifi_etat, HCS_WIFI_RELIE, pdFALSE, pdTRUE, pdMS_TO_TICKS(10000));
  return (b & HCS_WIFI_RELIE) ? 0 : (int)ESP_ERR_TIMEOUT;
#else
  (void)reseau; (void)cle;
  return (int)ESP_ERR_NOT_SUPPORTED;
#endif
}

#ifdef HC_AVEC_MQTT
static esp_mqtt_client_handle_t hcs_mqtt = NULL;
static void *hcs_file_messages = NULL;

static void hcs_mqtt_evenement(void *arg, esp_event_base_t base, int32_t id, void *donnees) {
  (void)arg; (void)base;
  esp_mqtt_event_handle_t e = donnees;
  if (id == MQTT_EVENT_CONNECTED) {
    for (int i = 0; i < hcs_m->nombre_abonnements; i++) esp_mqtt_client_subscribe(hcs_mqtt, hcs_m->abonnements[i].sujet, 1);
  } else if (id == MQTT_EVENT_DATA && e->topic_len > 0) {
    for (int i = 0; i < hcs_m->nombre_abonnements; i++) {
      const char *s = hcs_m->abonnements[i].sujet;
      if ((int)strlen(s) != e->topic_len || strncmp(s, e->topic, (size_t)e->topic_len) != 0) continue;
      static HMessage m;
      m.abonnement = i;
      m.n = (size_t)e->data_len < sizeof m.texte ? (size_t)e->data_len : sizeof m.texte;
      memcpy(m.texte, e->data, m.n);
      xQueueSend((QueueHandle_t)hcs_file_messages, &m, 0);
    }
  }
}
#endif

void hcs_messagerie(const HMicrologiciel *m, const char *adresse, void *file) {
  (void)m;
#ifdef HC_AVEC_MQTT
  hcs_file_messages = file;
  esp_mqtt_client_config_t c = { .broker.address.uri = adresse, .broker.verification.crt_bundle_attach = esp_crt_bundle_attach };
  hcs_mqtt = esp_mqtt_client_init(&c);
  esp_mqtt_client_register_event(hcs_mqtt, ESP_EVENT_ANY_ID, hcs_mqtt_evenement, NULL);
  esp_mqtt_client_start(hcs_mqtt);
#else
  (void)adresse; (void)file;
#endif
}

int hcs_publier(const char *sujet, const char *texte, size_t n) {
#ifdef HC_AVEC_MQTT
  if (!hcs_mqtt) return (int)ESP_ERR_INVALID_STATE;
  /* Mis en file (QoS 1) : envoyé dès que la messagerie est reliée. */
  return esp_mqtt_client_enqueue(hcs_mqtt, sujet, texte, (int)n, 1, 0, true) < 0 ? (int)ESP_FAIL : 0;
#else
  (void)sujet; (void)texte; (void)n;
  return (int)ESP_ERR_NOT_SUPPORTED;
#endif
}

#ifdef HC_AVEC_BLE
#define HCS_CARACTERISTIQUES 16
#define HCS_SERVICES 8
static struct ble_gatt_svc_def hcs_services[HCS_SERVICES + 1];
static struct ble_gatt_chr_def hcs_chr[HCS_SERVICES][HCS_CARACTERISTIQUES + 1];
static ble_uuid_any_t hcs_uuid_services[HCS_SERVICES], hcs_uuid_chr[HCS_CARACTERISTIQUES];
static uint16_t hcs_poignees[HCS_CARACTERISTIQUES];
static uint8_t hcs_adresse_propre;

static void hcs_lire_uuid(const char *texte, ble_uuid_any_t *u) {
  if (strlen(texte) == 4) {
    u->u16.u.type = BLE_UUID_TYPE_16;
    u->u16.value = (uint16_t)strtol(texte, NULL, 16);
    return;
  }
  /* « 12345678-1234-1234-1234-123456789abc » : octets dans l'ordre inverse (petit-boutiste). */
  u->u128.u.type = BLE_UUID_TYPE_128;
  int k = 15;
  for (const char *p = texte; *p && k >= 0; p++) {
    if (*p == '-') continue;
    char h[3] = { p[0], p[1], 0 };
    u->u128.value[k--] = (uint8_t)strtol(h, NULL, 16);
    p++;
  }
}

static int hcs_acces(uint16_t connexion, uint16_t attribut, struct ble_gatt_access_ctxt *ctxt, void *arg) {
  (void)connexion; (void)attribut;
  int i = (int)(intptr_t)arg;
  uint8_t o[HC_TEXTE_CARTE];
  if (ctxt->op == BLE_GATT_ACCESS_OP_READ_CHR) {
    size_t n = hc_coder(i, o, sizeof o);
    return os_mbuf_append(ctxt->om, o, n) == 0 ? 0 : BLE_ATT_ERR_INSUFFICIENT_RES;
  }
  if (ctxt->op == BLE_GATT_ACCESS_OP_WRITE_CHR) {
    uint16_t n = 0;
    if (ble_hs_mbuf_to_flat(ctxt->om, o, sizeof o, &n) != 0) return BLE_ATT_ERR_INVALID_ATTR_VALUE_LEN;
    /* Un nombre illisible, NaN ou infini : refusé, le téléphone reçoit « valeur non permise ». */
    return hc_decoder(i, o, n) ? 0 : BLE_ATT_ERR_VALUE_NOT_ALLOWED;
  }
  return BLE_ATT_ERR_UNLIKELY;
}

static int hcs_gap(struct ble_gap_event *e, void *arg);

static void hcs_annoncer(void) {
  struct ble_hs_adv_fields f = { 0 };
  f.flags = BLE_HS_ADV_F_DISC_GEN | BLE_HS_ADV_F_BREDR_UNSUP;
  f.name = (const uint8_t *)hcs_m->nom_bluetooth;
  f.name_len = (uint8_t)strlen(hcs_m->nom_bluetooth);
  f.name_is_complete = 1;
  ble_gap_adv_set_fields(&f);
  struct ble_gap_adv_params p = { 0 };
  p.conn_mode = BLE_GAP_CONN_MODE_UND;
  p.disc_mode = BLE_GAP_DISC_MODE_GEN;
  ble_gap_adv_start(hcs_adresse_propre, NULL, BLE_HS_FOREVER, &p, hcs_gap, NULL);
}

static int hcs_gap(struct ble_gap_event *e, void *arg) {
  (void)arg;
  if (e->type == BLE_GAP_EVENT_DISCONNECT || (e->type == BLE_GAP_EVENT_CONNECT && e->connect.status != 0) || e->type == BLE_GAP_EVENT_ADV_COMPLETE) hcs_annoncer();
  return 0;
}

static void hcs_ble_pret(void) {
  ble_hs_id_infer_auto(0, &hcs_adresse_propre);
  hcs_annoncer();
}

static void hcs_ble_tache(void *p) {
  (void)p;
  nimble_port_run();
  nimble_port_freertos_deinit();
}
#endif

void hcs_bluetooth(const HMicrologiciel *m) {
#ifdef HC_AVEC_BLE
  hcs_ouvrir_nvs();
  if (nimble_port_init() != ESP_OK) hcs_arreter("le Bluetooth ne démarre pas.");
  /* Les services : chaque caractéristique, dans l'ordre du fichier, sous le service qui la précède. */
  int services = 0, k = 0;
  for (int i = 0; i < m->nombre_caracteristiques && i < HCS_CARACTERISTIQUES; i++) {
    const HCaracteristique *c = &m->caracteristiques[i];
    if (services == 0 || strcmp(m->caracteristiques[i - 1].service, c->service) != 0) {
      if (services == HCS_SERVICES) break;
      hcs_lire_uuid(c->service, &hcs_uuid_services[services]);
      hcs_services[services] = (struct ble_gatt_svc_def){ .type = BLE_GATT_SVC_TYPE_PRIMARY, .uuid = &hcs_uuid_services[services].u, .characteristics = hcs_chr[services] };
      services++;
      k = 0;
    }
    hcs_lire_uuid(c->uuid, &hcs_uuid_chr[i]);
    hcs_chr[services - 1][k++] = (struct ble_gatt_chr_def){
      .uuid = &hcs_uuid_chr[i].u,
      .access_cb = hcs_acces,
      .arg = (void *)(intptr_t)i,
      .flags = (c->lecture ? BLE_GATT_CHR_F_READ : 0) | (c->ecriture ? BLE_GATT_CHR_F_WRITE : 0) | (c->notification ? BLE_GATT_CHR_F_NOTIFY : 0),
      .val_handle = &hcs_poignees[i],
    };
  }
  ble_svc_gap_init();
  ble_svc_gatt_init();
  ble_svc_gap_device_name_set(m->nom_bluetooth);
  if (ble_gatts_count_cfg(hcs_services) != 0 || ble_gatts_add_svcs(hcs_services) != 0) hcs_arreter("les services Bluetooth n'ont pas pu être déclarés.");
  ble_hs_cfg.sync_cb = hcs_ble_pret;
  nimble_port_freertos_init(hcs_ble_tache);
#else
  (void)m;
#endif
}

void hcs_notifier(int i, const uint8_t *octets, size_t n) {
  (void)octets; (void)n;
#ifdef HC_AVEC_BLE
  /* NimBLE relit la valeur (hcs_acces) et la notifie à chaque téléphone abonné. */
  ble_gatts_chr_updated(hcs_poignees[i]);
#else
  (void)i;
#endif
}

#ifdef HC_AVEC_OTA
/* L'empreinte SHA-256 par la PSA (pour les identifiants des clés). */
static bool hcs_sha256(const uint8_t *octets, size_t n, uint8_t empreinte[32]) {
  size_t k = 0;
  return psa_hash_compute(PSA_ALG_SHA_256, octets, n, empreinte, 32, &k) == PSA_SUCCESS && k == 32;
}
${HMUP_C}

/* Lit exactement n octets du serveur. */
static bool hcs_lire_tout(esp_http_client_handle_t client, uint8_t *o, size_t n) {
  size_t lu = 0;
  while (lu < n) {
    int k = esp_http_client_read(client, (char *)o + lu, (int)(n - lu));
    if (k <= 0) return false;
    lu += (size_t)k;
  }
  return true;
}

/* Le format classique (une clé ECDSA seule) : le micrologiciel, puis sa signature (64 octets, r‖s). */
static int hcs_maj_classique(esp_http_client_handle_t client, int64_t longueur, mbedtls_svc_key_id_t id, char *raison, size_t place) {
  if (longueur <= 64) { snprintf(raison, place, "le fichier est trop court (%lld octets).", (long long)longueur); return 1; }
  const esp_partition_t *partition = esp_ota_get_next_update_partition(NULL);
  esp_ota_handle_t ota;
  if (!partition || esp_ota_begin(partition, OTA_SIZE_UNKNOWN, &ota) != ESP_OK) { snprintf(raison, place, "pas de place pour une nouvelle version (table des partitions)."); return 1; }
  uint8_t signature[64], *tampon = malloc(1024);
  if (!tampon) { esp_ota_abort(ota); snprintf(raison, place, "la mémoire manque pour la mise à jour."); return 1; }
  psa_hash_operation_t h = PSA_HASH_OPERATION_INIT;
  psa_hash_setup(&h, PSA_ALG_SHA_256);
  int64_t corps = longueur - 64, lu = 0;
  bool ok = true;
  while (lu < longueur && ok) {
    int k = esp_http_client_read(client, (char *)tampon, 1024);
    if (k <= 0) { ok = false; break; }
    for (int j = 0; j < k; j++, lu++) if (lu >= corps && lu < longueur) signature[lu - corps] = tampon[j];
    int64_t utile = corps - (lu - k);
    if (utile > k) utile = k;
    if (utile > 0) {
      psa_hash_update(&h, tampon, (size_t)utile);
      if (esp_ota_write(ota, tampon, (size_t)utile) != ESP_OK) ok = false;
    }
  }
  uint8_t empreinte[32];
  size_t n = 0;
  psa_hash_finish(&h, empreinte, sizeof empreinte, &n);
  free(tampon);
  if (!ok || lu != longueur) { esp_ota_abort(ota); snprintf(raison, place, "le téléchargement s'est arrêté."); return 1; }
  if (psa_verify_hash(id, PSA_ALG_ECDSA(PSA_ALG_SHA_256), empreinte, sizeof empreinte, signature, sizeof signature) != PSA_SUCCESS) {
    esp_ota_abort(ota);
    snprintf(raison, place, "la signature ne correspond pas : le micrologiciel est refusé.");
    return 1;
  }
  if (esp_ota_end(ota) != ESP_OK || esp_ota_set_boot_partition(partition) != ESP_OK) { snprintf(raison, place, "la nouvelle version n'a pas pu être installée."); return 1; }
  printf("Mise à jour installée et signature vérifiée : la carte redémarre.\n");
  fflush(stdout);
  esp_restart();
  return 0;
}

/* Le format hybride (HMUP) : l'en-tête d'abord (format, algorithmes, clés, longueur, anti-retour), puis le
 * micrologiciel en flux, écrit dans la partition libre et ajouté aux deux empreintes (SHA-256 pour ECDSA, SHAKE256
 * pour ML-DSA), puis les deux signatures. Rien n'est installé tant que les deux ne tiennent pas. */
static int hcs_maj_hybride(esp_http_client_handle_t client, int64_t longueur, const HmCles *c, mbedtls_svc_key_id_t id, char *raison, size_t place) {
  uint8_t entete[HM_ENTETE] = {0};
  uint32_t version = 0, taille = 0;
  if (longueur >= 6 && !hcs_lire_tout(client, entete, longueur < HM_ENTETE ? (size_t)longueur : HM_ENTETE)) { snprintf(raison, place, "le téléchargement s'est arrêté."); return 1; }
  if (hm_lire_entete(entete, longueur, c, hm_version_gardee(), &version, &taille, raison, place)) return 1;
  const esp_partition_t *partition = esp_ota_get_next_update_partition(NULL);
  if (!partition || taille > partition->size) { snprintf(raison, place, "pas de place pour cette version (%lu octets) dans la table des partitions.", (unsigned long)taille); return 1; }
  esp_ota_handle_t ota;
  if (esp_ota_begin(partition, taille, &ota) != ESP_OK) { snprintf(raison, place, "pas de place pour une nouvelle version (table des partitions)."); return 1; }
  psa_hash_operation_t h = PSA_HASH_OPERATION_INIT;
  HmMldsa *pq = hm_debut_mldsa(c, entete);
  /* Les signatures et le tampon de téléchargement sur le tas : la pile de la tâche garde de la place pour TLS. */
  uint8_t *signatures = malloc(HM_SIG_EC + HM_SIG_PQ + 1024), *tampon = signatures ? signatures + HM_SIG_EC + HM_SIG_PQ : NULL;
  if (!pq || !signatures || psa_hash_setup(&h, PSA_ALG_SHA_256) != PSA_SUCCESS) {
    hm_mldsa_abandonner(pq);
    free(signatures);
    esp_ota_abort(ota);
    snprintf(raison, place, "la mémoire manque pour vérifier la mise à jour.");
    return 1;
  }
  psa_hash_update(&h, HM_ETIQUETTE, sizeof HM_ETIQUETTE);
  psa_hash_update(&h, entete, HM_ENTETE);
  /* La mesure (journal) : le temps de chaque empreinte et de chaque vérification, le tas et la pile. */
  int64_t t_sha = 0, t_shake = 0, t0;
  uint32_t reste = taille;
  bool ok = true;
  while (reste > 0 && ok) {
    int k = esp_http_client_read(client, (char *)tampon, reste < 1024 ? (int)reste : 1024);
    if (k <= 0) { ok = false; break; }
    t0 = esp_timer_get_time();
    psa_hash_update(&h, tampon, (size_t)k);
    t_sha += esp_timer_get_time() - t0;
    t0 = esp_timer_get_time();
    hm_mldsa_ajouter(pq, tampon, (size_t)k);
    t_shake += esp_timer_get_time() - t0;
    if (esp_ota_write(ota, tampon, (size_t)k) != ESP_OK) ok = false;
    reste -= (uint32_t)k;
  }
  if (ok) ok = hcs_lire_tout(client, signatures, HM_SIG_EC + HM_SIG_PQ);
  uint8_t empreinte[32];
  size_t n = 0;
  if (psa_hash_finish(&h, empreinte, sizeof empreinte, &n) != PSA_SUCCESS) ok = false;
  if (!ok) {
    hm_mldsa_abandonner(pq);
    free(signatures);
    esp_ota_abort(ota);
    snprintf(raison, place, "le téléchargement s'est arrêté.");
    return 1;
  }
  t0 = esp_timer_get_time();
  bool ec = psa_verify_hash(id, PSA_ALG_ECDSA(PSA_ALG_SHA_256), empreinte, sizeof empreinte, signatures, HM_SIG_EC) == PSA_SUCCESS;
  int64_t t_ec = esp_timer_get_time() - t0;
  if (!ec) {
    hm_mldsa_abandonner(pq);
    free(signatures);
    esp_ota_abort(ota);
    snprintf(raison, place, "la signature ECDSA ne correspond pas : le micrologiciel est refusé.");
    return 1;
  }
  t0 = esp_timer_get_time();
  int verdict = hm_mldsa_finir(pq, signatures + HM_SIG_EC, c->pq + 22);
  int64_t t_pq = esp_timer_get_time() - t0;
  free(signatures);
  ESP_LOGI("Humalis", "mise à jour %lu (%lu octets) : SHA-256 %lld µs, SHAKE256 %lld µs, ECDSA %lld µs, ML-DSA-65 %lld µs ; tas de ML-DSA %u octets au plus ; pile libre au plus bas %u octets",
           (unsigned long)version, (unsigned long)taille, (long long)t_sha, (long long)t_shake, (long long)t_ec, (long long)t_pq, (unsigned)hm_mldsa_tas_max(), (unsigned)uxTaskGetStackHighWaterMark(NULL));
  if (verdict != 0) {
    esp_ota_abort(ota);
    snprintf(raison, place, "la signature ML-DSA-65 ne correspond pas : le micrologiciel est refusé.");
    return 1;
  }
  if (esp_ota_end(ota) != ESP_OK || esp_ota_set_boot_partition(partition) != ESP_OK) { snprintf(raison, place, "la nouvelle version n'a pas pu être installée."); return 1; }
  hm_noter_attente(version, (uint32_t)partition->address);
  printf("Mise à jour %lu installée, signatures ECDSA et ML-DSA-65 vérifiées : la carte redémarre.\n", (unsigned long)version);
  fflush(stdout);
  esp_restart();
  return 0;
}
#endif

int hcs_mettre_a_jour(const char *adresse, const char *cle, char *raison, size_t place) {
#ifdef HC_AVEC_OTA
  if (psa_crypto_init() != PSA_SUCCESS) { snprintf(raison, place, "la cryptographie ne démarre pas."); return 1; }
#ifdef HM_VERSION_TEXTE
  /* Le repère de la version (que « humalis signer » relit dans le binaire), et le plancher de l'anti-retour. */
  ESP_LOGI("Humalis", "%s (anti-retour : %lu)", HM_VERSION_TEXTE, (unsigned long)hm_version_gardee());
#endif
  HmCles *c = malloc(sizeof *c);
  if (!c) { snprintf(raison, place, "la mémoire manque pour lire la clé publique."); return 1; }
  if (hm_lire_cles(cle, c, raison, place)) { free(c); return 1; }
  /* Aucune rétrogradation : une carte qui a reçu une mise à jour hybride n'en accepte plus de classique. */
  if (!c->hybride && hm_hybride_deja()) {
    free(c);
    snprintf(raison, place, "cette carte a déjà reçu une mise à jour hybride : elle n'accepte plus une clé ECDSA seule.");
    return 1;
  }
  psa_key_attributes_t a = PSA_KEY_ATTRIBUTES_INIT;
  psa_set_key_type(&a, PSA_KEY_TYPE_ECC_PUBLIC_KEY(PSA_ECC_FAMILY_SECP_R1));
  psa_set_key_bits(&a, 256);
  psa_set_key_usage_flags(&a, PSA_KEY_USAGE_VERIFY_HASH);
  psa_set_key_algorithm(&a, PSA_ALG_ECDSA(PSA_ALG_SHA_256));
  mbedtls_svc_key_id_t id;
  if (psa_import_key(&a, c->ec + 26, 65, &id) != PSA_SUCCESS) { free(c); snprintf(raison, place, "la clé publique est refusée."); return 1; }
  esp_http_client_config_t hc = { .url = adresse, .crt_bundle_attach = esp_crt_bundle_attach, .timeout_ms = 15000, .disable_auto_redirect = true };
  esp_http_client_handle_t client = esp_http_client_init(&hc);
  int resultat = 1;
  if (esp_http_client_open(client, 0) != ESP_OK) { snprintf(raison, place, "le serveur ne répond pas."); goto fin; }
  int64_t longueur = esp_http_client_fetch_headers(client);
  if (esp_http_client_get_status_code(client) != 200 || longueur <= 0) { snprintf(raison, place, "le serveur répond %d (longueur %lld).", esp_http_client_get_status_code(client), (long long)longueur); goto fin; }
  resultat = c->hybride ? hcs_maj_hybride(client, longueur, c, id, raison, place) : hcs_maj_classique(client, longueur, id, raison, place);
fin:
  esp_http_client_cleanup(client);
  psa_destroy_key(id);
  free(c);
  return resultat;
#else
  (void)adresse; (void)cle;
  snprintf(raison, place, "la mise à jour n'est pas compilée dans ce micrologiciel.");
  return 1;
#endif
}

/* La nouvelle version a fait ses preuves : elle reste, et son numéro devient celui que la carte garde (anti-retour). */
void hcs_valider_mise_a_jour(void) {
#ifdef HC_AVEC_OTA
  esp_ota_mark_app_valid_cancel_rollback();
  const esp_partition_t *courante = esp_ota_get_running_partition();
  hm_valider(courante ? (uint32_t)courante->address : 0);
#endif
}

/* ─── Les nœuds ROS 2, par micro-ROS ────────────────────────
 * La carte parle à un agent micro-ROS (sur l'ordinateur ou le Raspberry Pi) par sa liaison série UART0, à
 * 115 200 bauds : ros2 run micro_ros_agent micro_ros_agent serial --dev /dev/ttyUSB0. Le journal passe par l'USB de
 * la carte (ESP32-S3) ; sur l'ESP32 d'origine, UART0 sert à l'agent et le journal se tait. */
#ifdef HC_AVEC_ROS
#define HR_MICRO_ROS 1
#include <errno.h>
#include <math.h>
#include "driver/uart.h"
#include <pthread.h>
#include <rmw_microros/rmw_microros.h>
#include <rmw_microxrcedds_c/config.h>
#include <uxr/client/profile/transport/custom/custom_transport.h>

static uart_port_t hr_port = UART_NUM_0;

static bool hr_ouvrir(struct uxrCustomTransport *t) {
  (void)t;
  uart_config_t c = { .baud_rate = 115200, .data_bits = UART_DATA_8_BITS, .parity = UART_PARITY_DISABLE, .stop_bits = UART_STOP_BITS_1, .flow_ctrl = UART_HW_FLOWCTRL_DISABLE };
  if (uart_param_config(hr_port, &c) != ESP_OK) return false;
  if (uart_set_pin(hr_port, UART_PIN_NO_CHANGE, UART_PIN_NO_CHANGE, UART_PIN_NO_CHANGE, UART_PIN_NO_CHANGE) != ESP_OK) return false;
  return uart_driver_install(hr_port, 2048, 0, 0, NULL, 0) == ESP_OK;
}

static bool hr_fermer(struct uxrCustomTransport *t) {
  (void)t;
  return uart_driver_delete(hr_port) == ESP_OK;
}

static size_t hr_ecrire(struct uxrCustomTransport *t, const uint8_t *octets, size_t n, uint8_t *erreur) {
  (void)t;
  (void)erreur;
  int k = uart_write_bytes(hr_port, (const char *)octets, n);
  return k < 0 ? 0 : (size_t)k;
}

static size_t hr_lire(struct uxrCustomTransport *t, uint8_t *octets, size_t n, int attente, uint8_t *erreur) {
  (void)t;
  (void)erreur;
  int k = uart_read_bytes(hr_port, octets, n, pdMS_TO_TICKS(attente));
  return k < 0 ? 0 : (size_t)k;
}

${NOEUDS_RCLC_C}

/* L'agent répond-il ? La liaison est déclarée une fois, au premier essai. */
static bool hr_agent_present(void) {
  static bool liaison = false;
  if (!liaison) {
    rmw_uros_set_custom_transport(true, NULL, hr_ouvrir, hr_fermer, hr_ecrire, hr_lire);
    liaison = true;
  }
  return rmw_uros_ping_agent(100, 1) == RMW_RET_OK;
}

/* Le contexte rclc, puis l'heure de l'agent (pour horodater les messages). */
static rcl_ret_t hr_relier(rclc_support_t *support, rcl_allocator_t *allocateur) {
  rcl_ret_t r = rclc_support_init(support, 0, NULL, allocateur);
  if (r == RCL_RET_OK) (void)rmw_uros_sync_session(1000);
  return r;
}
#else
void hcs_ros_lancer(const HMicrologiciel *m) { (void)m; }
bool hcs_ros_publier_champs(int p) { (void)p; return false; }
void hcs_ros_publier(int p, const double *valeurs, const double *liste, size_t n) { (void)p; (void)valeurs; (void)liste; (void)n; }
void hcs_ros_etat(int etat) { (void)etat; }
void hcs_ros_repondre(int service, bool reussi, const char *texte, size_t octets) { (void)service; (void)reussi; (void)texte; (void)octets; }
void hcs_ros_arreter(void) {}
#endif

H_SANS_RETOUR void hcs_dormir_profond(int64_t us, int broche, int niveau) {
  if (broche >= 0) esp_sleep_enable_ext0_wakeup((gpio_num_t)broche, niveau);
  else esp_sleep_enable_timer_wakeup((uint64_t)us);
  fflush(stdout);
  esp_deep_sleep_start();
}

/* ─── Les interruptions et les minuteries ─────────────────────────────── */

static QueueHandle_t hcs_evenements = NULL;
/** Pour chaque broche : les événements qui l'écoutent (au plus 3 : monte, descend, change). */
static int hcs_ecoutes[HCS_BROCHES][3];
static int hcs_nombre_ecoutes[HCS_BROCHES];
static esp_timer_handle_t hcs_minuteries[32];

static void hcs_interruption(void *p) {
  int i = (int)(intptr_t)p;
  const HBroche *b = &hcs_m->broches[i];
  int niveau = gpio_get_level(b->numero);
  BaseType_t reveil = pdFALSE;
  for (int k = 0; k < hcs_nombre_ecoutes[i]; k++) {
    int e = hcs_ecoutes[i][k];
    int front = hcs_m->evenements[e].front;
    if (front == 0 || (front > 0) == (niveau != 0)) xQueueSendFromISR(hcs_evenements, &e, &reveil);
  }
  if (reveil) portYIELD_FROM_ISR();
}

static void hcs_minuterie(void *p) {
  /* Un tour qui attend encore n'en ajoute pas un second : la file garde sa place pour les messages et les appels. */
  hc_deposer_une_fois((int)(intptr_t)p);
}

void hcs_activer_evenements(const HMicrologiciel *m, void *file) {
  hcs_evenements = (QueueHandle_t)file;
  hcs_file_evenements = file;
  bool service = false;
  int minuteries = 0;
  for (int e = 0; e < m->nombre_evenements; e++) {
    const HEvenementCarte *x = &m->evenements[e];
    if (x->genre == 1) {
      if (minuteries == 32) hcs_arreter("plus de 32 minuteries.");
      esp_timer_create_args_t a = { .callback = hcs_minuterie, .arg = (void *)(intptr_t)e, .dispatch_method = ESP_TIMER_TASK, .name = "humalis", .skip_unhandled_events = true };
      esp_timer_create(&a, &hcs_minuteries[minuteries]);
      esp_timer_start_periodic(hcs_minuteries[minuteries++], (uint64_t)x->periode);
      continue;
    }
    int i = x->broche;
    if (hcs_nombre_ecoutes[i] < 3) hcs_ecoutes[i][hcs_nombre_ecoutes[i]++] = e;
  }
  for (int i = 0; i < m->nombre_broches && i < HCS_BROCHES; i++) {
    if (!hcs_nombre_ecoutes[i]) continue;
    if (!service) {
      gpio_install_isr_service(0);
      service = true;
    }
    const HBroche *b = &m->broches[i];
    /* Un seul front écouté : celui-là ; sinon les deux, et le gestionnaire trie selon le niveau lu. */
    int front = m->evenements[hcs_ecoutes[i][0]].front;
    for (int k = 1; k < hcs_nombre_ecoutes[i]; k++) if (m->evenements[hcs_ecoutes[i][k]].front != front) front = 0;
    gpio_set_intr_type(b->numero, front > 0 ? GPIO_INTR_POSEDGE : front < 0 ? GPIO_INTR_NEGEDGE : GPIO_INTR_ANYEDGE);
    hcs_verifier(gpio_isr_handler_add(b->numero, hcs_interruption, (void *)(intptr_t)i), "l'interruption", b);
    gpio_intr_enable(b->numero);
  }
}

/* ─── Le lancement ────────────────────────────────────────────────────── */

extern HMicrologiciel hc_micrologiciel;

void app_main(void) {
  hc_lancer(&hc_micrologiciel);
}
`;
