// Entry point. Inside the iPhone app, native.js loads the record from its native file first; on the website
// there is nothing to wait for.
if (globalThis.Capacitor?.isNativePlatform?.()) {
  try {
    const native = await import('./native.js');
    await native.ready;
  } catch (e) {
    console.error('native setup failed', e);
  }
}
await import('./app.js');
