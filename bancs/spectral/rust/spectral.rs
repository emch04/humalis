// spectral-norm en Rust. Usage : spectral <n>
use std::time::Instant;

fn coefficient(i: usize, j: usize) -> f64 {
    1.0 / (((i + j) * (i + j + 1)) as f64 / 2.0 + i as f64 + 1.0)
}

fn a_fois(u: &[f64]) -> Vec<f64> {
    let n = u.len();
    let mut v = vec![0.0; n];
    for i in 0..n {
        let mut somme = 0.0;
        for j in 0..n {
            somme += coefficient(i, j) * u[j];
        }
        v[i] = somme;
    }
    v
}

fn transposee_fois(u: &[f64]) -> Vec<f64> {
    let n = u.len();
    let mut v = vec![0.0; n];
    for i in 0..n {
        let mut somme = 0.0;
        for j in 0..n {
            somme += coefficient(j, i) * u[j];
        }
        v[i] = somme;
    }
    v
}

fn spectral(n: usize) -> f64 {
    let mut u = vec![1.0; n];
    let mut v = vec![0.0; n];
    for _ in 0..10 {
        v = transposee_fois(&a_fois(&u));
        u = transposee_fois(&a_fois(&v));
    }
    let (mut vbv, mut vv) = (0.0, 0.0);
    for i in 0..n {
        vbv += u[i] * v[i];
        vv += v[i] * v[i];
    }
    (vbv / vv).sqrt()
}

fn main() {
    let n: usize = std::env::args().nth(1).unwrap().parse().unwrap();
    let debut = Instant::now();
    let r = spectral(std::hint::black_box(n));
    let ms = debut.elapsed().as_secs_f64() * 1000.0;
    println!("resultat={:.9} calcul_ms={:.3}", r, ms);
}
