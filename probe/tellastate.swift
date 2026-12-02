import Cocoa
import ApplicationServices
// Reads Tella's recorder state from its status-bar menu via Accessibility, without opening the menu.
// Output (one line JSON): {"state":"idle|recording|paused|not_running|no_access|unknown", ...}
func out(_ d: [String: Any]) -> Never { let j = try! JSONSerialization.data(withJSONObject: d, options: [.sortedKeys]); print(String(data: j, encoding: .utf8)!); exit(0) }
guard let app = NSRunningApplication.runningApplications(withBundleIdentifier: "tv.tella.Tella").first else { out(["state": "not_running"]) }
if !AXIsProcessTrusted() { out(["state": "no_access"]) }
let root = AXUIElementCreateApplication(app.processIdentifier)
AXUIElementSetMessagingTimeout(root, 1.0)
func attr(_ e: AXUIElement, _ a: String) -> CFTypeRef? { var v: CFTypeRef?; return AXUIElementCopyAttributeValue(e, a as CFString, &v) == .success ? v : nil }
func kids(_ e: AXUIElement) -> [AXUIElement] { (attr(e, "AXChildren") as? [AXUIElement]) ?? [] }
var found: [String: (String, Bool)] = [:]
func walk(_ e: AXUIElement, _ d: Int) {
  if d > 5 { return }
  if let id = attr(e, "AXIdentifier") as? String, id.hasPrefix("statusBar") {
    found[id] = ((attr(e, "AXTitle") as? String) ?? "", (attr(e, "AXEnabled") as? Bool) ?? false)
  }
  for k in kids(e) { walk(k, d + 1) }
}
if let bar = attr(root, "AXExtrasMenuBar") { walk(bar as! AXUIElement, 0) }
guard let ss = found["statusBarStartStopRecording"], let pr = found["statusBarPauseResumeRecording"] else { out(["state": "unknown", "reason": "menu items not found"]) }
var d: [String: Any] = ["startStop": ss.0, "startStopEnabled": ss.1, "pauseResume": pr.0, "pauseResumeEnabled": pr.1]
let s = ss.0.lowercased(), p = pr.0.lowercased()
if s.hasPrefix("start") { d["state"] = "idle" }
else if s.hasPrefix("stop") && p.hasPrefix("resume") { d["state"] = "paused" }
else if s.hasPrefix("stop") && p.hasPrefix("pause") { d["state"] = "recording" }
else { d["state"] = "unknown" }
out(d)
