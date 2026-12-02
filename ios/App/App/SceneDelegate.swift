import UIKit
import Capacitor

class SceneDelegate: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?

    func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options connectionOptions: UIScene.ConnectionOptions) {
        guard let windowScene = scene as? UIWindowScene else { return }

        window = UIWindow(windowScene: windowScene)
        window?.rootViewController = AppViewController()
        window?.makeKeyAndVisible()

        SceneDelegateProxy.shared.scene(scene, willConnectTo: session, options: connectionOptions)
    }

    func scene(_ scene: UIScene, openURLContexts URLContexts: Set<UIOpenURLContext>) {
        SceneDelegateProxy.shared.scene(scene, openURLContexts: URLContexts)
    }

    func scene(_ scene: UIScene, continue userActivity: NSUserActivity) {
        SceneDelegateProxy.shared.scene(scene, continue: userActivity)
    }
}

// The web view's controller: registers the app's plugin, turns off zoom, and matches the page's
// background (light or dark) so nothing flashes while it loads.
class AppViewController: CAPBridgeViewController {
    private static let pageBackground = UIColor { traits in
        traits.userInterfaceStyle == .dark
            ? UIColor(red: 20 / 255, green: 20 / 255, blue: 18 / 255, alpha: 1)     // #141412
            : UIColor(red: 246 / 255, green: 244 / 255, blue: 239 / 255, alpha: 1)  // #F6F4EF
    }

    override func capacitorDidLoad() {
        bridge?.registerPluginInstance(AppPlugin())
        view.backgroundColor = AppViewController.pageBackground
        webView?.isOpaque = false
        webView?.backgroundColor = AppViewController.pageBackground
        webView?.scrollView.backgroundColor = AppViewController.pageBackground
        webView?.scrollView.minimumZoomScale = 1   // no pinch-zoom
        webView?.scrollView.maximumZoomScale = 1
        webView?.scrollView.bouncesZoom = false
        webView?.scrollView.alwaysBounceHorizontal = false   // only ever scroll up and down
    }
}
