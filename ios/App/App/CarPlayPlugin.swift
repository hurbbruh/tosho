import Foundation
import Capacitor

@objc(CarPlayPlugin)
public class CarPlayPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "CarPlayPlugin"
    public let jsName = "CarPlayPlugin"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "updateState", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "deliverSongs", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "activateSession", returnType: CAPPluginReturnPromise)
    ]

    override public func load() {
        CarPlayBridge.shared.attach(plugin: self)
    }

    @objc func updateState(_ call: CAPPluginCall) {
        if let state = call.getString("state") {
            CarPlayBridge.shared.updateState(from: state)
        }
        call.resolve()
    }

    @objc func deliverSongs(_ call: CAPPluginCall) {
        let requestId = call.getString("requestId") ?? ""
        let songs = call.getString("songs") ?? "[]"
        CarPlayBridge.shared.deliverSongs(requestId: requestId, json: songs)
        call.resolve()
    }

    @objc func activateSession(_ call: CAPPluginCall) {
        CarPlayBridge.activatePlaybackSession()
        call.resolve()
    }
}
