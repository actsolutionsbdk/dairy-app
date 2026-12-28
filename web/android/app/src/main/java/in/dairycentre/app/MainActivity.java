package in.dairycentre.app;

import android.os.Build;
import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        // Android 7 and up read the extra certificates from network_security_config.xml.
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.N) {
            bridge.setWebViewClient(new OldAndroidWebViewClient(bridge));
        }
    }
}
