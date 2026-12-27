import CarPlay
import UIKit

final class CarPlayArtwork {
    static let shared = CarPlayArtwork()
    private let cache = NSCache<NSString, UIImage>()

    private init() {}

    func official() -> UIImage? {
        UIImage(named: "tosho-logo")
    }

    func apply(_ source: String, to item: CPListItem) {
        let key = source as NSString
        if let hit = cache.object(forKey: key) {
            item.setImage(hit)
            return
        }
        if let image = decodeDataUrl(source) {
            cache.setObject(image, forKey: key)
            item.setImage(image)
            return
        }
        guard let url = URL(string: source),
              let scheme = url.scheme?.lowercased(),
              scheme == "http" || scheme == "https" else { return }
        var request = URLRequest(url: url)
        request.timeoutInterval = 12
        URLSession.shared.dataTask(with: request) { [weak self, weak item] data, _, _ in
            guard let self, let data, let image = UIImage(data: data) else { return }
            self.cache.setObject(image, forKey: key)
            DispatchQueue.main.async {
                item?.setImage(image)
            }
        }.resume()
    }

    private func decodeDataUrl(_ source: String) -> UIImage? {
        guard source.hasPrefix("data:"), let comma = source.firstIndex(of: ",") else { return nil }
        let encoded = String(source[source.index(after: comma)...])
        guard let data = Data(base64Encoded: encoded, options: .ignoreUnknownCharacters) else { return nil }
        return UIImage(data: data)
    }
}

final class CarPlaySceneDelegate: UIResponder, CPTemplateApplicationSceneDelegate {
    private var interfaceController: CPInterfaceController?
    private var libraryTemplate: CPListTemplate?

    func templateApplicationScene(_ templateApplicationScene: CPTemplateApplicationScene, didConnect interfaceController: CPInterfaceController) {
        self.interfaceController = interfaceController
        CarPlayBridge.shared.scene = self
        CarPlayBridge.shared.configureNowPlaying()
        let template = CPListTemplate(title: "Tosho", sections: [])
        libraryTemplate = template
        interfaceController.setRootTemplate(template, animated: false, completion: nil)
        applyState()
        CarPlayBridge.shared.notifyConnected()
    }

    func templateApplicationScene(_ templateApplicationScene: CPTemplateApplicationScene, didDisconnectInterfaceController interfaceController: CPInterfaceController) {
        self.interfaceController = nil
        libraryTemplate = nil
        CarPlayBridge.shared.scene = nil
        CarPlayBridge.shared.disableSkipCommands()
    }

    func applyState() {
        guard let template = libraryTemplate else { return }
        guard let state = CarPlayBridge.shared.state, state.signedIn else {
            let row = CPListItem(text: "Open Tosho on your iPhone", detailText: "Sign in to see your Liked Songs and playlists.")
            template.updateSections([CPListSection(items: [row])])
            return
        }
        let logo = CarPlayArtwork.shared.official()
        let likedDetail = state.likedCount == 1 ? "1 song" : "\(state.likedCount) songs"
        let likedItem = CPListItem(text: "Liked Songs", detailText: likedDetail, image: logo)
        likedItem.handler = { [weak self] _, completion in
            self?.openSongs(kind: "liked", id: "liked", title: "Liked Songs")
            completion()
        }
        var sections: [CPListSection] = [CPListSection(items: [likedItem])]
        if !state.playlists.isEmpty {
            let items = state.playlists.map { info -> CPListItem in
                let item = CPListItem(text: info.name, detailText: info.detail)
                item.handler = { [weak self] _, completion in
                    self?.openSongs(kind: "playlist", id: info.key, title: info.name)
                    completion()
                }
                if let artwork = info.artwork, !artwork.isEmpty {
                    CarPlayArtwork.shared.apply(artwork, to: item)
                } else {
                    item.setImage(logo)
                }
                return item
            }
            sections.append(CPListSection(items: items, header: "Playlists", sectionIndexTitle: nil))
        }
        template.updateSections(sections)
    }

    private func openSongs(kind: String, id: String, title: String) {
        let template = CPListTemplate(title: title, sections: [])
        interfaceController?.pushTemplate(template, animated: true, completion: nil)
        CarPlayBridge.shared.requestSongs(kind: kind, id: id) { [weak template] songs in
            guard let template else { return }
            if songs.isEmpty {
                let row = CPListItem(text: "No songs here", detailText: nil)
                template.updateSections([CPListSection(items: [row])])
                return
            }
            let items = songs.enumerated().map { index, song -> CPListItem in
                let detail = [song.artist, song.album].filter { !$0.isEmpty }.joined(separator: " — ")
                let item = CPListItem(text: song.title, detailText: detail)
                if let artwork = song.artwork, !artwork.isEmpty {
                    CarPlayArtwork.shared.apply(artwork, to: item)
                }
                item.handler = { [weak self] _, completion in
                    CarPlayBridge.shared.play(kind: kind, id: id, index: index)
                    self?.showNowPlaying()
                    completion()
                }
                return item
            }
            template.updateSections([CPListSection(items: items)])
        }
    }

    private func showNowPlaying() {
        guard let interfaceController else { return }
        if interfaceController.topTemplate is CPNowPlayingTemplate { return }
        interfaceController.pushTemplate(CPNowPlayingTemplate.shared, animated: true, completion: nil)
    }
}
