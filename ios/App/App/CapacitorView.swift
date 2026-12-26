import SwiftUI
import Capacitor

public struct CapacitorView: UIViewControllerRepresentable {
    public func makeUIViewController(context: Context) -> ToshoBridgeViewController {
        ToshoBridgeViewController()
    }

    public func updateUIViewController(_ vc: ToshoBridgeViewController, context: Context) {}
}

public final class ToshoBridgeViewController: CAPBridgeViewController {
    override public func capacitorDidLoad() {
        bridge?.registerPluginInstance(CastPlugin())
    }
}
