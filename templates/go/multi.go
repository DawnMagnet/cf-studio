package main

import (
    "bufio"
    . "fmt"
    "os"
)

func solve(in *bufio.Reader, out *bufio.Writer) {

}

func main() {
    in := bufio.NewReader(os.Stdin)
    out := bufio.NewWriter(os.Stdout)
    defer out.Flush()

    var t int
    for Fscan(in, &t); t > 0; t-- {
        solve(in, out)
    }
}
