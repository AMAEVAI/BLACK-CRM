import AppKit
import WebKit
import Security

let item: [String:Any] = [
    kSecClass as String:kSecClassGenericPassword,
    kSecAttrService as String:"local.blackcrm.desktop.integrations",
    kSecAttrAccount as String:"Live"
]
func readConnections() -> String {
    var query=item
    query[kSecReturnData as String]=true
    var value:CFTypeRef?
    let status=SecItemCopyMatching(query as CFDictionary,&value)
    if status==errSecItemNotFound {return "{}"}
    guard status==errSecSuccess, let data=value as? Data,
          let records=(try? JSONSerialization.jsonObject(with:data)) as? [String:Any],
          let compact=try? JSONSerialization.data(withJSONObject:records) else {return "null"}
    return String(decoding:compact,as:UTF8.self)
}
func saveConnections(_ text:String) -> Bool {
    let attributes=[kSecValueData as String:Data(text.utf8)]
    let status=SecItemUpdate(item as CFDictionary,attributes as CFDictionary)
    if status==errSecItemNotFound {
        return SecItemAdd(item.merging(attributes){_,v in v} as CFDictionary,nil)==errSecSuccess
    }
    return status==errSecSuccess
}

final class Desktop: NSObject, NSApplicationDelegate, WKNavigationDelegate, WKUIDelegate, WKDownloadDelegate, WKScriptMessageHandler {
    let home = URL(string:"http://127.0.0.1:8789/")!
    let store = FileManager.default.urls(for:.applicationSupportDirectory, in:.userDomainMask)[0].appendingPathComponent("BLACK CRM")
    let child = Process()
    let input = Pipe()
    let output = Pipe()
    var quitting = false
    var started = false
    var window: NSWindow!
    var web: WKWebView!

    func menu() {
        let bar = NSMenu()
        func submenu(_ name:String) -> NSMenu {
            let item = NSMenuItem()
            bar.addItem(item)
            let menu = NSMenu(title:name)
            item.submenu = menu
            return menu
        }
        let main = submenu("BLACK CRM")
        main.addItem(withTitle:"Показать ключ владельца в Finder",action:#selector(showKey),keyEquivalent:"").target = self
        main.addItem(.separator())
        main.addItem(withTitle:"Скрыть BLACK CRM",action:#selector(NSApplication.hide(_:)),keyEquivalent:"h")
        main.addItem(withTitle:"Завершить BLACK CRM",action:#selector(NSApplication.terminate(_:)),keyEquivalent:"q")
        let edit = submenu("Правка")
        for (title,name,key) in [("Отменить","undo:","z"),("Вырезать","cut:","x"),("Копировать","copy:","c"),("Вставить","paste:","v"),("Выделить всё","selectAll:","a")] {
            edit.addItem(withTitle:title,action:Selector(name),keyEquivalent:key)
        }
        let screen = submenu("Окно")
        screen.addItem(withTitle:"Свернуть",action:#selector(NSWindow.performMiniaturize(_:)),keyEquivalent:"m")
        screen.addItem(withTitle:"Закрыть окно",action:#selector(NSWindow.performClose(_:)),keyEquivalent:"w")
        screen.addItem(withTitle:"Обновить",action:#selector(reloadPage),keyEquivalent:"r").target=self
        screen.addItem(withTitle:"Печать",action:#selector(printPage),keyEquivalent:"p").target=self
        NSApp.mainMenu = bar
    }
    @objc func showKey() {
        NSWorkspace.shared.activateFileViewerSelecting([store.appendingPathComponent("owner.key")])
    }
    @objc func reloadPage() { if started { web.reload() } }
    @objc func printPage() {
        let info = NSPrintInfo.shared.copy() as! NSPrintInfo
        info.horizontalPagination = .fit
        web.printOperation(with:info).runModal(for:window,delegate:nil,didRun:nil,contextInfo:nil)
    }
    func userContentController(_ controller:WKUserContentController,didReceive message:WKScriptMessage) {
        if message.name == "printPage" { printPage() }
    }
    func fail(_ reason:String) {
        guard !quitting else { return }
        quitting = true
        let alert = NSAlert()
        alert.messageText = "BLACK CRM"
        alert.informativeText = reason
        alert.runModal()
        NSApp.terminate(nil)
    }
    func applicationDidFinishLaunching(_ notification:Notification) {
        menu()
        let frame = NSScreen.main!.visibleFrame
        let size = NSSize(width:min(1460,frame.width*0.95),height:min(960,frame.height*0.94))
        window = NSWindow(contentRect:NSRect(origin:.zero,size:size),styleMask:[.titled,.resizable,.miniaturizable,.closable],backing:.buffered,defer:false)
        window.title="BLACK CRM"
        window.isReleasedWhenClosed=false
        window.minSize=NSSize(width:435,height:540)
        window.center()
        window.setFrameAutosaveName("BlackWorkspace")
        let config=WKWebViewConfiguration()
        config.userContentController.add(self,name:"printPage")
        config.userContentController.addUserScript(WKUserScript(source:"window.print=()=>window.webkit.messageHandlers.printPage.postMessage(null)",injectionTime:.atDocumentStart,forMainFrameOnly:true))
        web=WKWebView(frame:.zero,configuration:config)
        web.uiDelegate=self
        web.navigationDelegate=self
        window.contentView=web
        window.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps:true)
        do {
            try FileManager.default.createDirectory(at:store,withIntermediateDirectories:true,attributes:[.posixPermissions:0o700])
            child.currentDirectoryURL=store
            child.executableURL=Bundle.main.executableURL!.deletingLastPathComponent().appendingPathComponent("node")
            child.arguments=[Bundle.main.resourceURL!.appendingPathComponent("desktop.mjs").path]
            child.environment=["HOME":NSHomeDirectory(),"PATH":"/usr/bin:/bin"]
            child.standardInput=input
            child.standardOutput=output
            child.standardError=FileHandle.nullDevice
            child.terminationHandler={ task in
                DispatchQueue.main.async {
                    self.fail(task.terminationStatus==48 ? "Порт 8789 уже занят. Остановите прежний сервер BLACK CRM и откройте приложение снова." : "Локальный сервер остановлен. Проверьте права на папку данных и настройки .dev.vars.")
                }
            }
            try child.run()
            input.fileHandleForWriting.write(Data((readConnections()+"\n").utf8))
            DispatchQueue.global().async {
                var buffer=Data()
                while true {
                    let bytes=self.output.fileHandleForReading.availableData
                    if bytes.isEmpty {return}
                    buffer.append(bytes)
                    while let end=buffer.firstIndex(of:10) {
                        let line=String(decoding:buffer[..<end],as:UTF8.self)
                        buffer.removeSubrange(...end)
                        if line=="READY" {
                            DispatchQueue.main.async {
                                self.started=true
                                self.web.load(URLRequest(url:self.home))
                            }
                        } else if line.hasPrefix("SAVE ") {
                            let ok=saveConnections(String(line.dropFirst(5)))
                            try? self.input.fileHandleForWriting.write(contentsOf:Data((ok ? "OK\n":"ERROR\n").utf8))
                        }
                    }
                }
            }
            DispatchQueue.main.asyncAfter(deadline:.now()+20) { if !self.started {self.fail("Сервер не запустился за 20 секунд.")} }
        } catch { fail(error.localizedDescription) }
    }
    func applicationShouldHandleReopen(_ sender:NSApplication,hasVisibleWindows flag:Bool)->Bool {
        window.makeKeyAndOrderFront(nil)
        return true
    }
    func applicationWillTerminate(_ notification:Notification) {
        quitting=true
        input.fileHandleForWriting.closeFile()
        if child.isRunning {child.terminate();child.waitUntilExit()}
    }
    func webView(_ webView:WKWebView,decidePolicyFor action:WKNavigationAction,decisionHandler:@escaping(WKNavigationActionPolicy)->Void) {
        guard let u=action.request.url else {decisionHandler(.cancel);return}
        if action.navigationType == .linkActivated, u.scheme=="https",
           ["dashboard.stripe.com","developers.hubspot.com","docs.slack.dev","developers.cloudflare.com"].contains(u.host ?? "") {
            decisionHandler(.cancel)
            NSWorkspace.shared.open(u)
            return
        }
        if u.scheme=="blob" && action.shouldPerformDownload {decisionHandler(.download);return}
        decisionHandler(u.host==home.host && u.port==home.port && u.scheme=="http" ? .allow:.cancel)
    }
    func webView(_ webView:WKWebView,navigationAction:WKNavigationAction,didBecome download:WKDownload) {download.delegate=self}
    func download(_ download:WKDownload,decideDestinationUsing response:URLResponse,suggestedFilename:String,completionHandler:@escaping(URL?)->Void) {
        let panel=NSSavePanel()
        panel.nameFieldStringValue="BLACK CRM.csv"
        panel.beginSheetModal(for:window){ result in completionHandler(result == .OK ? panel.url:nil) }
    }
    func webView(_ webView:WKWebView,runOpenPanelWith parameters:WKOpenPanelParameters,initiatedByFrame frame:WKFrameInfo,completionHandler:@escaping([URL]?)->Void) {
        let panel=NSOpenPanel()
        panel.beginSheetModal(for:window){ result in completionHandler(result == .OK ? panel.urls:nil) }
    }
}
let app=NSApplication.shared
let delegate=Desktop()
app.delegate=delegate
app.setActivationPolicy(.regular)
app.run()
