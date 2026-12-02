// The app's own Capacitor plugin (JS name "DG", used by site/js/native.js):
//  - The coffee: a consumable StoreKit 2 purchase ("Buy me a cup of coffee"); it unlocks nothing.
//  - The record (passport and settings): a JSON file in Application Support, since iOS can purge the
//    web view's storage. Application Support is included in the phone's own iCloud or computer backup.
//  - Sharing a place: the system share sheet.
//  - Links out (news, Wikipedia): an in-app Safari sheet.
// Nothing is collected; the only network use is StoreKit, the day's page from dailygeographer.com, and the
// pages the reader chooses to open.

import UIKit
import StoreKit
import SafariServices
import Capacitor

@objc(AppPlugin)
public class AppPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "AppPlugin"
    public let jsName = "DG"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "coffeePrice", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "buyCoffee", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "readFile", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "writeFile", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "shareText", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "openLink", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "appInfo", returnType: CAPPluginReturnPromise),
    ]

    static let coffeeProduct = "com.dailygeographer.app.coffee"   // must match App Store Connect exactly
    private static var cachedProduct: Product?
    private static var lookupProblem = ""
    private var purchaseUpdates: Task<Void, Never>?

    private static let recordFiles: Set<String> = ["record.json"]
    private let files = DispatchQueue(label: "dg.files")

    override public func load() {
        // A coffee completed outside the purchase sheet (Ask to Buy approved later): finish it.
        purchaseUpdates = Task.detached {
            for await result in Transaction.updates {
                if case .verified(let transaction) = result { await transaction.finish() }
            }
        }
    }

    // MARK: The coffee

    // StoreKit can wait for minutes (or never answer) when products can't load: no network, the in-app
    // purchase not set up, the Paid Apps agreement not active. So the lookup gives up after `timeout` seconds.
    private static func productLookup(timeout: Double = 15) async -> Product? {
        if let p = cachedProduct { return p }
        let product: Product? = await withCheckedContinuation { cont in
            let once = Once()
            Task {
                do {
                    let found = try await Product.products(for: [coffeeProduct])
                    once.run {
                        lookupProblem = found.isEmpty ? "the App Store returned no product" : ""
                        cont.resume(returning: found.first)
                    }
                } catch {
                    once.run {
                        lookupProblem = "StoreKit: \(error.localizedDescription)"
                        cont.resume(returning: nil)
                    }
                }
            }
            Task {
                try? await Task.sleep(nanoseconds: UInt64(timeout * 1_000_000_000))
                once.run {
                    lookupProblem = "no answer from the App Store in \(Int(timeout)) seconds"
                    cont.resume(returning: nil)
                }
            }
        }
        if let p = product { cachedProduct = p }
        return product
    }

    @objc func coffeePrice(_ call: CAPPluginCall) {
        Task {
            if let product = await AppPlugin.productLookup() { call.resolve(["price": product.displayPrice]) }
            else { call.resolve([:]) }
        }
    }

    // { ok, cancelled?, pending?, error?, detail? }
    @objc func buyCoffee(_ call: CAPPluginCall) {
        Task {
            do {
                guard let product = await AppPlugin.productLookup() else {
                    call.resolve(["ok": false, "error": "unavailable", "detail": AppPlugin.lookupProblem])
                    return
                }
                switch try await purchase(product) {
                case .success(let verification):
                    if case .verified(let transaction) = verification {
                        await transaction.finish()   // consumable: finishing it is all there is to do
                        call.resolve(["ok": true])
                    } else {
                        call.resolve(["ok": false, "error": "unverified"])
                    }
                case .pending:
                    call.resolve(["ok": false, "pending": true])
                case .userCancelled:
                    call.resolve(["ok": false, "cancelled": true])
                @unknown default:
                    call.resolve(["ok": false])
                }
            } catch {
                call.resolve(["ok": false, "error": error.localizedDescription])
            }
        }
    }

    // A scene-based app must name its window scene for the purchase sheet (iOS 17+).
    private func purchase(_ product: Product) async throws -> Product.PurchaseResult {
        if #available(iOS 17.0, *) {
            let scene: UIScene? = await MainActor.run {
                self.bridge?.viewController?.view.window?.windowScene
                    ?? UIApplication.shared.connectedScenes.first { $0.activationState == .foregroundActive }
            }
            if let scene = scene { return try await product.purchase(confirmIn: scene) }
        }
        return try await product.purchase()
    }

    // MARK: The record

    private func recordURL(_ name: String) throws -> URL {
        let dir = try FileManager.default.url(for: .applicationSupportDirectory, in: .userDomainMask,
                                              appropriateFor: nil, create: true)
        return dir.appendingPathComponent(name)
    }

    @objc func readFile(_ call: CAPPluginCall) {
        guard let name = call.getString("name"), AppPlugin.recordFiles.contains(name) else {
            call.reject("Unknown file")
            return
        }
        files.async {
            do {
                let url = try self.recordURL(name)
                guard FileManager.default.fileExists(atPath: url.path) else {
                    call.resolve(["text": NSNull()])
                    return
                }
                call.resolve(["text": try String(contentsOf: url, encoding: .utf8)])
            } catch {
                call.reject("Could not read the record: \(error.localizedDescription)")
            }
        }
    }

    // Written whole and atomically, so an interrupted write leaves the earlier file in place.
    @objc func writeFile(_ call: CAPPluginCall) {
        guard let name = call.getString("name"), AppPlugin.recordFiles.contains(name),
              let text = call.getString("text") else {
            call.reject("Unknown file")
            return
        }
        files.async {
            do {
                try Data(text.utf8).write(to: try self.recordURL(name), options: .atomic)
                call.resolve()
            } catch {
                call.reject("Could not save the record: \(error.localizedDescription)")
            }
        }
    }

    // MARK: Sharing and links

    @objc func shareText(_ call: CAPPluginCall) {
        var items: [Any] = []
        if let text = call.getString("text"), !text.isEmpty { items.append(text) }
        if let s = call.getString("url"), let url = URL(string: s) { items.append(url) }
        DispatchQueue.main.async {
            guard let vc = self.bridge?.viewController, !items.isEmpty else {
                call.resolve(["completed": false])
                return
            }
            let sheet = UIActivityViewController(activityItems: items, applicationActivities: nil)
            sheet.completionWithItemsHandler = { _, completed, _, _ in call.resolve(["completed": completed]) }
            if let pop = sheet.popoverPresentationController {
                pop.sourceView = vc.view
                pop.sourceRect = CGRect(x: vc.view.bounds.midX, y: vc.view.bounds.midY, width: 0, height: 0)
                pop.permittedArrowDirections = []
            }
            vc.present(sheet, animated: true)
        }
    }

    // Only web links, opened in a Safari sheet over the app (the reader's own Safari settings apply).
    @objc func openLink(_ call: CAPPluginCall) {
        guard let s = call.getString("url"), let url = URL(string: s),
              let scheme = url.scheme?.lowercased(), scheme == "https" || scheme == "http" else {
            call.reject("Not a web link")
            return
        }
        DispatchQueue.main.async {
            guard let vc = self.bridge?.viewController else {
                call.reject("No window")
                return
            }
            let safari = SFSafariViewController(url: url)
            safari.dismissButtonStyle = .done
            vc.present(safari, animated: true)
            call.resolve()
        }
    }

    @objc func appInfo(_ call: CAPPluginCall) {
        let info = Bundle.main.infoDictionary ?? [:]
        call.resolve([
            "version": info["CFBundleShortVersionString"] as? String ?? "",
            "build": info["CFBundleVersion"] as? String ?? "",
        ])
    }
}

// Runs its closure the first time only (for a continuation that two tasks race to resume).
final class Once {
    private let lock = NSLock()
    private var done = false
    func run(_ body: () -> Void) {
        lock.lock()
        defer { lock.unlock() }
        if done { return }
        done = true
        body()
    }
}
