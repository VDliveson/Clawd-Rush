// Claude Rush for iPhone/iPad: the same game (clawd-3d.html + rush/ + vendor/), bundled offline and run full screen in a web view.
// The files are copied into the app at build time (see the "Copy game" build phase), so edits to the game show up on the next build.
import SwiftUI
import UniformTypeIdentifiers
import WebKit

@main
struct ClaudeRushApp: App {
    @UIApplicationDelegateAdaptor(AppDelegate.self) private var appDelegate

    var body: some Scene {
        WindowGroup {
            GameView()
                .ignoresSafeArea()
                .statusBarHidden()
                .persistentSystemOverlays(.hidden) // keeps the home indicator out of the way while playing
        }
    }
}

struct GameView: UIViewRepresentable {
    func makeUIView(context: Context) -> WKWebView {
        let config = WKWebViewConfiguration()
        config.setURLSchemeHandler(BundledFiles(), forURLScheme: "app") // ES modules won't load from file://, so serve the bundle from app://
        config.userContentController.add(Orientation(), name: "orientation")
        config.allowsInlineMediaPlayback = true
        config.mediaTypesRequiringUserActionForPlayback = []
        let web = WKWebView(frame: .zero, configuration: config)
        web.isOpaque = false
        web.backgroundColor = .black
        web.scrollView.isScrollEnabled = false
        web.scrollView.bounces = false
        web.scrollView.contentInsetAdjustmentBehavior = .never
        context.coordinator.web = web
        web.scrollView.delegate = context.coordinator // the page never scrolls, except to lift a text field above the keyboard
        web.load(URLRequest(url: URL(string: "app://game/clawd-3d.html")!))
        return web
    }

    func updateUIView(_ web: WKWebView, context: Context) {}

    func makeCoordinator() -> Pin { Pin() }

    final class Pin: NSObject, UIScrollViewDelegate {
        private var keyboard = false
        weak var web: WKWebView?
        override init() {
            super.init()
            let nc = NotificationCenter.default
            nc.addObserver(forName: UIResponder.keyboardWillShowNotification, object: nil, queue: .main) { [weak self] note in
                guard let self, let web = self.web, let kb = note.userInfo?[UIResponder.keyboardFrameEndUserInfoKey] as? CGRect else { return }
                self.keyboard = true
                web.evaluateJavaScript("document.activeElement.getBoundingClientRect().bottom") { r, _ in // lift the page just enough to show the field
                    let lift = max(0, ((r as? Double) ?? 0) + 24 - (web.bounds.height - kb.height))
                    web.scrollView.contentInset.bottom = lift
                    web.scrollView.setContentOffset(CGPoint(x: 0, y: lift), animated: true)
                }
            }
            nc.addObserver(forName: UIResponder.keyboardWillHideNotification, object: nil, queue: .main) { [weak self] _ in
                guard let self, let s = self.web?.scrollView else { return }
                self.keyboard = false
                s.contentInset = .zero
                s.contentOffset = .zero // put the page back where it was
            }
        }
        func scrollViewDidScroll(_ s: UIScrollView) { if !keyboard && s.contentOffset != .zero { s.contentOffset = .zero } }
        func viewForZooming(in s: UIScrollView) -> UIView? { nil }
    }
}

/// iPhone orientation follows the camera view the game reports: side view = landscape only, chase / 1st person = portrait only.
final class AppDelegate: NSObject, UIApplicationDelegate {
    func application(_ application: UIApplication, supportedInterfaceOrientationsFor window: UIWindow?) -> UIInterfaceOrientationMask {
        UIDevice.current.userInterfaceIdiom == .pad ? .all : Orientation.allowed
    }
}

final class Orientation: NSObject, WKScriptMessageHandler {
    static var allowed: UIInterfaceOrientationMask = .portrait // app opens in portrait; the game asks for landscape when side view is picked

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        let want: UIInterfaceOrientationMask = message.body as? String == "portrait" ? .portrait : .landscape
        guard want != Self.allowed, let scene = message.webView?.window?.windowScene else { return }
        Self.allowed = want
        scene.keyWindow?.rootViewController?.setNeedsUpdateOfSupportedInterfaceOrientations()
        scene.requestGeometryUpdate(.iOS(interfaceOrientations: want)) // turn the screen now, whichever way the phone is held
    }
}

/// Serves files from the app bundle's game/ folder; anything outside it or missing is a 404.
final class BundledFiles: NSObject, WKURLSchemeHandler {
    private let root = Bundle.main.resourceURL!.appendingPathComponent("game").standardizedFileURL

    func webView(_ webView: WKWebView, start task: WKURLSchemeTask) {
        guard let url = task.request.url else { return }
        let file = root.appendingPathComponent(url.path).standardizedFileURL
        let data = file.path.hasPrefix(root.path + "/") ? try? Data(contentsOf: file) : nil
        let type = UTType(filenameExtension: file.pathExtension)?.preferredMIMEType ?? "application/octet-stream"
        let response = HTTPURLResponse(url: url, statusCode: data == nil ? 404 : 200, httpVersion: "HTTP/1.1",
                                       headerFields: ["Content-Type": type, "Content-Length": "\(data?.count ?? 0)"])!
        task.didReceive(response)
        task.didReceive(data ?? Data())
        task.didFinish()
    }

    func webView(_ webView: WKWebView, stop task: WKURLSchemeTask) {}
}
