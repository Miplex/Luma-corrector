package com.luma.photocorrector;

import android.os.Bundle;
import android.view.View;
import android.view.WindowManager;
import androidx.core.view.WindowInsetsAnimationCompat;
import java.util.List;
import android.webkit.WebView;
import com.getcapacitor.WebViewListener;
import androidx.activity.EdgeToEdge;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    private boolean imeAnimating=false;
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(PhotoExportPlugin.class);
        registerPlugin(EditorKeyboardPlugin.class);
        registerPlugin(AppearanceSettingsPlugin.class);
        // Packaged assets are already offline. Remove legacy PWA caches on upgrade.
        bridgeBuilder.addWebViewListener(new WebViewListener() {
            @Override public void onPageLoaded(WebView view) {
                view.evaluateJavascript("if ('serviceWorker' in navigator) navigator.serviceWorker.getRegistrations().then(async rs => { if(rs.length){ await Promise.all(rs.map(r => r.unregister())); location.reload(); } });", null);
            }
        });
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        getWindow().setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_ADJUST_NOTHING);
        // The native container owns insets. Consume them to avoid double padding in CSS.
        View content = findViewById(android.R.id.content);
        ViewCompat.setOnApplyWindowInsetsListener(content, (v, windowInsets) -> {
            Insets safe = windowInsets.getInsets(WindowInsetsCompat.Type.systemBars()
                | WindowInsetsCompat.Type.displayCutout());
            v.setPadding(safe.left, safe.top, safe.right, safe.bottom);
            if(!imeAnimating)publishKeyboard(windowInsets,safe.bottom);
            return childInsets(windowInsets);
        });
        ViewCompat.setWindowInsetsAnimationCallback(content,new WindowInsetsAnimationCompat.Callback(WindowInsetsAnimationCompat.Callback.DISPATCH_MODE_CONTINUE_ON_SUBTREE) {
            @Override public void onPrepare(WindowInsetsAnimationCompat animation) {
                if((animation.getTypeMask()&WindowInsetsCompat.Type.ime())!=0)imeAnimating=true;
            }
            @Override public void onEnd(WindowInsetsAnimationCompat animation) {
                if((animation.getTypeMask()&WindowInsetsCompat.Type.ime())!=0){imeAnimating=false;ViewCompat.requestApplyInsets(content);}
            }
            @Override public WindowInsetsCompat onProgress(WindowInsetsCompat insets,List<WindowInsetsAnimationCompat> running) {
                publishKeyboard(insets,insets.getInsets(WindowInsetsCompat.Type.systemBars()).bottom);
                return childInsets(insets);
            }
        });
        ViewCompat.requestApplyInsets(content);
    }
    // Explicit zeros keep WebView's inset cache current; CONSUMED can leave stale IME state.
    private WindowInsetsCompat childInsets(WindowInsetsCompat insets) {
        return new WindowInsetsCompat.Builder(insets)
            .setInsets(WindowInsetsCompat.Type.systemBars()|WindowInsetsCompat.Type.displayCutout()|WindowInsetsCompat.Type.ime(),Insets.NONE)
            .setVisible(WindowInsetsCompat.Type.ime(),false).build();
    }
    private void publishKeyboard(WindowInsetsCompat insets,int navigationBottom) {
        if(bridge==null)return;
        float density=getResources().getDisplayMetrics().density;
        int height=Math.max(0,Math.round((insets.getInsets(WindowInsetsCompat.Type.ime()).bottom-navigationBottom)/density));
        boolean visible=height>0;
        String value="{visible:"+visible+",height:"+height+"}";
        bridge.getWebView().evaluateJavascript("window.__lumaKeyboard="+value+";window.dispatchEvent(new CustomEvent('luma-keyboard',{detail:window.__lumaKeyboard}));",null);
    }

}
