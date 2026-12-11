/** Le tri de « trier » sans champ ni fonction, ajouté au programme C qui l'appelle. */
export const C_TRI_NUMERIQUE = String.raw`/* Les clés des entiers signés de 32 bits sont décalées dans l'ordre non signé. */
static void h_tri_entiers_32(const HListe *l, HListe *r, HGenre genre, bool decroissant) {
  const size_t n = l->nombre;
  uint32_t *source = h_bloc(n * sizeof *source), *but = h_bloc(n * sizeof *but);
  size_t comptes[4][256] = {{0}};
  const uint32_t sens = decroissant ? UINT32_MAX : 0;
  for (size_t i = 0; i < n; i++) {
    HValeur v = l->elements[i];
    int64_t nombre = genre == H_ENTIER ? v.v.e : (int64_t)v.v.n;
    uint32_t cle = (uint32_t)(nombre - INT32_MIN) ^ sens;
    source[i] = cle;
    comptes[0][cle & 255]++;
    comptes[1][(cle >> 8) & 255]++;
    comptes[2][(cle >> 16) & 255]++;
    comptes[3][cle >> 24]++;
  }
  /* Le comptage ne dépend pas de la permutation. Chaque passe distribue les clés dans l'ordre d'arrivée. */
  for (unsigned passe = 0; passe < 4; passe++) {
    const unsigned decalage = 8 * passe;
    size_t *positions = comptes[passe];
    if (positions[(source[0] >> decalage) & 255] == n) continue;
    size_t debut = 0;
    for (unsigned octet = 0; octet < 256; octet++) {
      size_t compte = positions[octet];
      positions[octet] = debut;
      debut += compte;
    }
    for (size_t i = 0; i < n; i++) {
      uint32_t cle = source[i];
      but[positions[(cle >> decalage) & 255]++] = cle;
    }
    uint32_t *echange = source;
    source = but;
    but = echange;
  }
  for (size_t i = 0; i < n; i++) {
    int64_t nombre = (int64_t)(source[i] ^ sens) + INT32_MIN;
    r->elements[i] = genre == H_ENTIER ? h_entier(nombre) : h_nombre((double)nombre);
  }
}

/* La clé est celle de h_comparer_nombres. L'indice restitue la valeur d'origine, y compris les bits
   des NaN et des zéros signés, et les entiers distincts arrondis au même double par le comparateur. */
typedef struct { double nombre; size_t indice; } HTriNombre;

static void h_tri_doubles(const HListe *l, HListe *r, bool decroissant) {
  const size_t n = l->nombre;
  HTriNombre *source = h_bloc(n * sizeof *source), *but = h_bloc(n * sizeof *but);
  for (size_t i = 0; i < n; i++) source[i] = (HTriNombre){ h_double(l->elements[i]), i };
  for (size_t largeur = 1; largeur < n; largeur *= 2) {
    for (size_t g = 0; g < n; g += 2 * largeur) {
      size_t m = g + largeur < n ? g + largeur : n, d = g + 2 * largeur < n ? g + 2 * largeur : n;
      size_t i = g, j = m, k = g;
      while (i < m && j < d) {
        double x = source[i].nombre, y = source[j].nombre;
        /* Égalité : prendre à gauche. NaN reste à la fin dans les deux sens. */
        bool droite = (decroissant ? y > x : y < x) || (isnan(x) && !isnan(y));
        but[k++] = droite ? source[j++] : source[i++];
      }
      while (i < m) but[k++] = source[i++];
      while (j < d) but[k++] = source[j++];
    }
    HTriNombre *echange = source;
    source = but;
    but = echange;
  }
  for (size_t i = 0; i < n; i++) r->elements[i] = l->elements[source[i].indice];
}

HValeur h_trier_nombres(HValeur liste, bool decroissant) {
  HListe *l = h_liste_lue(liste, "trier");
  size_t n = l->nombre;
  if (n < 2) return h_liste(n, l->elements);
  HGenre genre = l->elements[0].genre;
  bool entiers_32 = true;
  for (size_t i = 0; i < n; i++) {
    HValeur v = l->elements[i];
    if (!h_est_nombre(v)) return h_liste_triee(liste, "trier", h_comparer_nombres, &decroissant);
    if (!entiers_32) continue;
    if (v.genre != genre) entiers_32 = false;
    else if (genre == H_ENTIER) entiers_32 = v.v.e >= INT32_MIN && v.v.e <= INT32_MAX;
    else {
      double x = v.v.n;
      entiers_32 = x >= INT32_MIN && x <= INT32_MAX && x == trunc(x) && !(x == 0.0 && signbit(x));
    }
  }
  HValeur resultat = h_liste_vide(n);
  HListe *r = h_l(resultat);
  size_t zone = h_zone();
  if (entiers_32) h_tri_entiers_32(l, r, genre, decroissant);
  else h_tri_doubles(l, r, decroissant);
  r->nombre = n;
  h_zone_liberer(zone);
  return resultat;
}`;
