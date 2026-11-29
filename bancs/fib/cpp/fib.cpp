// Fibonacci récursif en C++. Usage : fib <n>
#include <chrono>
#include <cstdint>
#include <cstdio>
#include <cstdlib>

static int64_t fib(int64_t n) {
    if (n < 2) return n;
    return fib(n - 1) + fib(n - 2);
}

int main(int argc, char** argv) {
    const int64_t n = std::atoll(argv[1]);
    const auto debut = std::chrono::steady_clock::now();
    const int64_t r = fib(n);
    const double ms = std::chrono::duration<double, std::milli>(std::chrono::steady_clock::now() - debut).count();
    std::printf("fib=%lld calcul_ms=%.3f\n", static_cast<long long>(r), ms);
    return 0;
}
