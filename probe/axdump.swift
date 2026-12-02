import Cocoa
import ApplicationServices
// Dumps the AX tree of Tella (windows + menu bar extras) without focusing it.
let apps = NSRunningApplication.runningApplications(withBundleIdentifier: "tv.tella.Tella")
guard let app = apps.first else { print("NOT_RUNNING"); exit(0) }
print("trusted:", AXIsProcessTrusted())
let root = AXUIElementCreateApplication(app.processIdentifier)
func attr(_ e: AXUIElement, _ a: String) -> CFTypeRef? { var v: CFTypeRef?; return AXUIElementCopyAttributeValue(e, a as CFString, &v) == .success ? v : nil }
func s(_ v: CFTypeRef?) -> String { guard let v = v else { return "" }; if let x = v as? String { return x }; if let n = v as? NSNumber { return n.stringValue }; return "\(v)" }
let maxDepth = Int(CommandLine.arguments.dropFirst().first ?? "12") ?? 12
func dump(_ e: AXUIElement, _ d: Int) {
  if d > maxDepth { return }
  let role = s(attr(e, "AXRole")); var parts = [role]
  for a in ["AXSubrole","AXTitle","AXDescription","AXValue","AXHelp","AXIdentifier","AXRoleDescription","AXEnabled"] { let v = s(attr(e,a)); if !v.isEmpty { parts.append("\(a.dropFirst(2))=\(v.prefix(80))") } }
  print(String(repeating: "  ", count: d) + parts.joined(separator: " | "))
  if let kids = attr(e, "AXChildren") as? [AXUIElement] { for k in kids { dump(k, d+1) } }
}
for a in ["AXWindows","AXExtrasMenuBar"] { print("== \(a)"); if let w = attr(root, a) { if let arr = w as? [AXUIElement] { arr.forEach { dump($0, 1) } } else { dump(w as! AXUIElement, 1) } } }
