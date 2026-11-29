// Fibonacci récursif en Rust. Usage : fib <n>
use std::time::Instant;

fn fib(n: u64) -> u64 {
    if n < 2 {
        return n;
    }
    fib(n - 1) + fib(n - 2)
}

fn main() {
    let n: u64 = std::env::args().nth(1).unwrap().parse().unwrap();
    let debut = Instant::now();
    let r = fib(std::hint::black_box(n));
    let ms = debut.elapsed().as_secs_f64() * 1000.0;
    println!("fib={} calcul_ms={:.3}", r, ms);
}
