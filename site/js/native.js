// The iPhone side, loaded only inside the app (boot.js imports it when Capacitor is native). It fills in
// globalThis.DG, which app.js and record.js use when present:
//   storage        the record (passport, settings), kept in a native file as well as web storage
//   share(text, url)   the system share sheet
//   open(url)      a link in the app's own browser sheet
//   shop           the coffee: { price, buy() } -> { ok, cancelled?, pending?, error? }
//   version        the app's version and build, for About
import { registerPlugin } from './vendor/capacitor-core.js';
import { openNativeStorage } from './nativestore.js';

// A Capacitor plugin is a Proxy that answers to every property, `then` included, so awaiting it never settles.
const raw = registerPlugin('DG');
const plugin = new Proxy({}, { get: (_, k) => (k === 'then' ? undefined : raw[k]) });

const shop = {
  price: null,
  async buy() {
    try { return await plugin.buyCoffee(); } catch (e) { return { ok: false, error: String(e?.message || e) }; }
  },
};

const api = {
  storage: null,
  version: '',
  shop,
  share: (text, url) => plugin.shareText({ text, url }).catch(() => {}),
  open: (url) => plugin.openLink({ url }).catch(() => {}),
};

export const ready = (async () => {
  const opened = await openNativeStorage(plugin, localStorage);
  api.storage = opened.storage;
  globalThis.DG = api;
  plugin.appInfo().then((r) => (api.version = `${r.version} (${r.build})`)).catch(() => {});
  plugin.coffeePrice().then((r) => { if (r.price) shop.price = r.price; }).catch(() => {});
})();

// Android's back button or gesture: without a handler it closes the app from any screen. Close what's open
// first, then go back a screen, and only then leave (Android keeps the app in the background).
if (globalThis.Capacitor?.getPlatform?.() === 'android') {
  const sys = registerPlugin('App'); // @capacitor/app
  sys.addListener('backButton', () => {
    const at = location.hash.replace(/^#/, '') || '/';
    if (at.startsWith('/day/')) { location.hash = '#/past'; return; }
    if (at !== '/') { location.hash = '#/'; return; }
    sys.minimizeApp();
  }).catch(() => {});
}
