package com.lucent.finance;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(WindowThemePlugin.class);
        super.onCreate(savedInstanceState);
    }
}
