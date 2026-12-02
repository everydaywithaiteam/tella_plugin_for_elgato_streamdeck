// tellastate — reads Tella's recorder state from its menu-bar status menu via macOS Accessibility.
// It never opens the menu or changes focus; it only reads the AXTitle/AXEnabled of two menu items
// that Tella identifies as `statusBarStartStopRecording` and `statusBarPauseResumeRecording`.
//
//   tellastate            print one JSON line and exit
//   tellastate --watch N  poll every N ms, print a JSON line whenever the state changes;
//                         any line on stdin forces an immediate re-read and print.
//   tellastate --prompt   ask macOS to show the Accessibility permission prompt
//
// States: idle | starting (countdown/finishing: "Start Recording" disabled) | recording | paused
//         | not_running | no_access | unknown
import Cocoa
import ApplicationServices

setvbuf(stdout, nil, _IOLBF, 0)
let bundleID = "tv.tella.Tella"

func attr(_ e: AXUIElement, _ a: String) -> CFTypeRef? {
  var v: CFTypeRef?
  return AXUIElementCopyAttributeValue(e, a as CFString, &v) == .success ? v : nil
}

func read() -> [String: Any] {
  guard let app = NSRunningApplication.runningApplications(withBundleIdentifier: bundleID).first,
        !app.isTerminated else { return ["state": "not_running"] }
  if !AXIsProcessTrusted() { return ["state": "no_access"] }
  let root = AXUIElementCreateApplication(app.processIdentifier)
  AXUIElementSetMessagingTimeout(root, 1.0)
  var found: [String: (String, Bool)] = [:]
  func walk(_ e: AXUIElement, _ depth: Int) {
    if depth > 4 || found.count == 2 { return }
    if let id = attr(e, "AXIdentifier") as? String,
       id == "statusBarStartStopRecording" || id == "statusBarPauseResumeRecording" {
      found[id] = ((attr(e, "AXTitle") as? String) ?? "", (attr(e, "AXEnabled") as? Bool) ?? false)
      return
    }
    for k in (attr(e, "AXChildren") as? [AXUIElement]) ?? [] { walk(k, depth + 1) }
  }
  if let bar = attr(root, "AXExtrasMenuBar") { walk(bar as! AXUIElement, 0) }
  guard let ss = found["statusBarStartStopRecording"],
        let pr = found["statusBarPauseResumeRecording"] else {
    return ["state": "unknown", "reason": "status menu items not found"]
  }
  let s = ss.0.lowercased(), p = pr.0.lowercased()
  let state: String
  if s.hasPrefix("start") { state = ss.1 ? "idle" : "starting" }
  else if s.hasPrefix("stop") && p.hasPrefix("resume") { state = "paused" }
  else if s.hasPrefix("stop") && p.hasPrefix("pause") { state = "recording" }
  else { state = "unknown" }
  return ["state": state, "startStop": ss.0, "startStopEnabled": ss.1,
          "pauseResume": pr.0, "pauseResumeEnabled": pr.1]
}

func json(_ d: [String: Any]) -> String {
  String(data: try! JSONSerialization.data(withJSONObject: d, options: [.sortedKeys]), encoding: .utf8)!
}

let args = CommandLine.arguments
if args.contains("--prompt") {
  let opts = [kAXTrustedCheckOptionPrompt.takeUnretainedValue() as String: true] as CFDictionary
  print(json(["trusted": AXIsProcessTrustedWithOptions(opts)]))
  exit(0)
}
guard let wi = args.firstIndex(of: "--watch") else { print(json(read())); exit(0) }
let interval = max(100, Int(args.count > wi + 1 ? args[wi + 1] : "400") ?? 400)

var last = ""
let lock = NSLock()
func tick(force: Bool) {
  lock.lock(); defer { lock.unlock() }
  let line = json(read())
  if force || line != last { last = line; print(line) }
}
// stdin: any line forces a fresh print; EOF (parent died) exits.
Thread.detachNewThread {
  while let _ = readLine() { tick(force: true) }
  exit(0)
}
let timer = DispatchSource.makeTimerSource(queue: .global())
timer.schedule(deadline: .now(), repeating: .milliseconds(interval))
timer.setEventHandler { tick(force: false) }
timer.resume()
dispatchMain()
