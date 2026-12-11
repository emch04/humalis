#include "humalis.h"
#include <assert.h>
#include <math.h>
#include <string.h>

static HValeur nan_de_bits(uint64_t bits) {
  double nombre;
  memcpy(&nombre, &bits, sizeof nombre);
  return h_nombre(nombre);
}

static void verifier_valeur(HValeur lue, HValeur attendue) {
  assert(lue.genre == attendue.genre);
  if (lue.genre == H_NOMBRE) assert(memcmp(&lue.v.n, &attendue.v.n, sizeof(double)) == 0);
  else assert(lue.v.e == attendue.v.e);
}

static void verifier_tri(const HValeur *valeurs, size_t n, const size_t *croissant, const size_t *decroissant) {
  size_t zone = h_zone();
  HValeur liste = h_liste(n, valeurs);
  HValeur haut = h_trier_nombres(liste, true);
  HValeur bas = h_trier_nombres(liste, false);
  for (size_t i = 0; i < n; i++) {
    HValeur position = h_entier((int64_t)i + 1);
    verifier_valeur(h_element(position, liste), valeurs[i]);
    verifier_valeur(h_element(position, haut), valeurs[decroissant[i]]);
    verifier_valeur(h_element(position, bas), valeurs[croissant[i]]);
  }
  h_zone_liberer(zone);
}

int main(void) {
  const HValeur valeurs[] = {
    h_nombre(0.0), nan_de_bits(UINT64_C(0x7ff8000000000001)), h_entier(INT64_C(9007199254740993)),
    h_nombre(-0.0), h_nombre(INFINITY), h_entier(INT64_C(9007199254740992)), h_nombre(-INFINITY),
    nan_de_bits(UINT64_C(0xfff8000000000002)), h_entier(0), h_nombre(0x1p-1074), h_nombre(-0x1p-1074)
  };
  const size_t croissant[] = {6, 10, 0, 3, 8, 9, 2, 5, 4, 1, 7};
  const size_t decroissant[] = {4, 2, 5, 9, 0, 3, 8, 10, 6, 1, 7};
  verifier_tri(valeurs, sizeof valeurs / sizeof *valeurs, croissant, decroissant);

  const HValeur entiers[] = {h_entier(65536), h_entier(INT32_MIN), h_entier(65535), h_entier(-1), h_entier(INT32_MAX)};
  const size_t entiers_croissant[] = {1, 3, 2, 0, 4};
  const size_t entiers_decroissant[] = {4, 0, 2, 3, 1};
  verifier_tri(entiers, sizeof entiers / sizeof *entiers, entiers_croissant, entiers_decroissant);

  const HValeur doubles_entiers[] = {h_nombre(256.0), h_nombre(-1.0), h_nombre(0.0), h_nombre(255.0)};
  const size_t doubles_croissant[] = {1, 2, 3, 0};
  const size_t doubles_decroissant[] = {0, 3, 2, 1};
  verifier_tri(doubles_entiers, sizeof doubles_entiers / sizeof *doubles_entiers, doubles_croissant, doubles_decroissant);

  const HValeur zeros_signes[] = {h_nombre(-0.0), h_nombre(-1.0), h_nombre(0.0), h_nombre(-0.0)};
  const size_t zeros_croissant[] = {1, 0, 2, 3};
  const size_t zeros_decroissant[] = {0, 2, 3, 1};
  verifier_tri(zeros_signes, sizeof zeros_signes / sizeof *zeros_signes, zeros_croissant, zeros_decroissant);
  return 0;
}
