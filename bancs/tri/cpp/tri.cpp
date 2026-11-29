// Le banc de tri en C++ (bibliothèque standard seule).
// Usage : tri <standard|fusion> <fichier.bin>
#include <algorithm>
#include <chrono>
#include <cstdint>
#include <cstdio>
#include <fstream>
#include <iterator>
#include <string>
#include <vector>

static std::vector<int32_t> tri_fusion(const std::vector<int32_t>& nombres) {
    const size_t n = nombres.size();
    std::vector<int32_t> source = nombres;
    std::vector<int32_t> but(n, 0);
    size_t largeur = 1;
    while (largeur < n) {
        // Passe 1 : source → but.
        for (size_t debut = 0; debut < n;) {
            const size_t milieu = std::min(debut + largeur, n);
            const size_t fin = std::min(debut + 2 * largeur, n);
            size_t i = debut, j = milieu;
            for (size_t k = debut; k < fin; k++) {
                if (j >= fin || (i < milieu && source[i] <= source[j])) but[k] = source[i++];
                else but[k] = source[j++];
            }
            debut = fin;
        }
        largeur *= 2;
        if (largeur >= n) return but;
        // Passe 2 : but → source.
        for (size_t debut = 0; debut < n;) {
            const size_t milieu = std::min(debut + largeur, n);
            const size_t fin = std::min(debut + 2 * largeur, n);
            size_t i = debut, j = milieu;
            for (size_t k = debut; k < fin; k++) {
                if (j >= fin || (i < milieu && but[i] <= but[j])) source[k] = but[i++];
                else source[k] = but[j++];
            }
            debut = fin;
        }
        largeur *= 2;
    }
    return source;
}

int main(int argc, char** argv) {
    if (argc < 3) return 2;
    const std::string sorte = argv[1];
    std::ifstream f(argv[2], std::ios::binary);
    std::vector<char> octets((std::istreambuf_iterator<char>(f)), std::istreambuf_iterator<char>());
    std::vector<int32_t> nombres(octets.size() / 4);
    std::copy(octets.begin(), octets.begin() + nombres.size() * 4, reinterpret_cast<char*>(nombres.data()));
    const auto debut = std::chrono::steady_clock::now();
    std::vector<int32_t> triee;
    if (sorte == "fusion") {
        triee = tri_fusion(nombres);
    } else {
        std::sort(nombres.begin(), nombres.end());
        triee = std::move(nombres);
    }
    const double ms = std::chrono::duration<double, std::milli>(std::chrono::steady_clock::now() - debut).count();
    int64_t somme = 0;
    for (size_t i = 0; i < triee.size(); i++) {
        if (i > 0 && triee[i - 1] > triee[i]) { std::fprintf(stderr, "pas trié à la position %zu\n", i); return 1; }
        somme = (somme * 31 + triee[i]) % 1000000007;
    }
    std::printf("n=%zu somme=%lld tri_ms=%.3f\n", triee.size(), static_cast<long long>(somme), ms);
    return 0;
}
