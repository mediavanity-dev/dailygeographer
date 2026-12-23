// Android twin of ios/App/App/AppPlugin.swift: same jsName, method names and result shapes.
// Generated from the web-app-to-google-play skill template (assets/AppPlugin.java), then trimmed.
package com.dailygeographer.app;

import android.content.Intent;
import android.net.Uri;
import android.util.Base64;
import android.view.HapticFeedbackConstants;
import android.view.WindowManager;

import androidx.core.content.FileProvider;

import com.android.billingclient.api.AcknowledgePurchaseParams;
import com.android.billingclient.api.BillingClient;
import com.android.billingclient.api.BillingClient.BillingResponseCode;
import com.android.billingclient.api.BillingClient.ProductType;
import com.android.billingclient.api.BillingClientStateListener;
import com.android.billingclient.api.BillingFlowParams;
import com.android.billingclient.api.BillingResult;
import com.android.billingclient.api.ConsumeParams;
import com.android.billingclient.api.PendingPurchasesParams;
import com.android.billingclient.api.ProductDetails;
import com.android.billingclient.api.Purchase;
import com.android.billingclient.api.PurchasesUpdatedListener;
import com.android.billingclient.api.QueryProductDetailsParams;
import com.android.billingclient.api.QueryPurchasesParams;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.File;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.function.Consumer;

@CapacitorPlugin(name = "DG")
public class AppPlugin extends Plugin implements PurchasesUpdatedListener {

    static final String PRO = "";
    static final List<String> TIPS = Arrays.asList("com.dailygeographer.app.coffee");
    static final List<String> RECORD_FILES = Arrays.asList("record.json", "record.previous.json");

    private BillingClient billing;
    private final Map<String, ProductDetails> details = new HashMap<>();
    private String problem = "";
    // The purchase in flight: Play answers in onPurchasesUpdated, not in launchBillingFlow.
    private PluginCall flowCall;
    private String flowProduct;

    @Override
    public void load() {
        billing = BillingClient.newBuilder(getContext())
            .setListener(this)
            .enablePendingPurchases(PendingPurchasesParams.newBuilder().enableOneTimeProducts().build())
            .enableAutoServiceReconnection()
            .build();
    }

    @Override
    protected void handleOnResume() {
        super.handleOnResume();
        // Purchases that completed while the app was away (pending payments, other devices):
        // acknowledge Pro and tell the page; consume tips, or they could never be given again.
        if (billing == null) return;
        connected(() -> billing.queryPurchasesAsync(
            QueryPurchasesParams.newBuilder().setProductType(ProductType.INAPP).build(),
            (r, purchases) -> {
                boolean owned = false;
                for (Purchase p : purchases) {
                    if (p.getPurchaseState() != Purchase.PurchaseState.PURCHASED) continue;
                    if (p.getProducts().contains(PRO)) { owned = true; acknowledge(p); }
                    else if (!java.util.Collections.disjoint(p.getProducts(), TIPS))
                        billing.consumeAsync(ConsumeParams.newBuilder().setPurchaseToken(p.getPurchaseToken()).build(), (cr, t) -> {});
                }
                if (!PRO.isEmpty()) notifyListeners("proChanged", pro(owned));
            }), err -> {});
    }

    // ---------- connection and lookups ----------

    private void connected(Runnable ok, Consumer<String> fail) {
        if (billing.isReady()) { ok.run(); return; }
        billing.startConnection(new BillingClientStateListener() {
            @Override public void onBillingSetupFinished(BillingResult r) {
                if (r.getResponseCode() == BillingResponseCode.OK) ok.run();
                else fail.accept("Google Play billing: " + r.getDebugMessage() + " (" + r.getResponseCode() + ")");
            }
            @Override public void onBillingServiceDisconnected() { /* auto reconnection is enabled */ }
        });
    }

    private void lookup(List<String> ids, Consumer<List<ProductDetails>> done) {
        List<QueryProductDetailsParams.Product> products = new ArrayList<>();
        for (String id : ids) products.add(QueryProductDetailsParams.Product.newBuilder()
            .setProductId(id).setProductType(ProductType.INAPP).build());
        connected(() -> billing.queryProductDetailsAsync(
            QueryProductDetailsParams.newBuilder().setProductList(products).build(),
            (r, result) -> {
                List<ProductDetails> list = result.getProductDetailsList();
                for (ProductDetails d : list) details.put(d.getProductId(), d);
                problem = r.getResponseCode() != BillingResponseCode.OK ? "Google Play: " + r.getDebugMessage()
                    : list.isEmpty() ? "Google Play returned no product (not active, or app not installed from Play)" : "";
                done.accept(list);
            }), err -> { problem = err; done.accept(new ArrayList<>()); });
    }

    private void ownsPro(Consumer<Boolean> done) {
        connected(() -> billing.queryPurchasesAsync(
            QueryPurchasesParams.newBuilder().setProductType(ProductType.INAPP).build(),
            (r, purchases) -> {
                boolean owned = false;
                for (Purchase p : purchases) {
                    if (p.getProducts().contains(PRO) && p.getPurchaseState() == Purchase.PurchaseState.PURCHASED) {
                        owned = true;
                        acknowledge(p);
                    }
                }
                done.accept(owned);
            }), err -> done.accept(false));
    }

    private void acknowledge(Purchase p) {
        if (p.isAcknowledged()) return;
        billing.acknowledgePurchase(
            AcknowledgePurchaseParams.newBuilder().setPurchaseToken(p.getPurchaseToken()).build(), r -> {});
    }

    private static JSObject pro(boolean owned) { JSObject o = new JSObject(); o.put("pro", owned); return o; }

    // ---------- tips ----------

    @PluginMethod
    public void tipProducts(PluginCall call) {
        lookup(TIPS, list -> {
            JSArray arr = new JSArray();
            for (String id : TIPS) {   // keep the app's order
                ProductDetails d = details.get(id);
                if (d == null || d.getOneTimePurchaseOfferDetails() == null) continue;
                JSObject o = new JSObject();
                o.put("id", id);
                o.put("name", d.getName());
                o.put("price", d.getOneTimePurchaseOfferDetails().getFormattedPrice());
                o.put("value", d.getOneTimePurchaseOfferDetails().getPriceAmountMicros() / 1_000_000.0);
                arr.put(o);
            }
            JSObject out = new JSObject();
            out.put("products", arr);
            out.put("problem", problem);
            call.resolve(out);
        });
    }

    @PluginMethod
    public void tip(PluginCall call) {
        String id = call.getString("id", "");
        if (!TIPS.contains(id)) { JSObject o = new JSObject(); o.put("error", "unknown product"); call.resolve(o); return; }
        launch(call, id);
    }

    // ---------- purchase flow (Pro and tips) ----------

    private void launch(PluginCall call, String id) {
        boolean isPro = id.equals(PRO);
        if (flowCall != null) { call.resolve(fail(isPro, "busy", "another purchase is open")); return; }
        Runnable go = () -> {
            ProductDetails d = details.get(id);
            if (d == null) { call.resolve(fail(isPro, "unavailable", problem)); return; }
            if (isPro) { JSObject s = new JSObject(); s.put("step", "found"); notifyListeners("proStep", s); }
            flowCall = call;
            flowProduct = id;
            getActivity().runOnUiThread(() -> {
                BillingFlowParams.ProductDetailsParams.Builder pd =
                    BillingFlowParams.ProductDetailsParams.newBuilder().setProductDetails(d);
                if (d.getOneTimePurchaseOfferDetails() != null && d.getOneTimePurchaseOfferDetails().getOfferToken() != null)
                    pd.setOfferToken(d.getOneTimePurchaseOfferDetails().getOfferToken());
                BillingResult r = billing.launchBillingFlow(getActivity(),
                    BillingFlowParams.newBuilder().setProductDetailsParamsList(List.of(pd.build())).build());
                if (r.getResponseCode() != BillingResponseCode.OK) onPurchasesUpdated(r, null);
            });
        };
        if (details.containsKey(id)) go.run(); else lookup(isPro ? List.of(PRO) : TIPS, list -> go.run());
    }

    @Override
    public void onPurchasesUpdated(BillingResult r, List<Purchase> purchases) {
        PluginCall call = flowCall;
        String id = flowProduct;
        flowCall = null;
        flowProduct = null;
        boolean isPro = PRO.equals(id);
        int code = r.getResponseCode();

        if (code == BillingResponseCode.OK && purchases != null) {
            for (Purchase p : purchases) {
                if (p.getPurchaseState() == Purchase.PurchaseState.PENDING) {
                    if (call != null) { JSObject o = isPro ? pro(false) : new JSObject(); o.put("pending", true); call.resolve(o); }
                    return;
                }
                if (p.getPurchaseState() != Purchase.PurchaseState.PURCHASED) continue;
                if (p.getProducts().contains(PRO)) {
                    acknowledge(p);
                    notifyListeners("proChanged", pro(true));
                    if (call != null && isPro) call.resolve(pro(true));
                } else {
                    // A tip: consume it so it can be given again, then answer.
                    billing.consumeAsync(ConsumeParams.newBuilder().setPurchaseToken(p.getPurchaseToken()).build(),
                        (cr, token) -> {
                            if (call == null) return;
                            JSObject o = new JSObject();
                            if (cr.getResponseCode() == BillingResponseCode.OK) o.put("ok", true);
                            else { o.put("error", "consume failed"); o.put("detail", cr.getDebugMessage()); }
                            call.resolve(o);
                        });
                }
            }
            return;
        }
        if (call == null) return;   // an update with no call waiting (handled on resume)
        if (code == BillingResponseCode.USER_CANCELED) {
            JSObject o = isPro ? pro(false) : new JSObject(); o.put("cancelled", true); call.resolve(o);
        } else if (code == BillingResponseCode.ITEM_ALREADY_OWNED && isPro) {
            ownsPro(owned -> call.resolve(pro(owned)));
        } else {
            call.resolve(fail(isPro, "failed", r.getDebugMessage() + " (" + code + ")"));
        }
    }

    private static JSObject fail(boolean isPro, String error, String detail) {
        JSObject o = isPro ? pro(false) : new JSObject();
        o.put("error", error);
        o.put("detail", detail);
        return o;
    }

    // ---------- the record file (same names as iOS) ----------

    private File recordFile(String name) { return new File(getContext().getFilesDir(), name); }

    @PluginMethod
    public void readFile(PluginCall call) {
        String name = call.getString("name");
        if (name == null || !RECORD_FILES.contains(name)) { call.reject("Unknown file"); return; }
        try {
            File f = recordFile(name);
            JSObject o = new JSObject();
            o.put("text", f.exists() ? new String(Files.readAllBytes(f.toPath()), StandardCharsets.UTF_8) : JSObject.NULL);
            call.resolve(o);
        } catch (Exception e) { call.reject("Could not read the record: " + e.getMessage()); }
    }

    @PluginMethod
    public void writeFile(PluginCall call) {
        String name = call.getString("name"), text = call.getString("text");
        if (name == null || !RECORD_FILES.contains(name) || text == null) { call.reject("Unknown file"); return; }
        try {
            // Write then rename, so a crash mid-write never leaves half a record.
            File tmp = recordFile(name + ".tmp");
            Files.write(tmp.toPath(), text.getBytes(StandardCharsets.UTF_8));
            if (!tmp.renameTo(recordFile(name))) throw new Exception("rename failed");
            call.resolve();
        } catch (Exception e) { call.reject("Could not save the record: " + e.getMessage()); }
    }

    // ---------- share a generated file (uses the template's FileProvider) ----------

    @PluginMethod
    public void shareFile(PluginCall call) {
        String name = new File(call.getString("name", "export.txt")).getName();
        String b64 = call.getString("base64");
        if (b64 == null) { call.reject("Invalid file"); return; }
        try {
            File dir = new File(getContext().getCacheDir(), "share");
            dir.mkdirs();
            File f = new File(dir, name);
            Files.write(f.toPath(), Base64.decode(b64, Base64.DEFAULT));
            Uri uri = FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".fileprovider", f);
            Intent send = new Intent(Intent.ACTION_SEND)
                .setType(getContext().getContentResolver().getType(uri))
                .putExtra(Intent.EXTRA_STREAM, uri)
                .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            getActivity().startActivity(Intent.createChooser(send, null));
            JSObject o = new JSObject();
            o.put("completed", false);  // Android doesn't report whether the user shared; false avoids a false "done" message
            call.resolve(o);
        } catch (Exception e) { call.reject("Could not create the file: " + e.getMessage()); }
    }
    // The template's res/xml/file_paths.xml must include: <cache-path name="share" path="share/" />

    // ---------- small device things ----------

    @PluginMethod
    public void haptic(PluginCall call) {
        String kind = call.getString("kind", "tap");
        // CONFIRM/REJECT exist from API 30; minSdk is 24 (release lint fails on NewApi otherwise).
        boolean api30 = android.os.Build.VERSION.SDK_INT >= 30;
        int fx = api30 && ("success".equals(kind) || "done".equals(kind)) ? HapticFeedbackConstants.CONFIRM
               : api30 && ("warning".equals(kind) || "error".equals(kind)) ? HapticFeedbackConstants.REJECT
               : HapticFeedbackConstants.VIRTUAL_KEY;
        getActivity().runOnUiThread(() -> getBridge().getWebView().performHapticFeedback(fx));
        call.resolve();
    }

    @PluginMethod
    public void keepAwake(PluginCall call) {
        boolean on = Boolean.TRUE.equals(call.getBoolean("on", false));
        getActivity().runOnUiThread(() -> {
            if (on) getActivity().getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            else getActivity().getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        });
        call.resolve();
    }

    // ---------- about ----------

    @PluginMethod
    public void appInfo(PluginCall call) {
        JSObject o = new JSObject();
        try {
            android.content.pm.PackageInfo p = getContext().getPackageManager().getPackageInfo(getContext().getPackageName(), 0);
            o.put("version", p.versionName);
            o.put("build", String.valueOf(androidx.core.content.pm.PackageInfoCompat.getLongVersionCode(p)));
        } catch (Exception e) { o.put("version", ""); o.put("build", ""); }
        call.resolve(o);
    }

    // ---------- the one tip, under the iOS method names ----------

    @PluginMethod
    public void coffeePrice(PluginCall call) {
        lookup(TIPS, list -> {
            JSObject out = new JSObject();
            ProductDetails d = details.get(TIPS.get(0));
            if (d != null && d.getOneTimePurchaseOfferDetails() != null)
                out.put("price", d.getOneTimePurchaseOfferDetails().getFormattedPrice());
            call.resolve(out);
        });
    }

    @PluginMethod
    public void buyCoffee(PluginCall call) { launch(call, TIPS.get(0)); }

    // ---------- share text and a link (Android's chooser doesn't report the outcome) ----------

    @PluginMethod
    public void shareText(PluginCall call) {
        String text = call.getString("text", ""), url = call.getString("url", "");
        String all = (text + (text.isEmpty() || url.isEmpty() ? "" : "\n") + url).trim();
        android.content.Intent send = new android.content.Intent(android.content.Intent.ACTION_SEND);
        send.setType("text/plain");
        send.putExtra(android.content.Intent.EXTRA_TEXT, all);
        getActivity().runOnUiThread(() -> {
            getActivity().startActivity(android.content.Intent.createChooser(send, null));
            JSObject o = new JSObject(); o.put("completed", false); call.resolve(o);
        });
    }

    // Opens a web link in the browser (https only, as on iOS).
    @PluginMethod
    public void openLink(PluginCall call) {
        String u = call.getString("url", "");
        if (!u.startsWith("https://")) { call.reject("Not a web link"); return; }
        getActivity().runOnUiThread(() -> {
            try {
                android.content.Intent i = new android.content.Intent(android.content.Intent.ACTION_VIEW, android.net.Uri.parse(u));
                getActivity().startActivity(i);
                call.resolve();
            } catch (Exception e) { call.reject("No browser: " + e.getMessage()); }
        });
    }
}
