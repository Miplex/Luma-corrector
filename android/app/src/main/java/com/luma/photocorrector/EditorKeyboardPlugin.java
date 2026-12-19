package com.luma.photocorrector;

import android.content.Context;
import android.view.inputmethod.InputMethodManager;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "EditorKeyboard")
public class EditorKeyboardPlugin extends Plugin {
    @PluginMethod public void hide(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            new WindowInsetsControllerCompat(getActivity().getWindow(),getBridge().getWebView()).hide(WindowInsetsCompat.Type.ime());
            InputMethodManager manager=(InputMethodManager)getContext().getSystemService(Context.INPUT_METHOD_SERVICE);
            if(manager!=null)manager.hideSoftInputFromWindow(getBridge().getWebView().getWindowToken(),0);
            call.resolve();
        });
    }
}
