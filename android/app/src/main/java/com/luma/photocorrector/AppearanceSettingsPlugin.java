package com.luma.photocorrector;

import android.content.Context;
import android.content.SharedPreferences;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "AppearanceSettings")
public class AppearanceSettingsPlugin extends Plugin {
    private SharedPreferences settings() {
        return getContext().getSharedPreferences("luma-appearance", Context.MODE_PRIVATE);
    }
    @PluginMethod public void getThumbSize(PluginCall call) {
        JSObject result = new JSObject();
        if (settings().contains("thumbSize")) result.put("size", settings().getInt("thumbSize", 22));
        if (settings().contains("hitPadding")) result.put("hitPadding", settings().getInt("hitPadding", 4));
        call.resolve(result);
    }
    @PluginMethod public void setSensitivity(PluginCall call) {
        Integer value = call.getInt("padding");
        if (value == null || (value != 0 && value != 4 && value != 8 && value != 12)) { call.reject("Invalid sensitivity"); return; }
        if (settings().edit().putInt("hitPadding", value).commit()) call.resolve();
        else call.reject("Unable to save sensitivity");
    }
    @PluginMethod public void setThumbSize(PluginCall call) {
        Integer size = call.getInt("size");
        if (size == null || size < 18 || size > 34) { call.reject("Invalid thumb size"); return; }
        // Resolve only after the value is durable, including immediate process restart.
        if (settings().edit().putInt("thumbSize", size).commit()) call.resolve();
        else call.reject("Unable to save appearance settings");
    }
}
