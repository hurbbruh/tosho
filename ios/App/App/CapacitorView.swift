import SwiftUI
import Capacitor
import WebKit

public struct CapacitorView: UIViewControllerRepresentable {
    public func makeUIViewController(context: Context) -> ToshoBridgeViewController {
        ToshoBridgeViewController()
    }

    public func updateUIViewController(_ vc: ToshoBridgeViewController, context: Context) {}
}

public final class ToshoBridgeViewController: CAPBridgeViewController, WKScriptMessageHandler {
    override public func viewDidLoad() {
        super.viewDidLoad()
        webView?.configuration.userContentController.add(self, name: "toshoInsets")
    }

    override public func capacitorDidLoad() {
        bridge?.registerPluginInstance(CastPlugin())
        bridge?.registerPluginInstance(AudioSessionPlugin())
        bridge?.registerPluginInstance(CarPlayPlugin())
    }

    override public func viewDidLayoutSubviews() {
        super.viewDidLayoutSubviews()
        pushInsets()
    }

    public func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        guard message.name == "toshoInsets" else { return }
        pushInsets()
    }

    private func pushInsets() {
        guard let webView = webView else { return }
        let insets = view.window?.safeAreaInsets ?? view.safeAreaInsets
        let js = "window.__toshoSetInsets && window.__toshoSetInsets(\(insets.top), \(insets.bottom), \(insets.left), \(insets.right));"
        webView.evaluateJavaScript(js, completionHandler: nil)
    }
}
