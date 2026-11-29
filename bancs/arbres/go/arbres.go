// binary-trees en Go. Usage : arbres <n>
package main

import (
	"fmt"
	"os"
	"strconv"
	"time"
)

type noeud struct {
	gauche, droite *noeud
}

func arbre(profondeur int) *noeud {
	if profondeur == 0 {
		return &noeud{}
	}
	return &noeud{gauche: arbre(profondeur - 1), droite: arbre(profondeur - 1)}
}

func compter(n *noeud) int64 {
	if n.gauche == nil {
		return 1
	}
	return 1 + compter(n.gauche) + compter(n.droite)
}

func arbres(n int) int64 {
	longue := arbre(n)
	var total int64
	for d := 4; d <= n; d += 2 {
		iterations := 1
		for i := 0; i < n-d+4; i++ {
			iterations *= 2
		}
		for i := 0; i < iterations; i++ {
			total += compter(arbre(d))
		}
	}
	return total + compter(longue)
}

func main() {
	n, _ := strconv.Atoi(os.Args[1])
	debut := time.Now()
	r := arbres(n)
	ms := float64(time.Since(debut).Nanoseconds()) / 1e6
	fmt.Printf("resultat=%d calcul_ms=%.3f\n", r, ms)
}
