/**
 * Nos retouches aux sources de SymEngine, posées une fois après leur extraction (archive officielle vérifiée par SHA-256) :
 * toutes les cibles construisent SymEngine depuis ces sources.
 *
 * SymEngine calcule une puissance de nombres partout où il peut : en lisant une formule, mais aussi en multipliant
 * 2^(x+10^7) par 2^(-x), en remplaçant x dans (x+2)^(10^7), en dérivant ou en développant. Un texte de vingt caractères
 * peut donc demander un nombre de millions de chiffres et bloquer le fil sans fin. Une garde dans notre enveloppe ne
 * voit que ce qu'elle appelle ; celle-ci est dans la puissance elle-même, et lève une exception que l'enveloppe rend en
 * erreur.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

/** Le plus grand nombre qu'une puissance peut produire : un peu plus que les 300 000 chiffres admis par l'enveloppe. */
const BITS_MAXIMUM = 1_100_000;

const GARDE = `/* Ajout de Humalis : une puissance demesuree leve une exception au lieu de bloquer le fil. */
inline void humalis_garder_puissance(const integer_class &i, unsigned long n)
{
    if (n < 2 || (i >= -1 && i <= 1)) {
        return;
    }
    const integer_class a = boost::multiprecision::abs(i);
    if ((static_cast<double>(boost::multiprecision::msb(a)) + 1.0) * static_cast<double>(n) > ${BITS_MAXIMUM}.0) {
        throw std::length_error("le nombre a calculer depasse la taille maximale autorisee (environ 300 000 chiffres).");
    }
}

`;

const RETOUCHES: { fichier: string; avant: string; apres: string }[] = [
  {
    fichier: 'mp_class.h',
    avant: '#include <ios>\n',
    apres: '#include <ios>\n#include <stdexcept>\n',
  },
  {
    fichier: 'mp_class.h',
    avant: `inline void mp_pow_ui(integer_class &res, const integer_class &i,
                      unsigned long n)
{
    res = boost::multiprecision::pow(i, numeric_cast<unsigned>(n));`,
    apres: `${GARDE}inline void mp_pow_ui(integer_class &res, const integer_class &i,
                      unsigned long n)
{
    humalis_garder_puissance(i, n);
    res = boost::multiprecision::pow(i, numeric_cast<unsigned>(n));`,
  },
  {
    fichier: 'mp_boost.cpp',
    avant: `integer_class pow(const integer_class &a, unsigned long b)
{
`,
    apres: `integer_class pow(const integer_class &a, unsigned long b)
{
    humalis_garder_puissance(a, b);
`,
  },
  {
    // La recherche partait de 1 et descendait d'un facteur 1 - 1/n à la fois : des minutes pour un nombre de 10 000
    // chiffres. Une puissance de deux juste au-dessus de la racine donne le même résultat en quelques pas.
    fichier: 'mp_boost.cpp',
    avant: `    integer_class x
        = 1; // TODO: make a better starting guess based on (number of bits)/n
`,
    apres: `    /* Ajout de Humalis : partir juste au-dessus de la racine (2^(bits/n + 1)), et non de 1. */
    const unsigned long rang = static_cast<unsigned long>(boost::multiprecision::msb(i));
    if (n > rang) {
        res = 1; /* 2^n depasse i */
        return i == 1;
    }
    integer_class x = 1;
    x <<= rang / n + 1;
`,
  },
  {
    // Un nombre complexe s'élève par multiplications répétées, sans passer par la puissance d'entiers.
    fichier: 'complex.cpp',
    avant: `    unsigned long mask = 1;
    rational_class r_re(1);
`,
    apres: `#if SYMENGINE_INTEGER_CLASS == SYMENGINE_BOOSTMP
    /* Ajout de Humalis : 1 + i grossit comme un entier de deux bits ; i seul tourne. */
    if (get_num(x.real_) != 0 || mp_abs(get_num(x.imaginary_)) != 1 || get_den(x.imaginary_) != 1) {
        for (const integer_class &partie : {integer_class(2), integer_class(get_num(x.real_)), integer_class(get_den(x.real_)),
                                            integer_class(get_num(x.imaginary_)), integer_class(get_den(x.imaginary_))}) {
            humalis_garder_puissance(partie, n);
        }
    }
#endif
    unsigned long mask = 1;
    rational_class r_re(1);
`,
  },
];

/** Pose les gardes dans des sources fraîchement extraites. Un texte attendu introuvable arrête la préparation. */
export function poserGardesSymEngine(dossierSources: string): void {
  for (const { fichier, avant, apres } of RETOUCHES) {
    const chemin = join(dossierSources, 'symengine', fichier);
    const texte = readFileSync(chemin, 'utf8').replaceAll('\r\n', '\n');
    if (texte.split(avant).length !== 2) {
      throw new Error(`les sources de SymEngine ont changé : la garde des grands nombres ne trouve plus sa place dans symengine/${fichier}.`);
    }
    writeFileSync(chemin, texte.replace(avant, () => apres));
  }
}
