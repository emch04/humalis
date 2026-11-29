// binary-trees en C++ : chaque nœud est alloué sur le tas (unique_ptr), comme une fiche ailleurs. Usage : arbres <n>
#include <chrono>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <memory>

struct Noeud {
    std::unique_ptr<Noeud> gauche, droite;
};

static std::unique_ptr<Noeud> arbre(int profondeur) {
    auto noeud = std::make_unique<Noeud>();
    if (profondeur > 0) {
        noeud->gauche = arbre(profondeur - 1);
        noeud->droite = arbre(profondeur - 1);
    }
    return noeud;
}

static int64_t compter(const Noeud& noeud) {
    if (!noeud.gauche) return 1;
    return 1 + compter(*noeud.gauche) + compter(*noeud.droite);
}

static int64_t arbres(int n) {
    const auto longue = arbre(n);
    int64_t total = 0;
    for (int d = 4; d <= n; d += 2) {
        int64_t iterations = 1;
        for (int i = 0; i < n - d + 4; i++) iterations *= 2;
        for (int64_t i = 0; i < iterations; i++) total += compter(*arbre(d));
    }
    return total + compter(*longue);
}

int main(int argc, char** argv) {
    const int n = std::atoi(argv[1]);
    const auto debut = std::chrono::steady_clock::now();
    const int64_t r = arbres(n);
    const double ms = std::chrono::duration<double, std::milli>(std::chrono::steady_clock::now() - debut).count();
    std::printf("resultat=%lld calcul_ms=%.3f\n", static_cast<long long>(r), ms);
    return 0;
}
