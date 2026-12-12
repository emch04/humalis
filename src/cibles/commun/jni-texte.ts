/**
 * Les textes entre Java et un moteur natif, pour les ponts JNI produits (llama.cpp, whisper.cpp).
 *
 * Les moteurs parlent UTF-8 ; Java parle UTF-16. NewStringUTF et GetStringUTFChars parlent un troisième codage, le
 * « Modified UTF-8 » de Java : U+0000 en deux octets (C0 80), un caractère hors du plan de base (emoji) en deux
 * surrogates de trois octets chacun. Un texte du moteur qui n'est pas du Modified UTF-8 valide (un caractère coupé à la
 * fin d'une réponse, un octet isolé) arrête l'application sous CheckJNI et se lit de travers sinon ; un emoji envoyé au
 * moteur lui arrive en surrogates. Ces aides passent donc par UTF-16 (NewString, GetStringRegion), dans les deux sens.
 */
export const TEXTE_JNI_CPP = String.raw`// Textes entre Java (UTF-16) et le moteur (UTF-8), sans le « Modified UTF-8 » de NewStringUTF et GetStringUTFChars.
#include <string>
#include <vector>

/**
 * Une chaîne Java depuis un texte UTF-8 du moteur. Toute séquence invalide (octet isolé, caractère coupé, surrogate
 * encodé, au-delà de U+10FFFF) devient un U+FFFD, par plus longue partie valide (comme le décodeur du WHATWG).
 */
static jstring humalis_chaine_java(JNIEnv *env, const char *texte) {
    const unsigned char *s = reinterpret_cast<const unsigned char *>(texte ? texte : "");
    std::vector<jchar> u;
    size_t i = 0;
    while (s[i] != 0 && u.size() < 0x7FFFFFF0u) {
        const unsigned c = s[i];
        if (c < 0x80) {
            u.push_back(static_cast<jchar>(c));
            ++i;
            continue;
        }
        size_t n = 0;
        unsigned point = 0, bas = 0x80, haut = 0xBF;
        if (c >= 0xC2 && c <= 0xDF) { n = 2; point = c & 0x1F; }
        else if (c >= 0xE0 && c <= 0xEF) { n = 3; point = c & 0x0F; if (c == 0xE0) bas = 0xA0; if (c == 0xED) haut = 0x9F; }
        else if (c >= 0xF0 && c <= 0xF4) { n = 4; point = c & 0x07; if (c == 0xF0) bas = 0x90; if (c == 0xF4) haut = 0x8F; }
        if (n == 0) {
            u.push_back(0xFFFD);
            ++i;
            continue;
        }
        // Un octet nul n'est jamais un octet de suite : la lecture s'arrête au plus tard sur la fin du texte.
        size_t k = 1;
        for (; k < n; ++k) {
            const unsigned d = s[i + k];
            if (d < (k == 1 ? bas : 0x80u) || d > (k == 1 ? haut : 0xBFu)) break;
            point = (point << 6) | (d & 0x3F);
        }
        if (k < n) {
            u.push_back(0xFFFD);
            i += k;
            continue;
        }
        i += n;
        if (point >= 0x10000) {
            point -= 0x10000;
            u.push_back(static_cast<jchar>(0xD800 + (point >> 10)));
            u.push_back(static_cast<jchar>(0xDC00 + (point & 0x3FF)));
        } else {
            u.push_back(static_cast<jchar>(point));
        }
    }
    static const jchar vide = 0;
    return env->NewString(u.empty() ? &vide : u.data(), static_cast<jsize>(u.size()));
}

/** Le texte d'une chaîne Java, en UTF-8 : null donne « absent ». */
struct HumalisTexteJava {
    bool present = false;
    std::string texte;
    const char *c() const { return present ? texte.c_str() : nullptr; }
};

/**
 * Le texte d'une chaîne Java en UTF-8 (pas en Modified UTF-8) : un emoji en quatre octets ; un surrogate isolé et
 * U+0000 deviennent U+FFFD (le moteur reçoit un texte C, qu'un octet nul couperait).
 */
static HumalisTexteJava humalis_texte_java(JNIEnv *env, jstring chaine) {
    HumalisTexteJava sortie;
    if (!chaine) return sortie;
    const jsize n = env->GetStringLength(chaine);
    std::vector<jchar> u(static_cast<size_t>(n > 0 ? n : 0));
    if (n > 0) env->GetStringRegion(chaine, 0, n, u.data());
    if (env->ExceptionCheck()) return sortie;
    sortie.present = true;
    std::string &t = sortie.texte;
    t.reserve(u.size());
    for (size_t i = 0; i < u.size(); ++i) {
        unsigned c = u[i];
        if (c >= 0xD800 && c <= 0xDBFF && i + 1 < u.size() && u[i + 1] >= 0xDC00 && u[i + 1] <= 0xDFFF) {
            c = 0x10000 + ((c - 0xD800) << 10) + (u[i + 1] - 0xDC00u);
            ++i;
        } else if ((c >= 0xD800 && c <= 0xDFFF) || c == 0) {
            c = 0xFFFD;
        }
        if (c < 0x80) {
            t += static_cast<char>(c);
        } else if (c < 0x800) {
            t += static_cast<char>(0xC0 | (c >> 6));
            t += static_cast<char>(0x80 | (c & 0x3F));
        } else if (c < 0x10000) {
            t += static_cast<char>(0xE0 | (c >> 12));
            t += static_cast<char>(0x80 | ((c >> 6) & 0x3F));
            t += static_cast<char>(0x80 | (c & 0x3F));
        } else {
            t += static_cast<char>(0xF0 | (c >> 18));
            t += static_cast<char>(0x80 | ((c >> 12) & 0x3F));
            t += static_cast<char>(0x80 | ((c >> 6) & 0x3F));
            t += static_cast<char>(0x80 | (c & 0x3F));
        }
    }
    return sortie;
}
`;
