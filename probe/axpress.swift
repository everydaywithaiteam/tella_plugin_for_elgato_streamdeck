import Cocoa
// axpress <identifier|#index-of-unlabeled-button-in-main-window> : presses a button in Tella's toolbar window (test only)
let target = CommandLine.arguments[1]
let app = NSRunningApplication.runningApplications(withBundleIdentifier: "tv.tella.Tella").first!
let root = AXUIElementCreateApplication(app.processIdentifier)
func attr(_ e: AXUIElement, _ a: String) -> CFTypeRef? { var v: CFTypeRef?; return AXUIElementCopyAttributeValue(e, a as CFString, &v) == .success ? v : nil }
let wins = attr(root, "AXWindows") as! [AXUIElement]
let main = wins.first { (attr($0, "AXIdentifier") as? String) == "main" }!
let group = (attr(main, "AXChildren") as! [AXUIElement])[0]
let buttons = (attr(group, "AXChildren") as! [AXUIElement]).filter { (attr($0, "AXRole") as? String) == "AXButton" }
let b = target.hasPrefix("#") ? buttons[Int(target.dropFirst())!] : buttons.first { (attr($0, "AXIdentifier") as? String) == target }!
print("press", target, AXUIElementPerformAction(b, kAXPressAction as CFString).rawValue)
