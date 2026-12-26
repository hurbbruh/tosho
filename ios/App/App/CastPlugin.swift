import Foundation
import Capacitor
import UIKit
import AVKit

@objc(CastPlugin)
public class CastPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "CastPlugin"
    public let jsName = "CastPlugin"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "showRoutePicker", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "hideRoutePicker", returnType: CAPPluginReturnPromise)
    ]

    private var overlay: UIView?

    deinit {
        if Thread.isMainThread {
            overlay?.removeFromSuperview()
        } else {
            DispatchQueue.main.async { [weak overlay] in
                overlay?.removeFromSuperview()
            }
        }
    }

    @objc func showRoutePicker(_ call: CAPPluginCall) {
        DispatchQueue.main.async { [weak self] in
            guard let self = self, let host = self.bridge?.viewController?.view else {
                call.reject("The app window is not ready.")
                return
            }
            self.closeOverlay()

            let panel = UIView(frame: host.bounds)
            panel.autoresizingMask = [.flexibleWidth, .flexibleHeight]
            panel.backgroundColor = UIColor(white: 0, alpha: 0.45)

            let card = UIView()
            card.translatesAutoresizingMaskIntoConstraints = false
            card.backgroundColor = UIColor(red: 0.10, green: 0.07, blue: 0.14, alpha: 1)
            card.layer.cornerRadius = 18
            panel.addSubview(card)

            let title = UILabel()
            title.text = "Play with AirPlay"
            title.textColor = UIColor(red: 0.96, green: 0.93, blue: 0.98, alpha: 1)
            title.font = UIFont.boldSystemFont(ofSize: 18)
            title.translatesAutoresizingMaskIntoConstraints = false
            card.addSubview(title)

            let hint = UILabel()
            hint.text = "Tap the AirPlay icon, then pick a TV or speaker on the same Wi-Fi network."
            hint.textColor = UIColor(red: 0.66, green: 0.61, blue: 0.72, alpha: 1)
            hint.font = UIFont.systemFont(ofSize: 14)
            hint.numberOfLines = 0
            hint.translatesAutoresizingMaskIntoConstraints = false
            card.addSubview(hint)

            let picker = AVRoutePickerView(frame: .zero)
            picker.translatesAutoresizingMaskIntoConstraints = false
            picker.tintColor = UIColor(red: 0.96, green: 0.93, blue: 0.98, alpha: 1)
            picker.activeTintColor = UIColor(red: 1.0, green: 0.71, blue: 0.33, alpha: 1)
            picker.prioritizesVideoDevices = false
            card.addSubview(picker)

            let done = UIButton(type: .system)
            done.setTitle("Done", for: .normal)
            done.setTitleColor(UIColor(red: 1.0, green: 0.71, blue: 0.33, alpha: 1), for: .normal)
            done.titleLabel?.font = UIFont.boldSystemFont(ofSize: 16)
            done.translatesAutoresizingMaskIntoConstraints = false
            done.addTarget(self, action: #selector(self.closeOverlay), for: .touchUpInside)
            card.addSubview(done)

            let maxWidth = card.widthAnchor.constraint(lessThanOrEqualToConstant: 420)
            maxWidth.priority = .defaultHigh

            NSLayoutConstraint.activate([
                card.centerXAnchor.constraint(equalTo: panel.centerXAnchor),
                card.centerYAnchor.constraint(equalTo: panel.centerYAnchor),
                card.widthAnchor.constraint(equalTo: panel.widthAnchor, multiplier: 0.86),
                maxWidth,
                title.topAnchor.constraint(equalTo: card.topAnchor, constant: 20),
                title.leadingAnchor.constraint(equalTo: card.leadingAnchor, constant: 20),
                title.trailingAnchor.constraint(lessThanOrEqualTo: card.trailingAnchor, constant: -20),
                hint.topAnchor.constraint(equalTo: title.bottomAnchor, constant: 8),
                hint.leadingAnchor.constraint(equalTo: card.leadingAnchor, constant: 20),
                hint.trailingAnchor.constraint(equalTo: card.trailingAnchor, constant: -20),
                picker.topAnchor.constraint(equalTo: hint.bottomAnchor, constant: 16),
                picker.centerXAnchor.constraint(equalTo: card.centerXAnchor),
                picker.widthAnchor.constraint(equalToConstant: 52),
                picker.heightAnchor.constraint(equalToConstant: 52),
                done.topAnchor.constraint(equalTo: picker.bottomAnchor, constant: 8),
                done.trailingAnchor.constraint(equalTo: card.trailingAnchor, constant: -20),
                done.heightAnchor.constraint(equalToConstant: 44),
                done.bottomAnchor.constraint(equalTo: card.bottomAnchor, constant: -12)
            ])

            host.addSubview(panel)
            self.overlay = panel
            call.resolve()
        }
    }

    @objc func hideRoutePicker(_ call: CAPPluginCall) {
        DispatchQueue.main.async { [weak self] in
            self?.closeOverlay()
            call.resolve()
        }
    }

    @objc private func closeOverlay() {
        if Thread.isMainThread {
            overlay?.removeFromSuperview()
            overlay = nil
        } else {
            DispatchQueue.main.async { [weak self] in
                self?.overlay?.removeFromSuperview()
                self?.overlay = nil
            }
        }
    }
}
