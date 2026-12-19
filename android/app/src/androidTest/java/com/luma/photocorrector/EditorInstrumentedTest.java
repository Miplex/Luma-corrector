package com.luma.photocorrector;

import static org.junit.Assert.*;
import android.content.Context;
import android.content.Intent;
import android.view.View;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;
import java.io.File;
import java.util.Locale;
import java.nio.file.Files;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;
import org.json.JSONTokener;
import org.junit.Test;
import org.junit.runner.RunWith;

@RunWith(AndroidJUnit4.class)
public class EditorInstrumentedTest {
    private String evaluate(MainActivity activity, String js) throws Exception {
        AtomicReference<String> result=new AtomicReference<>();CountDownLatch latch=new CountDownLatch(1);
        InstrumentationRegistry.getInstrumentation().runOnMainSync(()->activity.getBridge().getWebView().evaluateJavascript(js,value->{result.set(value);latch.countDown();}));
        if(!latch.await(5,TimeUnit.SECONDS))return "null";return result.get();
    }
    @Test public void nativeBridgeAndSystemInsets() throws Exception {
        Context context=InstrumentationRegistry.getInstrumentation().getTargetContext();
        assertEquals("com.luma.photocorrector",context.getPackageName());
        Intent intent=new Intent(context,MainActivity.class);intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        MainActivity activity=(MainActivity)InstrumentationRegistry.getInstrumentation().startActivitySync(intent);
        try {
            for(int i=0;i<100;i++){if("true".equals(evaluate(activity,"!!window.Capacitor?.nativePromise")))break;Thread.sleep(100);}
            evaluate(activity,"(async()=>{try{const r=await Capacitor.nativePromise('PhotoExport','beginWrite',{filename:'bridge-test.png',mime:'image/png'});await Capacitor.nativePromise('PhotoExport','appendWrite',{id:r.id,data:'iVBORw=='});window.__testExport=r.id;}catch(e){window.__testError=e.message;}})();");
            String id=null;
            for(int i=0;i<100;i++){Object value=new JSONTokener(evaluate(activity,"window.__testExport||null")).nextValue();if(value instanceof String){id=(String)value;break;}Thread.sleep(100);}
            assertNotNull("Export bridge completed: "+evaluate(activity,"window.__testError||null"),id);
            File file=new File(context.getCacheDir(),"exports/"+id+"/bridge-test.png");
            assertArrayEquals(new byte[]{(byte)137,80,78,71},Files.readAllBytes(file.toPath()));
            evaluate(activity,"Capacitor.nativePromise('PhotoExport','discard',{id:window.__testExport});");
            for(int i=0;i<50&&file.exists();i++)Thread.sleep(50);
            assertFalse("Temporary file released",file.exists());
            InstrumentationRegistry.getInstrumentation().runOnMainSync(()->{
                View content=activity.findViewById(android.R.id.content);
                assertTrue("Status bar inset applied",content.getPaddingTop()>0);
                assertTrue("WebView has usable height",activity.getBridge().getWebView().getHeight()>100);
            });
        } finally {InstrumentationRegistry.getInstrumentation().runOnMainSync(activity::finish);}
    }
    @Test public void androidLocaleAndSavedLanguage() throws Exception {
        Context context=InstrumentationRegistry.getInstrumentation().getTargetContext();
        Intent intent=new Intent(context,MainActivity.class);intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        MainActivity activity=(MainActivity)InstrumentationRegistry.getInstrumentation().startActivitySync(intent);
        Locale original=Locale.getDefault();
        try {
            for(String language:new String[]{"tr","ru","en"}){
                Locale.setDefault(Locale.forLanguageTag(language));
                evaluate(activity,"localStorage.removeItem('luma-language');window.__oldPage=true;setTimeout(()=>location.reload(),50);");
                boolean matched=false;
                for(int i=0;i<100;i++){
                    String value=evaluate(activity,"!window.__oldPage&&document.querySelector('#tools')?.children.length>0?document.documentElement.lang:null");
                    if(("\""+language+"\"").equals(value)){matched=true;break;}Thread.sleep(100);
                }
                assertTrue("Native Android locale applied: "+language,matched);
            }
            evaluate(activity,"document.querySelector('#language').value='tr';document.querySelector('#language').dispatchEvent(new Event('change'));");
            for(int i=0;i<50;i++){if("\"tr\"".equals(evaluate(activity,"localStorage.getItem('luma-language')")))break;Thread.sleep(100);}
            assertEquals("Manual choice stored", "\"tr\"", evaluate(activity,"localStorage.getItem('luma-language')"));
            Locale.setDefault(Locale.forLanguageTag("ru"));
            evaluate(activity,"window.__oldPage=true;setTimeout(()=>location.reload(),50);");
            boolean persisted=false;
            for(int i=0;i<100;i++){if("\"tr\"".equals(evaluate(activity,"!window.__oldPage&&document.querySelector('#tools')?.children.length>0?document.documentElement.lang:null"))){persisted=true;break;}Thread.sleep(100);}
            assertTrue("Manual language overrides changed Android locale: "+evaluate(activity,"JSON.stringify({lang:document.documentElement.lang,saved:localStorage.getItem('luma-language'),old:window.__oldPage,tools:document.querySelector('#tools')?.children.length})"),persisted);
        } finally {
            Locale.setDefault(original);
            evaluate(activity,"localStorage.removeItem('luma-language')");
            InstrumentationRegistry.getInstrumentation().runOnMainSync(activity::finish);
        }
    }

}
