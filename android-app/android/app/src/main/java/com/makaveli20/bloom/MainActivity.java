package com.makaveli20.bloom;

import android.graphics.Color;
import android.os.Bundle;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        // Bloom's own bridge (home screen widget, settings shortcuts, widget taps) must be registered before the bridge starts.
        registerPlugin(BloomPlugin.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        // Let the window background (light or dark, following the phone) show until the page paints, instead of a white flash.
        if (getBridge() != null && getBridge().getWebView() != null) {
            getBridge().getWebView().setBackgroundColor(Color.TRANSPARENT);
        }
    }
}
