use std::io::*;

fn main() {
    let mut s = String::new();
    stdin().read_to_string(&mut s).unwrap();
    let mut it = s.split_ascii_whitespace();
    let mut next = || it.next().unwrap().parse::<i64>().unwrap();
    for _ in 0..next() {

    }
}
