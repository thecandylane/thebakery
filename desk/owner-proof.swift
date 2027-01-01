// The owner proves a click is theirs. Exit 0 only when they did. --can checks that this Mac can ask, and does not ask.
// Apple's LAPolicy.deviceOwnerAuthentication: biometry, or the device passcode where biometry cannot be used. macOS 10.11+.
import LocalAuthentication
import Foundation

let args = Array(CommandLine.arguments.dropFirst())
let canOnly = args.first == "--can"
let reason = canOnly ? "" : args.joined(separator: " ")
let ctx = LAContext()
var err: NSError?
if !ctx.canEvaluatePolicy(.deviceOwnerAuthentication, error: &err) {
  fputs((err?.localizedDescription ?? "cannot ask") + "\n", stderr)
  exit(2)
}
if canOnly { exit(0) }
if reason.isEmpty { fputs("no reason\n", stderr); exit(2) }
let sem = DispatchSemaphore(value: 0)
var code: Int32 = 1
ctx.evaluatePolicy(.deviceOwnerAuthentication, localizedReason: reason) { success, e in
  if success { code = 0 }
  else { fputs(((e as NSError?)?.localizedDescription ?? "refused") + "\n", stderr) }
  sem.signal()
}
if sem.wait(timeout: .now() + 120) == .timedOut { exit(1) }
exit(code)
