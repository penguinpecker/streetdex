package com.streetdex.app;

import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.ResolveInfo;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.util.Base64;
import android.view.View;
import android.view.Window;
import android.webkit.WebView;
import androidx.activity.OnBackPressedCallback;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;
import com.getcapacitor.BridgeActivity;
import com.solana.mobilewalletadapter.clientlib.protocol.MobileWalletAdapterClient;
import com.solana.mobilewalletadapter.clientlib.scenario.LocalAssociationIntentCreator;
import com.solana.mobilewalletadapter.clientlib.scenario.LocalAssociationScenario;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;
import org.json.JSONObject;

public class MainActivity extends BridgeActivity {
    private static final Uri APP_IDENTITY_URI = Uri.parse("https://streetdex.pages.dev");
    private static final Uri APP_ICON_URI = Uri.parse("mark.svg");
    private static final String APP_NAME = "StreetDex";
    private static final Set<String> ALLOWED_ORIGINS = new HashSet<>(Arrays.asList(
        "http://localhost",
        "https://localhost"
    ));

    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private final ExecutorService mwaExecutor = Executors.newSingleThreadExecutor();
    private final AtomicBoolean walletBusy = new AtomicBoolean(false);
    private volatile LocalAssociationScenario activeScenario;
    private volatile String authToken;
    private volatile boolean destroyed;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        Window window = getWindow();
        int darkBg = Color.parseColor("#0B0C0E");
        window.setStatusBarColor(darkBg);
        window.setNavigationBarColor(darkBg);
        WindowInsetsControllerCompat controller = WindowCompat.getInsetsController(window, window.getDecorView());
        if (controller != null) {
            controller.setAppearanceLightStatusBars(false);
            controller.setAppearanceLightNavigationBars(false);
        }

        View root = findViewById(android.R.id.content);
        if (root != null) {
            root.setBackgroundColor(darkBg);
            ViewCompat.setOnApplyWindowInsetsListener(root, (v, windowInsets) -> {
                Insets bars = windowInsets.getInsets(
                    WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout()
                );
                v.setPadding(bars.left, bars.top, bars.right, bars.bottom);
                return WindowInsetsCompat.CONSUMED;
            });
        }

        WebView webView = (bridge != null) ? bridge.getWebView() : null;
        boolean isEmulator = Build.FINGERPRINT.contains("generic")
            || Build.MODEL.contains("Emulator")
            || Build.MODEL.contains("sdk_gphone");
        if (isEmulator && webView != null) {
            webView.setLayerType(View.LAYER_TYPE_SOFTWARE, null);
        }

        if (webView != null && WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) {
            WebViewCompat.addWebMessageListener(
                webView,
                "StreetDexSeeker",
                ALLOWED_ORIGINS,
                (view, message, sourceOrigin, isMainFrame, replyProxy) -> {
                    if (!isMainFrame || !ALLOWED_ORIGINS.contains(sourceOrigin.toString())) return;
                    handleSeekerMessage(message.getData());
                }
            );
        }

        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                WebView wv = (bridge != null) ? bridge.getWebView() : null;
                if (wv != null) {
                    wv.evaluateJavascript(
                        "(function(){var e=new CustomEvent('streetdex:back',{cancelable:true});document.dispatchEvent(e);return e.defaultPrevented;})()",
                        result -> {
                            if (!"true".equals(result)) {
                                if (wv.canGoBack()) {
                                    wv.goBack();
                                } else {
                                    moveTaskToBack(true);
                                }
                            }
                        }
                    );
                } else {
                    moveTaskToBack(true);
                }
            }
        });
    }

    private void handleSeekerMessage(String raw) {
        try {
            JSONObject req = new JSONObject(raw);
            String id = req.getString("id");
            String action = req.getString("action");
            if (!id.matches("[a-zA-Z0-9_-]{1,64}")) return;

            switch (action) {
                case "isAvailable": {
                    Intent probe = new Intent(Intent.ACTION_VIEW, Uri.parse("solana-wallet://v1/associate/local"));
                    List<ResolveInfo> handlers = getPackageManager().queryIntentActivities(probe, 0);
                    boolean available = handlers != null && !handlers.isEmpty();
                    replySeeker(id, new JSONObject().put("available", available).put("nativeMwa", true), null);
                    break;
                }
                case "connect": {
                    String cluster = "solana:" + ("mainnet-beta".equals(req.optString("cluster")) ? "mainnet" : "devnet");
                    String challenge = req.optString("challenge", "");
                    runMwaSession(id, client -> {
                        MobileWalletAdapterClient.AuthorizationResult auth = client.authorize(
                            APP_IDENTITY_URI,
                            APP_ICON_URI,
                            APP_NAME,
                            cluster,
                            authToken,
                            null,
                            null,
                            null
                        ).get(90, TimeUnit.SECONDS);

                        if (auth.accounts == null || auth.accounts.length == 0) {
                            throw new IllegalStateException("No Solana account returned by wallet");
                        }
                        byte[] pubkey = auth.accounts[0].publicKey;
                        String label = auth.accounts[0].accountLabel != null ? auth.accounts[0].accountLabel : "Solana Seeker";
                        authToken = auth.authToken;

                        JSONObject out = new JSONObject()
                            .put("publicKeyBase64", Base64.encodeToString(pubkey, Base64.NO_WRAP))
                            .put("label", label)
                            .put("cluster", cluster);

                        if (!challenge.isEmpty()) {
                            String msg = "StreetDex · Solana Seeker\nSign in on Solana Devnet.\nNonce: " + challenge;
                            MobileWalletAdapterClient.SignMessagesResult signed = client.signMessagesDetached(
                                new byte[][]{msg.getBytes(StandardCharsets.UTF_8)},
                                new byte[][]{pubkey}
                            ).get(90, TimeUnit.SECONDS);
                            out.put("signatureBase64", Base64.encodeToString(signed.messages[0].signatures[0], Base64.NO_WRAP));
                            out.put("message", msg);
                        }
                        return out;
                    });
                    break;
                }
                case "signMessage": {
                    String text = req.optString("message", "StreetDex Seeker Verification");
                    runMwaSession(id, client -> {
                        MobileWalletAdapterClient.AuthorizationResult auth = client.authorize(
                            APP_IDENTITY_URI, APP_ICON_URI, APP_NAME, "solana:devnet", authToken, null, null, null
                        ).get(90, TimeUnit.SECONDS);
                        byte[] pubkey = auth.accounts[0].publicKey;
                        authToken = auth.authToken;
                        MobileWalletAdapterClient.SignMessagesResult signed = client.signMessagesDetached(
                            new byte[][]{text.getBytes(StandardCharsets.UTF_8)},
                            new byte[][]{pubkey}
                        ).get(90, TimeUnit.SECONDS);
                        return new JSONObject()
                            .put("publicKeyBase64", Base64.encodeToString(pubkey, Base64.NO_WRAP))
                            .put("signatureBase64", Base64.encodeToString(signed.messages[0].signatures[0], Base64.NO_WRAP));
                    });
                    break;
                }
                case "signAndSendTransaction": {
                    byte[] txBytes = Base64.decode(req.getString("transactionBase64"), Base64.DEFAULT);
                    runMwaSession(id, client -> {
                        MobileWalletAdapterClient.AuthorizationResult auth = client.authorize(
                            APP_IDENTITY_URI, APP_ICON_URI, APP_NAME, "solana:devnet", authToken, null, null, null
                        ).get(90, TimeUnit.SECONDS);
                        authToken = auth.authToken;
                        MobileWalletAdapterClient.SignAndSendTransactionsResult res = client.signAndSendTransactions(
                            new byte[][]{txBytes}, null, "confirmed", false, 3, true
                        ).get(90, TimeUnit.SECONDS);
                        return new JSONObject()
                            .put("signatureBase64", Base64.encodeToString(res.signatures[0], Base64.NO_WRAP));
                    });
                    break;
                }
                case "disconnect": {
                    if (authToken == null) {
                        replySeeker(id, new JSONObject().put("disconnected", true), null);
                    } else {
                        runMwaSession(id, client -> {
                            client.deauthorize(authToken).get(30, TimeUnit.SECONDS);
                            authToken = null;
                            return new JSONObject().put("disconnected", true);
                        });
                    }
                    break;
                }
                default:
                    replySeeker(id, null, "Unsupported Seeker action");
            }
        } catch (Exception e) {
            // Ignore malformed untrusted payloads
        }
    }

    private interface MwaWork {
        JSONObject run(MobileWalletAdapterClient client) throws Exception;
    }

    private void runMwaSession(String id, MwaWork work) {
        if (!walletBusy.compareAndSet(false, true)) {
            replySeeker(id, null, "A wallet request is already active");
            return;
        }
        LocalAssociationScenario scenario = new LocalAssociationScenario(90000);
        activeScenario = scenario;
        Intent intent = LocalAssociationIntentCreator.createAssociationIntent(
            null, scenario.getPort(), scenario.getSession()
        );
        try {
            startActivityForResult(intent, 41);
        } catch (ActivityNotFoundException e) {
            scenario.close();
            activeScenario = null;
            walletBusy.set(false);
            replySeeker(id, null, "No Solana Mobile Wallet found. Install Seed Vault Wallet, Phantom, or Solflare.");
            return;
        } catch (Exception e) {
            scenario.close();
            activeScenario = null;
            walletBusy.set(false);
            replySeeker(id, null, "Unable to launch Seeker wallet.");
            return;
        }

        mwaExecutor.execute(() -> {
            try {
                MobileWalletAdapterClient client = scenario.start().get(45, TimeUnit.SECONDS);
                JSONObject res = work.run(client);
                replySeeker(id, res, null);
            } catch (Exception e) {
                String msg = (e instanceof java.util.concurrent.TimeoutException)
                    ? "Wallet connection timed out."
                    : "Wallet request was cancelled or declined.";
                replySeeker(id, null, msg);
            } finally {
                scenario.close();
                activeScenario = null;
                walletBusy.set(false);
            }
        });
    }

    private void replySeeker(String id, JSONObject data, String error) {
        try {
            JSONObject payload = new JSONObject()
                .put("id", id)
                .put("data", data != null ? data : JSONObject.NULL)
                .put("error", error != null ? error : JSONObject.NULL);
            mainHandler.post(() -> {
                WebView wv = (bridge != null) ? bridge.getWebView() : null;
                if (!destroyed && wv != null) {
                    wv.evaluateJavascript("window.__streetDexSeekerReply?.(" + payload.toString() + ")", null);
                }
            });
        } catch (Exception ignored) {
        }
    }

    @Override
    public void onDestroy() {
        destroyed = true;
        if (activeScenario != null) activeScenario.close();
        mwaExecutor.shutdownNow();
        super.onDestroy();
    }
}
