package main

import (
	"bufio"
	. "fmt"
	"os"
)

var in = bufio.NewReader(os.Stdin)

// Println writes straight to stdout, so nothing needs flushing.
func ask(x int) int {
	Println("?", x)
	var reply int
	if _, err := Fscan(in, &reply); err != nil || reply == -1 {
		os.Exit(0)
	}
	return reply
}

func main() {
	cases := 1
	Fscan(in, &cases)
	for curCase := range cases {
		solve(curCase + 1)
	}
}

func solve(curCase int) {
	var n int
	Fscan(in, &n)
}
