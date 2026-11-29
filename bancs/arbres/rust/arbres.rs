// binary-trees en Rust : chaque nœud est alloué sur le tas (Box), comme une fiche ailleurs. Usage : arbres <n>
use std::time::Instant;

struct Noeud {
    gauche: Option<Box<Noeud>>,
    droite: Option<Box<Noeud>>,
}

fn arbre(profondeur: u32) -> Box<Noeud> {
    if profondeur == 0 {
        return Box::new(Noeud { gauche: None, droite: None });
    }
    Box::new(Noeud { gauche: Some(arbre(profondeur - 1)), droite: Some(arbre(profondeur - 1)) })
}

fn compter(noeud: &Noeud) -> u64 {
    match (&noeud.gauche, &noeud.droite) {
        (Some(g), Some(d)) => 1 + compter(g) + compter(d),
        _ => 1,
    }
}

fn arbres(n: u32) -> u64 {
    let longue = arbre(n);
    let mut total = 0;
    let mut d = 4;
    while d <= n {
        let mut iterations: u64 = 1;
        for _ in 0..(n - d + 4) {
            iterations *= 2;
        }
        for _ in 0..iterations {
            total += compter(&arbre(d));
        }
        d += 2;
    }
    total + compter(&longue)
}

fn main() {
    let n: u32 = std::env::args().nth(1).unwrap().parse().unwrap();
    let debut = Instant::now();
    let r = arbres(std::hint::black_box(n));
    let ms = debut.elapsed().as_secs_f64() * 1000.0;
    println!("resultat={} calcul_ms={:.3}", r, ms);
}
