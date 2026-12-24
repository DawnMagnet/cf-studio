package main

import (
	"bufio"
	. "fmt"
	"os"
)

func main() {
	in := bufio.NewReader(os.Stdin)
	out := bufio.NewWriter(os.Stdout)
	defer out.Flush()

	solve(1, in, out)
}

func solve(curCase int, in *bufio.Reader, out *bufio.Writer) {
	var n int
	Fscan(in, &n)
}
