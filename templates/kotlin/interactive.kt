import kotlin.system.exitProcess

fun ask(x: Int): Int {
    println("? $x")
    System.out.flush()
    val reply = readln().trim().toInt()
    if (reply == -1) exitProcess(0)
    return reply
}

fun solve() {

}

fun main() {
    repeat(readln().trim().toInt()) { solve() }
}
