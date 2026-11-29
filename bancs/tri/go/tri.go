// Le banc de tri en Go (bibliothèque standard seule).
// Usage : tri <standard|fusion> <fichier.bin>
package main

import (
	"encoding/binary"
	"fmt"
	"os"
	"slices"
	"time"
)

func triFusion(nombres []int32) []int32 {
	n := len(nombres)
	source := slices.Clone(nombres)
	but := make([]int32, n)
	largeur := 1
	for largeur < n {
		// Passe 1 : source → but.
		for debut := 0; debut < n; {
			milieu := min(debut+largeur, n)
			fin := min(debut+2*largeur, n)
			i, j := debut, milieu
			for k := debut; k < fin; k++ {
				if j >= fin || (i < milieu && source[i] <= source[j]) {
					but[k] = source[i]
					i++
				} else {
					but[k] = source[j]
					j++
				}
			}
			debut = fin
		}
		largeur *= 2
		if largeur >= n {
			return but
		}
		// Passe 2 : but → source.
		for debut := 0; debut < n; {
			milieu := min(debut+largeur, n)
			fin := min(debut+2*largeur, n)
			i, j := debut, milieu
			for k := debut; k < fin; k++ {
				if j >= fin || (i < milieu && but[i] <= but[j]) {
					source[k] = but[i]
					i++
				} else {
					source[k] = but[j]
					j++
				}
			}
			debut = fin
		}
		largeur *= 2
	}
	return source
}

func main() {
	octets, err := os.ReadFile(os.Args[2])
	if err != nil {
		panic(err)
	}
	nombres := make([]int32, len(octets)/4)
	for i := range nombres {
		nombres[i] = int32(binary.LittleEndian.Uint32(octets[i*4:]))
	}
	debut := time.Now()
	var triee []int32
	if os.Args[1] == "fusion" {
		triee = triFusion(nombres)
	} else {
		slices.Sort(nombres)
		triee = nombres
	}
	ms := float64(time.Since(debut).Nanoseconds()) / 1e6
	var somme int64
	for i, v := range triee {
		if i > 0 && triee[i-1] > v {
			panic(fmt.Sprintf("pas trié à la position %d", i))
		}
		somme = (somme*31 + int64(v)) % 1000000007
	}
	fmt.Printf("n=%d somme=%d tri_ms=%.3f\n", len(triee), somme, ms)
}
