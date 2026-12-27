import Foundation
import AVFoundation
import CarPlay
import MediaPlayer

struct CarPlayLibraryState: Codable {
    var signedIn: Bool
    var likedCount: Int
    var playlists: [CarPlayPlaylistInfo]
    var shuffle: Bool
    var repeatMode: String
    var isPlaying: Bool
    var hasSong: Bool
    var title: String?
    var artist: String?
    var album: String?
    var artwork: String?
    var duration: Double?
    var elapsed: Double?
    var rate: Double?
    var queueIndex: Int?
    var queueCount: Int?

    enum CodingKeys: String, CodingKey {
        case signedIn
        case likedCount
        case playlists
        case shuffle
        case repeatMode = "repeat"
        case isPlaying
        case hasSong
        case title
        case artist
        case album
        case artwork
        case duration
        case elapsed
        case rate
        case queueIndex
        case queueCount
    }
}

struct CarPlayPlaylistInfo: Codable {
    var key: String
    var name: String
    var detail: String
    var artwork: String?
}

struct CarPlaySongInfo: Codable {
    var id: String
    var title: String
    var artist: String
    var album: String
    var artwork: String?
    var duration: Double
}

final class CarPlayBridge {
    static let shared = CarPlayBridge()

    weak var plugin: CarPlayPlugin?
    weak var scene: CarPlaySceneDelegate?
    private(set) var state: CarPlayLibraryState?
    private var songs: [String: [CarPlaySongInfo]] = [:]
    private var pending: [String: (String, ([CarPlaySongInfo]) -> Void)] = [:]
    private var nowPlayingConfigured = false
    private var remoteConfigured = false
    private var remoteTokens: [Any] = []
    private var commandNonce = 0

    private init() {}

    func attach(plugin: CarPlayPlugin) {
        self.plugin = plugin
    }

    func updateState(from json: String) {
        guard let data = json.data(using: .utf8),
              let next = try? JSONDecoder().decode(CarPlayLibraryState.self, from: data) else { return }
        DispatchQueue.main.async { [weak self] in
            guard let self else { return }
            self.state = next
            self.scene?.applyState()
        }
    }

    static func activatePlaybackSession() {
        let session = AVAudioSession.sharedInstance()
        try? session.setCategory(.playback, mode: .default)
        try? session.setActive(true)
    }

    func configureNowPlaying() {
        configureRemoteCommands()
        guard !nowPlayingConfigured else { return }
        nowPlayingConfigured = true
        let template = CPNowPlayingTemplate.shared
        let shuffleButton = CPNowPlayingShuffleButton { [weak self] _ in
            self?.toggleShuffle()
        }
        let repeatButton = CPNowPlayingRepeatButton { [weak self] _ in
            self?.cycleRepeat()
        }
        template.updateNowPlayingButtons([shuffleButton, repeatButton])
    }

    func configureRemoteCommands() {
        DispatchQueue.main.async {
            let center = MPRemoteCommandCenter.shared()
            center.playCommand.isEnabled = true
            center.pauseCommand.isEnabled = true
            center.togglePlayPauseCommand.isEnabled = true
            center.nextTrackCommand.isEnabled = true
            center.previousTrackCommand.isEnabled = true
            center.skipForwardCommand.isEnabled = true
            center.skipForwardCommand.preferredIntervals = [10]
            center.skipBackwardCommand.isEnabled = true
            center.skipBackwardCommand.preferredIntervals = [10]
            center.changePlaybackPositionCommand.isEnabled = true
            center.changeShuffleModeCommand.isEnabled = true
            center.changeRepeatModeCommand.isEnabled = true
        }
        guard !remoteConfigured else { return }
        remoteConfigured = true
        DispatchQueue.main.async { [weak self] in
            guard let self else { return }
            let center = MPRemoteCommandCenter.shared()
            self.remoteTokens.append(contentsOf: [
                center.playCommand.addTarget { [weak self] _ in
                    self?.send(command: ["action": "play"])
                    return .success
                },
                center.pauseCommand.addTarget { [weak self] _ in
                    self?.send(command: ["action": "pause"])
                    return .success
                },
                center.togglePlayPauseCommand.addTarget { [weak self] _ in
                    self?.send(command: ["action": "toggle"])
                    return .success
                },
                center.nextTrackCommand.addTarget { [weak self] _ in
                    self?.send(command: ["action": "next"])
                    return .success
                },
                center.previousTrackCommand.addTarget { [weak self] _ in
                    self?.send(command: ["action": "previous"])
                    return .success
                },
                center.skipForwardCommand.addTarget { [weak self] _ in
                    self?.send(command: ["action": "seekBy", "time": 10])
                    return .success
                },
                center.skipBackwardCommand.addTarget { [weak self] _ in
                    self?.send(command: ["action": "seekBy", "time": -10])
                    return .success
                },
                center.changePlaybackPositionCommand.addTarget { [weak self] event in
                    guard let positionEvent = event as? MPChangePlaybackPositionCommandEvent else { return .commandFailed }
                    self?.send(command: ["action": "seek", "time": positionEvent.positionTime])
                    return .success
                },
                center.changeShuffleModeCommand.addTarget { [weak self] event in
                    guard let shuffleEvent = event as? MPChangeShuffleModeCommandEvent else { return .commandFailed }
                    let active = shuffleEvent.shuffleType != .off
                    self?.send(command: ["action": "setShuffle", "active": active])
                    return .success
                },
                center.changeRepeatModeCommand.addTarget { [weak self] event in
                    guard let repeatEvent = event as? MPChangeRepeatModeCommandEvent else { return .commandFailed }
                    let mode: String
                    switch repeatEvent.repeatType {
                    case .one: mode = "one"
                    case .all: mode = "all"
                    default: mode = "off"
                    }
                    self?.send(command: ["action": "setRepeat", "mode": mode])
                    return .success
                }
            ])
        }
    }

    func disableSkipCommands() {
        DispatchQueue.main.async {
            let center = MPRemoteCommandCenter.shared()
            center.skipForwardCommand.isEnabled = false
            center.skipBackwardCommand.isEnabled = false
        }
    }

    private func toggleShuffle() {
        let next = !(state?.shuffle ?? false)
        state?.shuffle = next
        send(command: ["action": "setShuffle", "active": next])
    }

    private func cycleRepeat() {
        let current = state?.repeatMode ?? "off"
        let mode: String = current == "off" ? "all" : current == "all" ? "one" : "off"
        state?.repeatMode = mode
        send(command: ["action": "setRepeat", "mode": mode])
    }

    func send(command: [String: Any]) {
        DispatchQueue.main.async { [weak self] in
            self?.plugin?.notifyListeners("command", data: command)
        }
    }

    func notifyConnected() {
        send(command: ["action": "connected"])
    }

    func requestSongs(kind: String, id: String, completion: @escaping ([CarPlaySongInfo]) -> Void) {
        let key = kind == "liked" ? "liked" : "playlist:\(id)"
        if let hit = songs[key] {
            completion(hit)
            return
        }
        commandNonce += 1
        let requestId = "songs-\(commandNonce)"
        pending[requestId] = (key, completion)
        send(command: ["action": "loadSongs", "requestId": requestId, "kind": kind, "id": id])
        DispatchQueue.main.asyncAfter(deadline: .now() + 15) { [weak self] in
            guard let self, let waiting = self.pending.removeValue(forKey: requestId) else { return }
            waiting.1([])
        }
    }

    func deliverSongs(requestId: String, json: String) {
        let items = decodeSongs(json)
        DispatchQueue.main.async { [weak self] in
            guard let self, let waiting = self.pending.removeValue(forKey: requestId) else { return }
            self.songs[waiting.0] = items
            waiting.1(items)
        }
    }

    private func decodeSongs(_ json: String) -> [CarPlaySongInfo] {
        guard let data = json.data(using: .utf8) else { return [] }
        return (try? JSONDecoder().decode([CarPlaySongInfo].self, from: data)) ?? []
    }

    func play(kind: String, id: String, index: Int) {
        send(command: ["action": "play", "kind": kind, "id": id, "index": index])
    }
}
