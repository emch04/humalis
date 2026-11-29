// spectral-norm en Go. Usage : spectral <n>
package main

import (
	"fmt"
	"math"
	"os"
	"strconv"
	"time"
)

func coefficient(i, j int) float64 {
	return 1 / (float64((i+j)*(i+j+1))/2 + float64(i) + 1)
}

func aFois(u []float64) []float64 {
	n := len(u)
	v := make([]float64, n)
	for i := 0; i < n; i++ {
		somme := 0.0
		for j := 0; j < n; j++ {
			somme += coefficient(i, j) * u[j]
		}
		v[i] = somme
	}
	return v
}

func transposeeFois(u []float64) []float64 {
	n := len(u)
	v := make([]float64, n)
	for i := 0; i < n; i++ {
		somme := 0.0
		for j := 0; j < n; j++ {
			somme += coefficient(j, i) * u[j]
		}
		v[i] = somme
	}
	return v
}

func spectral(n int) float64 {
	u := make([]float64, n)
	for i := range u {
		u[i] = 1
	}
	v := make([]float64, n)
	for k := 0; k < 10; k++ {
		v = transposeeFois(aFois(u))
		u = transposeeFois(aFois(v))
	}
	vbv, vv := 0.0, 0.0
	for i := 0; i < n; i++ {
		vbv += u[i] * v[i]
		vv += v[i] * v[i]
	}
	return math.Sqrt(vbv / vv)
}

func main() {
	n, _ := strconv.Atoi(os.Args[1])
	debut := time.Now()
	r := spectral(n)
	ms := float64(time.Since(debut).Nanoseconds()) / 1e6
	fmt.Printf("resultat=%.9f calcul_ms=%.3f\n", r, ms)
}
