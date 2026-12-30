import Cocoa
import WebKit

@MainActor
final class Kontur: NSObject, NSApplicationDelegate, WKNavigationDelegate, WKUIDelegate, WKDownloadDelegate {
    private var window: NSWindow!
    private var web: WKWebView!
    private let helper = Process()
    private let signal = Pipe()
    private var origin: URL?
    private var closing = false
    private var failed = false
    private var pending: [ObjectIdentifier: (URL, URL)] = [:]
    private var startup: NSTextField!

    func applicationDidFinishLaunching(_ notification: Notification) {
        let bar = NSMenu()
        func menu(_ name: String, _ commands: [(String, String, String)]) {
            let item = NSMenuItem()
            let list = NSMenu(title: name)
            bar.addItem(item)
            item.submenu = list
            for (name, action, key) in commands {
                let cmd = list.addItem(withTitle: name, action: NSSelectorFromString(action), keyEquivalent: key)
                if ["goImport","back","forward","overview"].contains(action) { cmd.target = self }
            }
        }
        menu("Kontur", [("Über Kontur","orderFrontStandardAboutPanel:",""),("Kontur ausblenden","hide:","h"),("Kontur beenden","terminate:","q")])
        menu("Bearbeiten", [("Widerrufen","undo:","z"), ("Wiederholen","redo:","Z"), ("Ausschneiden","cut:","x"),
            ("Kopieren","copy:","c"), ("Einsetzen","paste:","v"), ("Alles auswählen","selectAll:","a")])
        menu("Navigation", [("Übersicht","overview","1"),("Papierkram importieren …","goImport","i"),("Zurück","back","["),("Vorwärts","forward","]")])
        menu("Fenster", [("Im Dock ablegen","performMiniaturize:","m"), ("Schließen","performClose:","w")])
        NSApp.mainMenu = bar
        NSApp.windowsMenu = bar.items.last?.submenu
        let screen = NSScreen.main?.visibleFrame.size ?? NSSize(width:1360,height:890)
        let size = NSSize(width:min(1380,screen.width-36),height:min(910,screen.height-58))
        window = NSWindow(contentRect:NSRect(origin:.zero,size:size),styleMask:[.titled,.closable,.resizable,.miniaturizable],backing:.buffered,defer:false)
        window.title = "Kontur"
        window.isReleasedWhenClosed = false
        window.minSize = NSSize(width:800,height:560)
        window.center()
        window.setFrameAutosaveName("Kontur.Betrieb")
        let config = WKWebViewConfiguration()
        config.websiteDataStore = .nonPersistent()
        web = WKWebView(frame:NSRect(origin:.zero,size:size),configuration:config)
        web.navigationDelegate = self
        web.uiDelegate = self
        web.allowsBackForwardNavigationGestures = true
        window.contentView = web
        startup = NSTextField(labelWithString:"Kontur wird geöffnet …")
        startup.font = .systemFont(ofSize:16,weight:.medium)
        startup.textColor = .secondaryLabelColor
        startup.translatesAutoresizingMaskIntoConstraints = false
        web.addSubview(startup)
        NSLayoutConstraint.activate([startup.centerXAnchor.constraint(equalTo:web.centerXAnchor),startup.centerYAnchor.constraint(equalTo:web.centerYAnchor)])
        window.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps:true)
        start()
    }
    @objc func back(){ if web.canGoBack { web.goBack() } }
    @objc func forward(){ if web.canGoForward { web.goForward() } }
    @objc func overview(){ web.evaluateJavaScript("location.hash='uebersicht'") }
    @objc func goImport(){ web.evaluateJavaScript("location.hash='einstellungen/import'") }

    func failure(_ text:String){
        if closing || failed {return}
        failed = true
        let alert = NSAlert()
        alert.messageText = "Kontur konnte nicht gestartet werden"
        alert.informativeText = text
        alert.addButton(withTitle:"Beenden")
        alert.runModal()
        NSApp.terminate(nil)
    }
    func start() {
        guard let folder = Bundle.main.object(forInfoDictionaryKey:"KonturRoot") as? String,
              let node = Bundle.main.object(forInfoDictionaryKey:"KonturNode") as? String,
              FileManager.default.fileExists(atPath:folder+"/scripts/desktop.mjs"),
              FileManager.default.fileExists(atPath:folder+"/data/kontur.db") else {
            failure("Der Ordner Kontur-Betrieb fehlt oder wurde verschoben. Lege ihn zurück an seinen bisherigen Ort oder erstelle die App dort erneut. Es wurde kein neuer Datenbestand angelegt.")
            return
        }
        let output = Pipe()
        helper.currentDirectoryURL = URL(fileURLWithPath:folder)
        helper.executableURL = URL(fileURLWithPath:node)
        helper.arguments = ["scripts/desktop.mjs"]
        helper.standardInput = signal
        helper.standardOutput = output
        helper.standardError = FileHandle.standardError
        helper.terminationHandler = { [weak self] _ in
            DispatchQueue.main.async {
                self?.failure("Prüfe die Installation in Kontur-Betrieb, den lokalen Datenordner und Node.js. Die Anleitung findest du in ALLTAG.md.")
            }
        }
        do { try helper.run() } catch { failure("Node.js konnte nicht gestartet werden. Prüfe den Pfad "+node);return }
        DispatchQueue.global(qos:.userInitiated).async {
            let handle = output.fileHandleForReading
            var buffer = Data()
            while true {
                let chunk = handle.availableData
                if chunk.isEmpty { break }
                buffer.append(chunk)
                while let i = buffer.firstIndex(of:10) {
                    let line = String(decoding:buffer[..<i],as:UTF8.self)
                    buffer.removeSubrange(...i)
                    if line.hasPrefix("KONTUR ") {
                        DispatchQueue.main.async { [weak self] in self?.connect(line) }
                    }
                }
            }
        }
        DispatchQueue.main.asyncAfter(deadline:.now()+35){ [weak self] in
            guard let self, self.origin == nil else { return }
            self.failure("Der lokale Dienst antwortet nicht. Bitte starte Kontur erneut.")
        }
    }
    func connect(_ line:String) {
        let fields = line.split(separator:" ")
        guard origin == nil, fields.count == 3, let port = UInt16(fields[1]), fields[2].count == 64,
              let url = URL(string:"http://127.0.0.1:\(port)/"),
              let cookie = HTTPCookie(properties:[.originURL:url,.path:"/",.name:"kontur-window",.value:String(fields[2]),HTTPCookiePropertyKey("HttpOnly"):"TRUE"]) else {return}
        origin = url
        web.configuration.websiteDataStore.httpCookieStore.setCookie(cookie){ [weak self] in
            self?.web.load(URLRequest(url:url))
        }
    }
    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        startup.removeFromSuperview()
        window.makeFirstResponder(webView)
    }
    func webView(_ webView:WKWebView,didFailProvisionalNavigation navigation:WKNavigation!,withError error:Error){
        if (error as NSError).code != NSURLErrorCancelled { failure("Das lokale Fenster konnte nicht geladen werden. "+error.localizedDescription) }
    }
    func webViewWebContentProcessDidTerminate(_ webView:WKWebView){webView.reload()}
    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction, decisionHandler: @escaping @MainActor @Sendable (WKNavigationActionPolicy) -> Void) {
        guard let url = action.request.url else {decisionHandler(.cancel);return}
        let local = url.scheme == "http" && url.host == "127.0.0.1" && url.port == origin?.port
        decisionHandler(local || url.absoluteString == "about:blank" ? .allow : .cancel)
    }
    func webView(_ webView: WKWebView, runOpenPanelWith parameters: WKOpenPanelParameters, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping @MainActor @Sendable ([URL]?) -> Void) {
        let panel = NSOpenPanel()
        panel.allowsMultipleSelection = parameters.allowsMultipleSelection
        panel.canChooseDirectories = false
        panel.beginSheetModal(for: window) { answer in completionHandler(answer == .OK ? panel.urls : nil) }
    }
    func webView(_ webView: WKWebView, decidePolicyFor response:WKNavigationResponse,decisionHandler:@escaping @MainActor @Sendable (WKNavigationResponsePolicy)->Void) {
        let content = (response.response as? HTTPURLResponse)?.value(forHTTPHeaderField:"Content-Disposition") ?? ""
        decisionHandler(content.lowercased().hasPrefix("attachment") ? .download : .allow)
    }
    func webView(_ webView:WKWebView,navigationResponse:WKNavigationResponse,didBecome download:WKDownload){ download.delegate = self }
    func download(_ download:WKDownload,decideDestinationUsing response:URLResponse,suggestedFilename:String,completionHandler:@escaping @MainActor @Sendable (URL?)->Void) {
        let panel = NSSavePanel()
        panel.nameFieldStringValue = (suggestedFilename as NSString).lastPathComponent
        panel.beginSheetModal(for:window) { answer in
            guard answer == .OK, let target = panel.url else {completionHandler(nil);return}
            let tmp = target.deletingLastPathComponent().appendingPathComponent(".kontur-\(UUID().uuidString).tmp")
            self.pending[ObjectIdentifier(download)] = (tmp,target)
            completionHandler(tmp)
        }
    }
    func downloadDidFinish(_ download:WKDownload) {
        guard let (tmp,target) = pending.removeValue(forKey:ObjectIdentifier(download)) else {return}
        do {
            try FileManager.default.setAttributes([.posixPermissions:0o600],ofItemAtPath:tmp.path)
            if FileManager.default.fileExists(atPath:target.path){
                _ = try FileManager.default.replaceItemAt(target,withItemAt:tmp)
            } else { try FileManager.default.moveItem(at:tmp,to:target) }
        } catch { try? FileManager.default.removeItem(at:tmp);NSAlert(error:error).runModal() }
    }
    func download(_ download: WKDownload, didFailWithError error: Error, resumeData: Data?) {
        if let (tmp,_) = pending.removeValue(forKey:ObjectIdentifier(download)) {try? FileManager.default.removeItem(at:tmp)}
        if (error as NSError).code != NSURLErrorCancelled { NSAlert(error:error).runModal() }
    }
    func applicationShouldTerminateAfterLastWindowClosed(_ sender:NSApplication)->Bool {true}
    func applicationWillTerminate(_ notification:Notification) {
        closing = true
        try? signal.fileHandleForWriting.close()
    }
}
let app = NSApplication.shared
let delegate = Kontur()
app.setActivationPolicy(.regular)
app.delegate = delegate
app.run()
