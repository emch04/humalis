// spectral-norm en C++. Usage : spectral <n>
#include <chrono>
#include <cmath>
#include <cstdio>
#include <cstdlib>
#include <vector>

static double coefficient(size_t i, size_t j) {
    return 1.0 / (static_cast<double>((i + j) * (i + j + 1)) / 2.0 + static_cast<double>(i) + 1.0);
}

static std::vector<double> a_fois(const std::vector<double>& u) {
    const size_t n = u.size();
    std::vector<double> v(n, 0.0);
    for (size_t i = 0; i < n; i++) {
        double somme = 0.0;
        for (size_t j = 0; j < n; j++) somme += coefficient(i, j) * u[j];
        v[i] = somme;
    }
    return v;
}

static std::vector<double> transposee_fois(const std::vector<double>& u) {
    const size_t n = u.size();
    std::vector<double> v(n, 0.0);
    for (size_t i = 0; i < n; i++) {
        double somme = 0.0;
        for (size_t j = 0; j < n; j++) somme += coefficient(j, i) * u[j];
        v[i] = somme;
    }
    return v;
}

static double spectral(size_t n) {
    std::vector<double> u(n, 1.0), v(n, 0.0);
    for (int k = 0; k < 10; k++) {
        v = transposee_fois(a_fois(u));
        u = transposee_fois(a_fois(v));
    }
    double vbv = 0.0, vv = 0.0;
    for (size_t i = 0; i < n; i++) {
        vbv += u[i] * v[i];
        vv += v[i] * v[i];
    }
    return std::sqrt(vbv / vv);
}

int main(int argc, char** argv) {
    const size_t n = static_cast<size_t>(std::atoll(argv[1]));
    const auto debut = std::chrono::steady_clock::now();
    const double r = spectral(n);
    const double ms = std::chrono::duration<double, std::milli>(std::chrono::steady_clock::now() - debut).count();
    std::printf("resultat=%.9f calcul_ms=%.3f\n", r, ms);
    return 0;
}
