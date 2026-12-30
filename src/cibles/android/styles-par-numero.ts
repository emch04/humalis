import { FICHIER_DES_STYLES } from '../commun/styles-par-numero.js';

/** Où va le fichier : une ressource du programme, lue sans attendre qu'une page donne son contexte (un widget en a besoin aussi). */
export const RESSOURCE_DES_STYLES_KT = `app/src/main/resources/humalis/${FICHIER_DES_STYLES}`;

/** Dans StylesDessines.kt : le lecteur du fichier. Chaque texte se lit une fois, quand une page montre son style. */
export const TABLE_DES_STYLES_KT = String.raw`
/** Les textes des styles, des choix et des jeux de variantes, rangés par blocs compressés dans « ${FICHIER_DES_STYLES} ». */
private object TableDesStyles {
    private val octets: ByteArray = TableDesStyles::class.java.getResourceAsStream("/humalis/${FICHIER_DES_STYLES}")?.use { it.readBytes() }?.takeIf { it.size >= 20 }
        ?: ByteArray(20).also { android.util.Log.e("humalis", "${FICHIER_DES_STYLES} manque dans l'application, ou est vide : les pages n'ont pas leurs styles.") }
    private fun nombre(place: Int): Int = (0..3).fold(0) { n, i -> n or ((octets[place + i].toInt() and 255) shl (i * 8)) }
    val styles = nombre(0)
    val choix = nombre(4)
    val jeux = nombre(8)
    private val parBloc = maxOf(1, nombre(12))
    private val nombreDeBlocs = nombre(16)
    /** Les derniers blocs ouverts : les styles d'une page se suivent dans la table. */
    private val ouverts = object : LinkedHashMap<Int, List<String>>(16, 0.75f, true) {
        override fun removeEldestEntry(eldest: MutableMap.MutableEntry<Int, List<String>>): Boolean = size > 8
    }

    @Synchronized
    fun texte(rang: Int): String {
        val bloc = rang / parBloc
        if (rang < 0 || bloc >= nombreDeBlocs) return ""
        return ouverts.getOrPut(bloc) { ouvrir(bloc) }.getOrElse(rang % parBloc) { "" }
    }

    /** Un bloc abîmé : l'erreur se dit une fois, ses pages s'affichent sans leurs styles, et l'application reste ouverte. */
    private fun ouvrir(bloc: Int): List<String> = try { decompresser(bloc) } catch (e: Exception) {
        android.util.Log.e("humalis", "${FICHIER_DES_STYLES} est abîmé (bloc $bloc) : des pages n'ont pas leurs styles.", e)
        emptyList()
    }

    private fun decompresser(bloc: Int): List<String> {
        val debut = 20 + nombreDeBlocs * 4
        val de = if (bloc == 0) 0 else nombre(20 + (bloc - 1) * 4)
        val a = nombre(20 + bloc * 4)
        val lecteur = java.util.zip.Inflater(true)
        try {
            return java.util.zip.InflaterInputStream(java.io.ByteArrayInputStream(octets, debut + de, a - de), lecteur).use { it.readBytes() }
                .toString(Charsets.UTF_8).split('\n')
        } finally { lecteur.end() }
    }
}
`;

/** Dans « object StylesDessines » : la lecture par numéro. */
export const LECTURE_DES_STYLES_KT = [
  'private val lus = arrayOfNulls<StyleDessine>(TableDesStyles.styles)',
  'private val choisis = arrayOfNulls<ChoixDessin>(TableDesStyles.choix)',
  'private val jeux = arrayOfNulls<IntArray>(TableDesStyles.jeux)',
  '/** Ce que montre une page dont le style ne se lit pas : son contenu, sans dessin. */',
  'private val sansStyle by lazy { StyleDessine.lire("{\\"d\\":\\"block\\"}") }',
  '/** Un style, par son numéro. */',
  'fun s(i: Int): StyleDessine = lus.getOrElse(i) { sansStyle } ?: (TableDesStyles.texte(i).takeIf { it.isNotEmpty() }?.let { StyleDessine.lire(it) } ?: sansStyle).also { lus[i] = it }',
  '/** Un choix entre des styles, selon la largeur et le mode sombre, par son numéro. */',
  'fun v(i: Int): StyleDessine {',
  '    val choix = choisis.getOrNull(i) ?: TableDesStyles.texte(lus.size + i).takeIf { it.isNotEmpty() && i in choisis.indices }?.let { ChoixDessin.lire(it) }?.also { choisis[i] = it }',
  '    return if (choix == null) sansStyle else Dessin.choixHumalis(choix)',
  '}',
  "/** Le style d'une variante, dans un composant que plusieurs endroits partagent ; un nombre négatif est un choix (-1 est le choix 0). */",
  'fun j(jeu: Int, variante: Int): StyleDessine {',
  "    val numeros = jeux.getOrNull(jeu) ?: TableDesStyles.texte(lus.size + choisis.size + jeu).takeIf { it.isNotEmpty() && jeu in jeux.indices }?.split(',')?.map { it.toInt() }?.toIntArray()?.also { jeux[jeu] = it }",
  '    val n = numeros?.getOrNull(variante) ?: return sansStyle',
  '    return if (n < 0) v(-n - 1) else s(n)',
  '}',
];
