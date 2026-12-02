// One-time edits to the Capacitor iOS template that the skill's patch script does not cover.
// Safe to run again. Run after `npx cap add ios` and patch-capacitor-ios.cjs.
//  - iPhone only, portrait only. No purpose strings: the app uses no location, camera, microphone or motion.
//  - the web view's controller: registers AppPlugin, no zoom, background matched to the page
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const app = join(dirname(fileURLToPath(import.meta.url)), '..', 'ios', 'App');
const edit = (file, fn) => {
  const p = join(app, file);
  const before = readFileSync(p, 'utf8');
  const after = fn(before);
  if (after !== before) writeFileSync(p, after);
};
const must = (text, needle, what) => {
  if (!text.includes(needle)) throw new Error(`${what}: expected to find ${needle}`);
};

edit('App.xcodeproj/project.pbxproj', (p) => {
  p = p.replaceAll('TARGETED_DEVICE_FAMILY = "1,2";', 'TARGETED_DEVICE_FAMILY = 1;');
  if ((p.match(/TARGETED_DEVICE_FAMILY = 1;/g) || []).length !== 2) throw new Error('pbxproj: expected 2 device-family lines');
  return p;
});

edit('App/Info.plist', (pl) => {
  pl = pl.replace(
    /\t<key>UISupportedInterfaceOrientations<\/key>\n\t<array>[\s\S]*?<\/array>\n(\t<key>UISupportedInterfaceOrientations~ipad<\/key>\n\t<array>[\s\S]*?<\/array>\n)?/,
    '\t<key>UISupportedInterfaceOrientations</key>\n\t<array>\n\t\t<string>UIInterfaceOrientationPortrait</string>\n\t</array>\n',
  );
  must(pl, '<string>UIInterfaceOrientationPortrait</string>', 'Info.plist');
  if (/Landscape|~ipad/.test(pl)) throw new Error('Info.plist: orientations not reduced to portrait');
  return pl;
});

edit('App/SceneDelegate.swift', (s) => {
  if (s.includes('AppViewController')) return s;
  must(s, 'window?.rootViewController = CAPBridgeViewController()', 'SceneDelegate.swift');
  return (
    s.replace('window?.rootViewController = CAPBridgeViewController()', 'window?.rootViewController = AppViewController()') +
    `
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
`
  );
});

console.log('iOS project set up: iPhone only, portrait, AppViewController');
