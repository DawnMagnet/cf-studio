package main

import (
	"bufio"
	"fmt"
	"os"
)

var (
	in  = bufio.NewReader(os.Stdin)
	out = bufio.NewWriter(os.Stdout)
)

func scan(a ...any)             { fmt.Fscan(in, a...) }
func scanf(f string, a ...any)  { fmt.Fscanf(in, f, a...) }
func print(a ...any)            { fmt.Fprint(out, a...) }
func println(a ...any)          { fmt.Fprintln(out, a...) }
func printf(f string, a ...any) { fmt.Fprintf(out, f, a...) }

// The judge answers only after it has the question, so flush before reading.
func ask(x int) int {
	println("?", x)
	out.Flush()
	var reply int
	if _, err := fmt.Fscan(in, &reply); err != nil || reply == -1 {
		os.Exit(0)
	}
	return reply
}

func main() {
	defer out.Flush()

	cases := 1
	scan(&cases)
	for curCase := range cases {
		solve(curCase + 1)
	}
}

func solve(curCase int) {
	var n int
	scan(&n)
}
