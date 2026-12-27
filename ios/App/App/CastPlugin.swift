import Foundation
import Capacitor
import UIKit
import AVKit
import AVFoundation
import Network
import Security

private let castConnectionNS = "urn:x-cast:com.google.cast.tp.connection"
private let castHeartbeatNS = "urn:x-cast:com.google.cast.tp.heartbeat"
private let castReceiverNS = "urn:x-cast:com.google.cast.receiver"
private let castMediaNS = "urn:x-cast:com.google.cast.media"
private let castSenderId = "sender-0"
private let castReceiverId = "receiver-0"
private let castMediaAppId = "CC1AD845"

private final class GoogleCastClient {
    private let host: String
    private let port: UInt16
    private let queue = DispatchQueue(label: "app.tosho.cast.client")
    private var connection: NWConnection?
    private var buffer = Data()
    private var transportId: String?
    private var sessionId: String = ""
    private var mediaSessionId: Int?
    private var requestId = 1
    private var receiverRequestId = 1
    private var connected = false
    private var closed = false
    private var connectCompletion: ((String?) -> Void)?
    private var launchTimer: DispatchWorkItem?
    private var heartbeat: DispatchSourceTimer?
    private var loadedSongId: String?
    private var tvState = "IDLE"
    private var tvPosition: Double = 0
    private var tvPositionAt = Date()
    private var lastState: [String: Any]?
    var onStopped: (() -> Void)?

    init(host: String, port: UInt16) {
        self.host = host
        self.port = port
        self.requestId = Int.random(in: 1000...9999)
        self.receiverRequestId = self.requestId
    }

    func connect(completion: @escaping (String?) -> Void) {
        queue.async { [weak self] in
            guard let self = self else { return }
            self.connectCompletion = completion
            let tls = NWProtocolTLS.Options()
            sec_protocol_options_set_verify_block(
                tls.securityProtocolOptions,
                { _, _, complete in complete(true) },
                DispatchQueue.global()
            )
            let params = NWParameters(tls: tls, tcp: NWProtocolTCP.Options())
            params.allowLocalEndpointReuse = true
            let connection = NWConnection(
                host: NWEndpoint.Host(self.host),
                port: NWEndpoint.Port(rawValue: self.port) ?? NWEndpoint.Port(rawValue: 8009)!,
                using: params
            )
            self.connection = connection
            connection.stateUpdateHandler = { [weak self] state in
                guard let self = self else { return }
                switch state {
                case .ready:
                    self.openChannels()
                case .failed(let error):
                    self.fail("Could not reach the TV. \(error.localizedDescription)")
                case .cancelled:
                    if !self.closed {
                        self.closedUnexpectedly("The connection closed.")
                    }
                default:
                    break
                }
            }
            connection.start(queue: self.queue)
            self.receive(connection)
            let timer = DispatchWorkItem { [weak self] in
                guard let self = self else { return }
                if !self.connected && !self.closed {
                    self.fail("The TV did not answer.")
                }
            }
            self.launchTimer = timer
            self.queue.asyncAfter(deadline: .now() + 12, execute: timer)
        }
    }

    func update(_ state: [String: Any]) {
        queue.async {
            self.lastState = state
            if self.connected && !self.closed {
                self.syncNow(state)
            }
        }
    }

    func disconnect() {
        queue.async {
            guard !self.closed else { return }
            if !self.sessionId.isEmpty {
                self.send(
                    namespace: castReceiverNS,
                    destination: castReceiverId,
                    payload: ["type": "STOP", "sessionId": self.sessionId]
                )
            }
            self.closeInternal(notify: false, delay: 0.2)
        }
    }

    private func openChannels() {
        send(namespace: castConnectionNS, destination: castReceiverId, payload: ["type": "CONNECT", "origin": [:]])
        receiverRequestId += 1
        send(
            namespace: castReceiverNS,
            destination: castReceiverId,
            payload: ["type": "LAUNCH", "appId": castMediaAppId, "requestId": receiverRequestId]
        )
        let timer = DispatchSource.makeTimerSource(queue: queue)
        timer.schedule(deadline: .now() + 5, repeating: 5)
        timer.setEventHandler { [weak self] in
            guard let self = self, !self.closed else { return }
            self.send(namespace: castHeartbeatNS, destination: castReceiverId, payload: ["type": "PING"])
        }
        timer.resume()
        heartbeat = timer
    }

    private func receive(_ connection: NWConnection) {
        connection.receive(minimumIncompleteLength: 1, maximumLength: 65536) { [weak self] data, _, isComplete, error in
            guard let self = self else { return }
            if let data = data, !data.isEmpty {
                self.buffer.append(data)
                self.processBuffer()
            }
            if let error = error {
                if !self.closed {
                    self.closedUnexpectedly("Connection lost: \(error.localizedDescription)")
                }
                return
            }
            if isComplete {
                if !self.closed {
                    self.closedUnexpectedly("The TV closed the connection.")
                }
                return
            }
            if !self.closed {
                self.receive(connection)
            }
        }
    }

    private func processBuffer() {
        while buffer.count >= 4 {
            let length = buffer.prefix(4).reduce(0) { ($0 << 8) | Int($1) }
            if length <= 0 || length > 1_000_000 {
                buffer = Data()
                return
            }
            if buffer.count < 4 + length { return }
            let body = buffer.subdata(in: 4..<(4 + length))
            buffer = buffer.subdata(in: (4 + length)..<buffer.count)
            handle(body)
        }
    }

    private func handle(_ body: Data) {
        var offset = 0
        var namespace = ""
        var source = ""
        var payload = ""
        while offset < body.count {
            let (key, next) = readVarint(body, offset)
            offset = next
            let field = Int(key >> 3)
            let wire = Int(key & 7)
            if wire == 0 {
                let (_, after) = readVarint(body, offset)
                offset = after
            } else if wire == 2 {
                let (size, after) = readVarint(body, offset)
                offset = after
                let end = offset + Int(size)
                if end > body.count { return }
                let text = String(data: body.subdata(in: offset..<end), encoding: .utf8) ?? ""
                offset = end
                if field == 2 { source = text }
                else if field == 4 { namespace = text }
                else if field == 6 { payload = text }
            } else if wire == 1 {
                offset += 8
            } else if wire == 5 {
                offset += 4
            } else {
                return
            }
        }
        guard !namespace.isEmpty, !payload.isEmpty,
            let data = payload.data(using: .utf8),
            let json = try? JSONSerialization.jsonObject(with: data) as? [String: Any]
        else { return }
        if namespace == castHeartbeatNS {
            if (json["type"] as? String) == "PING" {
                send(namespace: castHeartbeatNS, destination: source, payload: ["type": "PONG"])
            }
            return
        }
        if namespace == castConnectionNS {
            if (json["type"] as? String) == "CLOSE", source == transportId {
                closedUnexpectedly("The TV stopped the player.")
            }
            return
        }
        if namespace == castReceiverNS {
            if (json["type"] as? String) == "LAUNCH_ERROR" {
                fail(json["reason"] as? String ?? "The TV refused to open the player.")
                return
            }
            if let status = json["status"] as? [String: Any],
                let apps = status["applications"] as? [[String: Any]] {
                if transportId == nil,
                    let app = apps.first(where: { ($0["appId"] as? String) == castMediaAppId }) {
                    adopt(app)
                } else if transportId != nil && !sessionId.isEmpty,
                    !apps.contains(where: { ($0["appId"] as? String) == castMediaAppId }) {
                    closedUnexpectedly("The TV stopped the player.")
                }
            }
            return
        }
        if namespace == castMediaNS {
            if let status = json["status"] as? [[String: Any]], let first = status.first {
                applyStatus(first)
            }
        }
    }

    private func adopt(_ app: [String: Any]) {
        guard let transport = app["transportId"] as? String else { return }
        transportId = transport
        if let session = app["sessionId"] {
            sessionId = "\(session)"
        }
        send(namespace: castConnectionNS, destination: transport, payload: ["type": "CONNECT", "origin": [:]])
        launchTimer?.cancel()
        launchTimer = nil
        connected = true
        let completion = connectCompletion
        connectCompletion = nil
        completion?(nil)
        if let state = lastState {
            syncNow(state)
        }
    }

    private func syncNow(_ state: [String: Any]) {
        guard let transport = transportId, !closed else { return }
        guard let songId = state["songId"] as? String, !songId.isEmpty else { return }
        guard let url = state["url"] as? String, !url.isEmpty else { return }
        let isPlaying = state["isPlaying"] as? Bool ?? false
        let currentTime = max(0, state["currentTime"] as? Double ?? 0)
        let duration = state["duration"] as? Double ?? 0
        if loadedSongId != songId {
            loadedSongId = songId
            requestId += 1
            var metadata: [String: Any] = [
                "metadataType": 0,
                "title": state["title"] as? String ?? "",
                "artist": state["artist"] as? String ?? "",
                "albumName": state["album"] as? String ?? ""
            ]
            if let cover = state["coverUrl"] as? String, !cover.isEmpty {
                metadata["images"] = [["url": cover]]
            }
            var media: [String: Any] = [
                "contentId": url,
                "contentUrl": url,
                "streamType": "BUFFERED",
                "contentType": state["contentType"] as? String ?? "audio/mpeg",
                "metadata": metadata
            ]
            if duration > 0 {
                media["duration"] = duration
            }
            send(
                namespace: castMediaNS,
                destination: transport,
                payload: [
                    "type": "LOAD",
                    "media": media,
                    "autoplay": isPlaying,
                    "currentTime": currentTime,
                    "requestId": requestId
                ]
            )
            tvState = isPlaying ? "PLAYING" : "PAUSED"
            tvPosition = currentTime
            tvPositionAt = Date()
            return
        }
        if isPlaying && tvState != "PLAYING" && tvState != "LOADING" && tvState != "BUFFERING" {
            let position = expectedPosition()
            requestId += 1
            var payload = mediaControl("PLAY")
            payload["requestId"] = requestId
            send(namespace: castMediaNS, destination: transport, payload: payload)
            tvState = "PLAYING"
            tvPosition = position
            tvPositionAt = Date()
        } else if !isPlaying && tvState == "PLAYING" {
            let position = expectedPosition()
            requestId += 1
            var payload = mediaControl("PAUSE")
            payload["requestId"] = requestId
            send(namespace: castMediaNS, destination: transport, payload: payload)
            tvState = "PAUSED"
            tvPosition = position
            tvPositionAt = Date()
        }
        let expected = expectedPosition()
        if abs(expected - currentTime) > 3.0 {
            requestId += 1
            var payload = mediaControl("SEEK")
            payload["requestId"] = requestId
            payload["currentTime"] = currentTime
            send(namespace: castMediaNS, destination: transport, payload: payload)
            tvPosition = currentTime
            tvPositionAt = Date()
        }
    }

    private func expectedPosition() -> Double {
        let base = tvState == "PLAYING" ? tvPosition + Date().timeIntervalSince(tvPositionAt) : tvPosition
        return max(0, base)
    }

    private func mediaControl(_ type: String) -> [String: Any] {
        var payload: [String: Any] = ["type": type]
        if let media = mediaSessionId {
            payload["mediaSessionId"] = media
        }
        return payload
    }

    private func applyStatus(_ status: [String: Any]) {
        if let media = status["mediaSessionId"] as? NSNumber {
            mediaSessionId = media.intValue
        }
        if let state = status["playerState"] as? String, !state.isEmpty {
            tvState = state
        }
        if let time = status["currentTime"] as? NSNumber {
            tvPosition = time.doubleValue
            tvPositionAt = Date()
        }
    }

    private func send(namespace: String, destination: String, payload: [String: Any]) {
        guard let connection = connection, !closed else { return }
        guard let data = try? JSONSerialization.data(withJSONObject: payload),
            let text = String(data: data, encoding: .utf8)
        else { return }
        var message = Data()
        message.append(contentsOf: encodeVarintField(1, 0))
        message.append(contentsOf: encodeStringField(2, castSenderId))
        message.append(contentsOf: encodeStringField(3, destination))
        message.append(contentsOf: encodeStringField(4, namespace))
        message.append(contentsOf: encodeVarintField(5, 0))
        message.append(contentsOf: encodeStringField(6, text))
        var frame = Data()
        var length = UInt32(message.count).bigEndian
        withUnsafeBytes(of: &length) { frame.append(contentsOf: $0) }
        frame.append(message)
        connection.send(content: frame, completion: .contentProcessed { _ in })
    }

    private func encodeVarint(_ value: Int) -> [UInt8] {
        var current = UInt64(max(0, value))
        var bytes: [UInt8] = []
        while current >= 0x80 {
            bytes.append(UInt8(current & 0x7f) | 0x80)
            current >>= 7
        }
        bytes.append(UInt8(current))
        return bytes
    }

    private func encodeVarintField(_ field: Int, _ value: Int) -> [UInt8] {
        encodeVarint((field << 3) | 0) + encodeVarint(value)
    }

    private func encodeStringField(_ field: Int, _ text: String) -> [UInt8] {
        let bytes = Array(text.utf8)
        return encodeVarint((field << 3) | 2) + encodeVarint(bytes.count) + bytes
    }

    private func readVarint(_ data: Data, _ start: Int) -> (UInt64, Int) {
        var result: UInt64 = 0
        var shift: UInt64 = 0
        var offset = start
        while offset < data.count {
            let byte = UInt64(data[offset])
            offset += 1
            result |= (byte & 0x7f) << shift
            if byte & 0x80 == 0 {
                return (result, offset)
            }
            shift += 7
            if shift > 63 { break }
        }
        return (result, offset)
    }

    private func fail(_ message: String) {
        let wasConnected = connected
        if let completion = connectCompletion {
            connectCompletion = nil
            completion(message)
        }
        closeInternal(notify: wasConnected, delay: 0)
    }

    private func closedUnexpectedly(_ message: String) {
        if connectCompletion != nil {
            fail(message)
            return
        }
        closeInternal(notify: connected, delay: 0)
    }

    private func closeInternal(notify: Bool, delay: Double) {
        if closed { return }
        closed = true
        connected = false
        launchTimer?.cancel()
        launchTimer = nil
        heartbeat?.cancel()
        heartbeat = nil
        let active = connection
        connection = nil
        if let completion = connectCompletion {
            connectCompletion = nil
            completion("The connection closed.")
        }
        if delay > 0 {
            queue.asyncAfter(deadline: .now() + delay) {
                active?.cancel()
            }
        } else {
            active?.cancel()
        }
        if notify {
            DispatchQueue.main.async { [weak self] in
                self?.onStopped?()
            }
        }
    }
}

@objc(CastPlugin)
public class CastPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "CastPlugin"
    public let jsName = "CastPlugin"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "showRoutePicker", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "hideRoutePicker", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "getConnectInfo", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "connectCast", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "disconnectCast", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "syncCast", returnType: CAPPluginReturnPromise)
    ]

    private var overlay: UIView?
    private var castClient: GoogleCastClient?
    private var browser: NetServiceBrowser?
    private var services: [String: NetService] = [:]
    private var discovered: [String: [String: Any]] = [:]
    private var discoveryStop: DispatchWorkItem?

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
            title.text = "Bluetooth & AirPlay"
            title.textColor = UIColor(red: 0.96, green: 0.93, blue: 0.98, alpha: 1)
            title.font = UIFont.boldSystemFont(ofSize: 18)
            title.translatesAutoresizingMaskIntoConstraints = false
            card.addSubview(title)

            let hint = UILabel()
            hint.text = "Tap the icon, then pick a Bluetooth speaker, AirPlay device, TV or iPhone speaker."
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

    @objc func getConnectInfo(_ call: CAPPluginCall) {
        DispatchQueue.main.async { [weak self] in
            guard let self = self else {
                call.resolve([:])
                return
            }
            self.startDiscovery()
            var payload: [String: Any] = [:]
            payload["output"] = self.currentOutput()
            payload["devices"] = Array(self.discovered.values)
            payload["connected"] = self.castClient != nil
            call.resolve(payload)
        }
    }

    @objc func connectCast(_ call: CAPPluginCall) {
        let host = (call.getString("host") ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        let port = call.getInt("port") ?? 8009
        guard !host.isEmpty else {
            call.reject("This TV has no network address.")
            return
        }
        DispatchQueue.main.async { [weak self] in
            guard let self = self else {
                call.reject("The app is not ready.")
                return
            }
            self.castClient?.disconnect()
            let client = GoogleCastClient(host: host, port: UInt16(clamping: port))
            self.castClient = client
            client.onStopped = { [weak self, weak client] in
                guard let self = self else { return }
                if self.castClient === client {
                    self.castClient = nil
                    self.notifyListeners("castStopped", data: [:])
                }
            }
            client.connect { error in
                DispatchQueue.main.async {
                    if let error = error {
                        if self.castClient === client {
                            self.castClient = nil
                        }
                        call.reject(error)
                    } else {
                        call.resolve()
                    }
                }
            }
        }
    }

    @objc func disconnectCast(_ call: CAPPluginCall) {
        DispatchQueue.main.async { [weak self] in
            self?.castClient?.disconnect()
            self?.castClient = nil
            call.resolve()
        }
    }

    @objc func syncCast(_ call: CAPPluginCall) {
        var state: [String: Any] = [:]
        if let song = call.getString("songId") { state["songId"] = song }
        if let url = call.getString("url") { state["url"] = url }
        if let cover = call.getString("coverUrl") { state["coverUrl"] = cover }
        if let type = call.getString("contentType") { state["contentType"] = type }
        if let title = call.getString("title") { state["title"] = title }
        if let artist = call.getString("artist") { state["artist"] = artist }
        if let album = call.getString("album") { state["album"] = album }
        state["isPlaying"] = call.getBool("isPlaying") ?? false
        state["currentTime"] = call.getDouble("currentTime") ?? 0
        state["duration"] = call.getDouble("duration") ?? 0
        castClient?.update(state)
        call.resolve()
    }

    private func currentOutput() -> [String: Any] {
        let session = AVAudioSession.sharedInstance()
        guard let port = session.currentRoute.outputs.first else {
            return ["name": "This iPhone", "kind": "speaker"]
        }
        return ["name": port.portName, "kind": outputKind(port.portType)]
    }

    private func outputKind(_ type: AVAudioSession.Port) -> String {
        switch type {
        case .bluetoothA2DP, .bluetoothHFP, .bluetoothLE:
            return "bluetooth"
        case .airPlay:
            return "airplay"
        case .carAudio:
            return "carplay"
        case .headphones, .headsetMic, .usbAudio:
            return "headphones"
        case .builtInSpeaker, .builtInReceiver:
            return "speaker"
        default:
            return "other"
        }
    }

    private func startDiscovery() {
        if browser == nil {
            let created = NetServiceBrowser()
            created.delegate = self
            browser = created
            created.searchForServices(ofType: "_googlecast._tcp.", inDomain: "local.")
        }
        discoveryStop?.cancel()
        let work = DispatchWorkItem { [weak self] in
            self?.stopDiscovery()
        }
        discoveryStop = work
        DispatchQueue.main.asyncAfter(deadline: .now() + 25, execute: work)
    }

    private func stopDiscovery() {
        browser?.stop()
        browser?.delegate = nil
        browser = nil
        for service in services.values {
            service.stop()
            service.delegate = nil
        }
        services.removeAll()
        discovered.removeAll()
    }

    private func parseTxt(_ data: Data?) -> [String: String] {
        guard let data = data else { return [:] }
        var map: [String: String] = [:]
        var index = 0
        while index < data.count {
            let length = Int(data[index])
            index += 1
            if length == 0 { continue }
            if index + length > data.count { break }
            let slice = data.subdata(in: index..<(index + length))
            let entry = String(data: slice, encoding: .utf8) ?? ""
            if let equal = entry.firstIndex(of: "=") {
                let key = entry[..<equal].lowercased()
                let value = String(entry[entry.index(after: equal)...])
                map[key] = value
            }
            index += length
        }
        return map
    }

    private func ipv4Host(_ service: NetService) -> String? {
        guard let addresses = service.addresses else { return nil }
        for data in addresses {
            let host = data.withUnsafeBytes { (pointer: UnsafeRawBufferPointer) -> String? in
                guard let base = pointer.baseAddress else { return nil }
                let addr = base.assumingMemoryBound(to: sockaddr.self)
                if addr.pointee.sa_family == sa_family_t(AF_INET) {
                    let ipv4 = base.assumingMemoryBound(to: sockaddr_in.self)
                    var value = ipv4.pointee.sin_addr
                    var buffer = [CChar](repeating: 0, count: Int(INET_ADDRSTRLEN))
                    inet_ntop(AF_INET, &value, &buffer, socklen_t(INET_ADDRSTRLEN))
                    return String(cString: buffer)
                }
                return nil
            }
            if let host = host { return host }
        }
        return nil
    }
}

extension CastPlugin: NetServiceBrowserDelegate, NetServiceDelegate {
    public func netServiceBrowser(_ browser: NetServiceBrowser, didFind service: NetService, moreComing: Bool) {
        services[service.name] = service
        service.delegate = self
        service.resolve(withTimeout: 2.0)
    }

    public func netServiceBrowser(_ browser: NetServiceBrowser, didRemove service: NetService, moreComing: Bool) {
        services.removeValue(forKey: service.name)
        discovered.removeValue(forKey: service.name)
    }

    public func netServiceDidResolveAddress(_ sender: NetService) {
        guard let host = ipv4Host(sender) else { return }
        let txt = parseTxt(sender.txtRecordData())
        let id = (txt["id"] ?? "").isEmpty ? sender.name : (txt["id"] ?? sender.name)
        let name = (txt["fn"] ?? "").isEmpty ? sender.name : (txt["fn"] ?? sender.name)
        let model = txt["md"] ?? ""
        let port = sender.port > 0 ? sender.port : 8009
        let caps = Int(txt["ca"] ?? "") ?? 0
        let kind: String
        if (caps & 32) != 0 || port != 8009 || model.lowercased().contains("group") {
            kind = "group"
        } else if (caps & 1) != 0 {
            kind = "tv"
        } else {
            kind = "speaker"
        }
        discovered[sender.name] = [
            "id": id,
            "name": name,
            "model": model,
            "host": host,
            "port": port,
            "kind": kind
        ]
    }

    public func netService(_ sender: NetService, didNotResolve errorDict: [String: NSNumber]) {
        services.removeValue(forKey: sender.name)
    }
}
