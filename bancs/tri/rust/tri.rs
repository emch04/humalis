// Le banc de tri en Rust (bibliothèque standard seule).
// Usage : tri <standard|fusion> <fichier.bin>
use std::time::Instant;

fn tri_fusion(nombres: &[i32]) -> Vec<i32> {
    let n = nombres.len();
    let mut source = nombres.to_vec();
    let mut but = vec![0i32; n];
    let mut largeur = 1;
    while largeur < n {
        // Passe 1 : source → but.
        let mut debut = 0;
        while debut < n {
            let milieu = (debut + largeur).min(n);
            let fin = (debut + 2 * largeur).min(n);
            let (mut i, mut j) = (debut, milieu);
            for k in debut..fin {
                if j >= fin || (i < milieu && source[i] <= source[j]) {
                    but[k] = source[i];
                    i += 1;
                } else {
                    but[k] = source[j];
                    j += 1;
                }
            }
            debut = fin;
        }
        largeur *= 2;
        if largeur >= n {
            return but;
        }
        // Passe 2 : but → source.
        let mut debut = 0;
        while debut < n {
            let milieu = (debut + largeur).min(n);
            let fin = (debut + 2 * largeur).min(n);
            let (mut i, mut j) = (debut, milieu);
            for k in debut..fin {
                if j >= fin || (i < milieu && but[i] <= but[j]) {
                    source[k] = but[i];
                    i += 1;
                } else {
                    source[k] = but[j];
                    j += 1;
                }
            }
            debut = fin;
        }
        largeur *= 2;
    }
    source
}

fn main() {
    let args: Vec<String> = std::env::args().collect();
    let octets = std::fs::read(&args[2]).expect("lecture du fichier");
    let nombres: Vec<i32> = octets.chunks_exact(4).map(|c| i32::from_le_bytes([c[0], c[1], c[2], c[3]])).collect();
    let debut = Instant::now();
    let triee = if args[1] == "fusion" {
        tri_fusion(&nombres)
    } else {
        let mut v = nombres;
        v.sort_unstable();
        v
    };
    let ms = debut.elapsed().as_secs_f64() * 1000.0;
    let mut somme: i64 = 0;
    for (i, &v) in triee.iter().enumerate() {
        if i > 0 && triee[i - 1] > v {
            panic!("pas trié à la position {}", i);
        }
        somme = (somme * 31 + v as i64) % 1_000_000_007;
    }
    println!("n={} somme={} tri_ms={:.3}", triee.len(), somme, ms);
}
