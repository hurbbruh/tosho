import Foundation
import UIKit
import Capacitor
import AVFAudio
import CallKit

@objc(AudioSessionPlugin)
public class AudioSessionPlugin: CAPPlugin, CAPBridgedPlugin, CXCallObserverDelegate {
    public let identifier = "AudioSessionPlugin"
    public let jsName = "AudioSessionPlugin"
    public let pluginMethods: [CAPPluginMethod] = []

    private var callObserver = CXCallObserver()
    private var callActive = false

    override public func load() {
        let center = NotificationCenter.default
        let session = AVAudioSession.sharedInstance()
        try? session.setCategory(.playback, mode: .default)
        if #available(iOS 17.0, *) {
            try? session.setPrefersInterruptionOnRouteDisconnect(false)
        }
        center.addObserver(self, selector: #selector(handleInterruption(_:)), name: AVAudioSession.interruptionNotification, object: session)
        center.addObserver(self, selector: #selector(handleRouteChange(_:)), name: AVAudioSession.routeChangeNotification, object: session)
        center.addObserver(self, selector: #selector(handleAppActive), name: UIApplication.didBecomeActiveNotification, object: nil)
        DispatchQueue.main.async { [weak self] in
            self?.startCallObserver()
        }
    }

    deinit {
        callObserver.setDelegate(nil, queue: nil)
        NotificationCenter.default.removeObserver(self)
    }

    private func startCallObserver() {
        callObserver.setDelegate(nil, queue: nil)
        let observer = CXCallObserver()
        observer.setDelegate(self, queue: .main)
        callObserver = observer
        updateCalls(including: nil)
    }

    @objc private func handleAppActive() {
        DispatchQueue.main.async { [weak self] in
            self?.startCallObserver()
        }
    }

    @objc private func handleInterruption(_ notification: Notification) {
        guard let info = notification.userInfo,
              let rawType = info[AVAudioSessionInterruptionTypeKey] as? UInt,
              let type = AVAudioSession.InterruptionType(rawValue: rawType) else { return }
        if type == .began {
            let rawReason = info[AVAudioSessionInterruptionReasonKey] as? UInt
            var routeLost = false
            if #available(iOS 17.0, *) {
                routeLost = rawReason == AVAudioSession.InterruptionReason.routeDisconnected.rawValue
            }
            if routeLost {
                DispatchQueue.main.async { [weak self] in
                    self?.notifyListeners("routeLost", data: [:])
                }
                return
            }
            DispatchQueue.main.async { [weak self] in
                self?.notifyListeners("interruption", data: ["phase": "began", "route": false, "kind": "audio"])
            }
            return
        }
        if type == .ended {
            CarPlayBridge.activatePlaybackSession()
            let rawOptions = info[AVAudioSessionInterruptionOptionKey] as? UInt ?? 0
            let shouldResume = AVAudioSession.InterruptionOptions(rawValue: rawOptions).contains(.shouldResume)
            DispatchQueue.main.async { [weak self] in
                self?.notifyListeners("interruption", data: ["phase": "ended", "shouldResume": shouldResume, "kind": "audio"])
            }
        }
    }

    @objc private func handleRouteChange(_ notification: Notification) {
        guard let info = notification.userInfo,
              let rawReason = info[AVAudioSessionRouteChangeReasonKey] as? UInt,
              let reason = AVAudioSession.RouteChangeReason(rawValue: rawReason),
              reason == .oldDeviceUnavailable else { return }
        DispatchQueue.main.async { [weak self] in
            self?.notifyListeners("routeLost", data: [:])
        }
    }

    public func callObserver(_ callObserver: CXCallObserver, callChanged call: CXCall) {
        DispatchQueue.main.async { [weak self] in
            self?.updateCalls(including: call)
        }
    }

    private func updateCalls(including call: CXCall?) {
        let active = (call.map { !$0.hasEnded } ?? false) || callObserver.calls.contains { !$0.hasEnded }
        guard active != callActive else { return }
        callActive = active
        if active {
            notifyListeners("interruption", data: ["phase": "began", "route": false, "kind": "call"])
        } else {
            notifyListeners("interruption", data: ["phase": "ended", "shouldResume": true, "kind": "call"])
        }
    }
}
