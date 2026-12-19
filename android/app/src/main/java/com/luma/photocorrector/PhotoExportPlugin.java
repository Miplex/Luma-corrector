package com.luma.photocorrector;

import android.app.Activity;
import android.content.ClipData;
import android.content.Intent;
import android.net.Uri;
import android.util.Base64;
import androidx.activity.result.ActivityResult;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.*;
import java.util.*;

/** Chunked bridge transport keeps large exports out of a single base64 allocation. */
@CapacitorPlugin(name = "PhotoExport")
public class PhotoExportPlugin extends Plugin {
    private static class Export {
        final File file;
        final String name, mime;
        Export(File file, String name, String mime) { this.file=file; this.name=name; this.mime=mime; }
    }
    private final Map<String, Export> exports = new HashMap<>();
    @Override public void load() {
        File dir = new File(getContext().getCacheDir(), "exports");
        dir.mkdirs();
        File[] files=dir.listFiles();
        if(files!=null)for(File dirEntry:files)if(System.currentTimeMillis()-dirEntry.lastModified()>86400000L){
            File[] children=dirEntry.listFiles();if(children!=null)for(File child:children)child.delete();dirEntry.delete();
        }
    }
    private Export lookup(PluginCall call) throws IOException {
        Export item=exports.get(call.getString("id"));
        if(item==null)throw new IOException("error.nativeMissing");
        return item;
    }
    @PluginMethod public void deviceLanguage(PluginCall call) {
        JSObject result=new JSObject();result.put("locale",Locale.getDefault().toLanguageTag());call.resolve(result);
    }
    @PluginMethod public void beginWrite(PluginCall call) {
        try {
            String mime=call.getString("mime", "image/png");
            if(!Arrays.asList("image/png","image/jpeg","image/webp").contains(mime))throw new IOException("ui.theFormatIsNotSupported");
            String name=call.getString("filename", "luma.png").replaceAll("[^\\p{L}\\p{N}._-]", "_");
            if(name.length()>160)name=name.substring(name.length()-160);
            String id=UUID.randomUUID().toString();
            File dir=new File(getContext().getCacheDir(),"exports/"+id);
            if(!dir.mkdirs())throw new IOException("error.nativeWrite");
            File file=new File(dir,name);if(!file.createNewFile())throw new IOException("error.nativeWrite");
            exports.put(id,new Export(file,name,mime));JSObject result=new JSObject();result.put("id",id);call.resolve(result);
        } catch(Exception e) { call.reject(e.getMessage(), e); }
    }
    @PluginMethod public void appendWrite(PluginCall call) {
        try {
            Export item=lookup(call);String data=call.getString("data", "");
            if(data.length()>300000||item.file.length()>250L*1024*1024)throw new IOException("error.nativeSize");
            byte[] bytes=Base64.decode(data,Base64.NO_WRAP);
            try(FileOutputStream out=new FileOutputStream(item.file,true)){out.write(bytes);}
            call.resolve();
        } catch(Exception e) {call.reject(e.getMessage(),e);}
    }
    @PluginMethod public void discard(PluginCall call) {
        Export item=exports.remove(call.getString("id"));
        if(item!=null){item.file.delete();item.file.getParentFile().delete();}call.resolve();
    }
    @PluginMethod public void saveFile(PluginCall call) {
        try {
            Export item=lookup(call);Intent intent=new Intent(Intent.ACTION_CREATE_DOCUMENT);
            intent.addCategory(Intent.CATEGORY_OPENABLE);intent.setType(item.mime);intent.putExtra(Intent.EXTRA_TITLE,item.name);
            startActivityForResult(call,intent,"saved");
        } catch(Exception e) {call.reject(e.getMessage(),e);}
    }
    @ActivityCallback private void saved(PluginCall call, ActivityResult result) {
        if(call==null)return;
        if(result.getResultCode()!=Activity.RESULT_OK||result.getData()==null||result.getData().getData()==null){call.reject("error.cancelled");return;}
        final Uri uri=result.getData().getData();
        // Copy on the bridge thread, keeping the Activity/UI thread responsive.
        bridge.execute(() -> {
            try {
                Export item=lookup(call);
                try(InputStream in=new FileInputStream(item.file);OutputStream out=getContext().getContentResolver().openOutputStream(uri,"w")){
                    if(out==null)throw new IOException("error.nativeWrite");
                    byte[] buffer=new byte[65536];int n;while((n=in.read(buffer))!=-1)out.write(buffer,0,n);
                }
                call.resolve();
            } catch(Exception e) {call.reject(e.getMessage(),e);}
        });
    }
    @PluginMethod public void shareFile(PluginCall call) {
        try {
            Export item=lookup(call);Uri uri=FileProvider.getUriForFile(getContext(),getContext().getPackageName()+".fileprovider",item.file);
            Intent intent=new Intent(Intent.ACTION_SEND);intent.setType(item.mime);intent.putExtra(Intent.EXTRA_STREAM,uri);
            intent.setClipData(ClipData.newRawUri(item.name,uri));intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            getActivity().startActivity(Intent.createChooser(intent,call.getString("title", "Share photo")));
            exports.remove(call.getString("id")); // Retain the cached file for the receiving app; prune after 24h.
            call.resolve();
        } catch(Exception e) {call.reject(e.getMessage(),e);}
    }
}
