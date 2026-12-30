package com.lucent.finance;

import android.graphics.Color;
import android.view.View;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** Ustawia kolor tła okna, czyli to, co widać pod paskami systemowymi. */
@CapacitorPlugin(name = "WindowTheme")
public class WindowThemePlugin extends Plugin {

    @PluginMethod
    public void setBackground(PluginCall call) {
        final int color;
        try {
            color = Color.parseColor(call.getString("color", "#000000"));
        } catch (IllegalArgumentException e) {
            call.reject("Invalid color");
            return;
        }
        getActivity().runOnUiThread(() -> {
            getActivity().getWindow().getDecorView().setBackgroundColor(color);
            ((View) getBridge().getWebView().getParent()).setBackgroundColor(color);
            call.resolve();
        });
    }
}
