package in.dairycentre.app;

import android.content.Context;
import android.net.Uri;
import android.net.http.SslCertificate;
import android.net.http.SslError;
import android.os.Bundle;
import android.webkit.SslErrorHandler;
import android.webkit.WebView;
import com.getcapacitor.Bridge;
import com.getcapacitor.BridgeWebViewClient;
import java.io.InputStream;
import java.net.URL;
import java.security.KeyStore;
import java.security.cert.Certificate;
import java.security.cert.CertificateFactory;
import java.util.Arrays;
import javax.net.ssl.HttpsURLConnection;
import javax.net.ssl.SSLContext;
import javax.net.ssl.TrustManagerFactory;

/**
 * Android 6 doesn't know Let's Encrypt, so it refuses websites that use it. When that happens, the
 * website is checked again with the Let's Encrypt root certificates that are inside the app. It is
 * only accepted if that full check passes for the same certificate; everything else stays refused.
 */
class OldAndroidWebViewClient extends BridgeWebViewClient {

    private final Context context;

    OldAndroidWebViewClient(Bridge bridge) {
        super(bridge);
        context = bridge.getContext().getApplicationContext();
    }

    @Override
    public void onReceivedSslError(WebView view, SslErrorHandler handler, SslError error) {
        if (error.getPrimaryError() != SslError.SSL_UNTRUSTED) {
            handler.cancel();
            return;
        }
        Bundle saved = SslCertificate.saveState(error.getCertificate());
        byte[] seen = saved == null ? null : saved.getByteArray("x509-certificate");
        Uri uri = Uri.parse(error.getUrl());
        new Thread(() -> {
            boolean ok = seen != null && isTrusted(uri, seen);
            view.post(() -> {
                if (ok) handler.proceed();
                else handler.cancel();
            });
        }).start();
    }

    private boolean isTrusted(Uri uri, byte[] seen) {
        HttpsURLConnection connection = null;
        try {
            KeyStore roots = KeyStore.getInstance(KeyStore.getDefaultType());
            roots.load(null, null);
            for (int id : new int[] { R.raw.isrg_root_x1, R.raw.isrg_root_x2 }) {
                try (InputStream in = context.getResources().openRawResource(id)) {
                    roots.setCertificateEntry("root" + id, CertificateFactory.getInstance("X.509").generateCertificate(in));
                }
            }
            TrustManagerFactory trust = TrustManagerFactory.getInstance(TrustManagerFactory.getDefaultAlgorithm());
            trust.init(roots);
            SSLContext ssl = SSLContext.getInstance("TLS");
            ssl.init(null, trust.getTrustManagers(), null);

            int port = uri.getPort() == -1 ? 443 : uri.getPort();
            connection = (HttpsURLConnection) new URL("https", uri.getHost(), port, "/").openConnection();
            connection.setSSLSocketFactory(ssl.getSocketFactory());
            connection.setConnectTimeout(15000);
            connection.setReadTimeout(15000);
            connection.setRequestMethod("HEAD");
            connection.connect(); // checks the certificate chain, its dates and the host name
            Certificate[] chain = connection.getServerCertificates();
            return chain.length > 0 && Arrays.equals(chain[0].getEncoded(), seen);
        } catch (Exception e) {
            return false;
        } finally {
            if (connection != null) connection.disconnect();
        }
    }
}
