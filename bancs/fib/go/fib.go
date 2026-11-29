// Fibonacci récursif en Go. Usage : fib <n>
package main

import (
	"fmt"
	"os"
	"strconv"
	"time"
)

func fib(n int64) int64 {
	if n < 2 {
		return n
	}
	return fib(n-1) + fib(n-2)
}

func main() {
	n, _ := strconv.ParseInt(os.Args[1], 10, 64)
	debut := time.Now()
	r := fib(n)
	ms := float64(time.Since(debut).Nanoseconds()) / 1e6
	fmt.Printf("fib=%d calcul_ms=%.3f\n", r, ms)
}
