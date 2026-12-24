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

func solve() {

}

func main() {
    var t int
    for Fscan(in, &t); t > 0; t-- {
        solve()
    }
}
