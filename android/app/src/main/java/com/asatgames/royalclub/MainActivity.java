package com.asatgames.royalclub;
import androidx.activity.ComponentActivity;
import androidx.activity.OnBackPressedCallback;
import android.os.Bundle;
import android.content.Intent;
import android.content.ActivityNotFoundException;
import android.content.pm.ActivityInfo;
import android.graphics.Color;
import android.net.Uri;
import android.view.View;
import android.view.WindowInsets;
import android.webkit.*;
import android.widget.FrameLayout;
import java.io.InputStream;
import android.content.res.AssetManager;

public final class MainActivity extends ComponentActivity {
    private static final String GAME = "https://ramizmazin-collab.github.io/rzplay/";
    private static final String LOCAL = "https://appassets.androidplatform.net/assets/";
    private static final String HOME = GAME + "asat-entry.html?v=18";
    private WebView view;
    private ValueCallback<Uri[]> chooser;
    private static final int PICK = 123;
    private boolean offlineFallback = false;
    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        view = new WebView(this);
        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(Color.rgb(11,23,36));
        root.addView(view, new FrameLayout.LayoutParams(-1,-1));
        root.setOnApplyWindowInsetsListener((v,insets)->{
            if(android.os.Build.VERSION.SDK_INT>=30){
                android.graphics.Insets i=insets.getInsets(WindowInsets.Type.systemBars()|WindowInsets.Type.displayCutout());
                v.setPadding(i.left,i.top,i.right,i.bottom);
                return WindowInsets.CONSUMED;
            }
            return insets;
        });
        setContentView(root);
        getOnBackPressedDispatcher().addCallback(this,new OnBackPressedCallback(true){
            @Override public void handleOnBackPressed(){if(view.canGoBack())view.goBack();else{setEnabled(false);getOnBackPressedDispatcher().onBackPressed();}}
        });
        view.setBackgroundColor(Color.rgb(11,23,36));
        WebSettings s=view.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        // ASAT owns the game audio and its in-game mute controls.
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setSupportMultipleWindows(false);
        if(android.os.Build.VERSION.SDK_INT>=26)s.setSafeBrowsingEnabled(true);
        view.setWebViewClient(new WebViewClient(){
            @Override public boolean shouldOverrideUrlLoading(WebView w, WebResourceRequest r){
                Uri u=r.getUrl();
                if(r.isForMainFrame() && isGame(u) && u.getPath().endsWith("/rzplay-royal-foundation.html")){w.loadUrl(u.toString().startsWith(LOCAL)?LOCAL+"offline.html":HOME);return true;}
                if(isGame(u)){if(r.isForMainFrame()&&u.toString().startsWith(GAME))offlineFallback=false;return false;}
                if(r.isForMainFrame() && "https".equals(u.getScheme())){
                    try{startActivity(new Intent(Intent.ACTION_VIEW,u));}catch(ActivityNotFoundException ignored){}
                }
                return true;
            }
            @Override public WebResourceResponse shouldInterceptRequest(WebView w,WebResourceRequest req){
                Uri u=req.getUrl();
                // Keep the tested Domino HTML in the signed app, even when the lobby is online.
                boolean bundledDomino=req.isForMainFrame() && "https".equals(u.getScheme()) && "ramizmazin-collab.github.io".equals(u.getHost()) && "/rzplay/asat-domino-four.html".equals(u.getPath());
                if(!bundledDomino && (!"appassets.androidplatform.net".equals(u.getHost())||!"https".equals(u.getScheme())||u.getPath()==null||!u.getPath().startsWith("/assets/")))return null;
                String p=bundledDomino?"asat-domino-four.html":u.getPath().substring(8);
                if(p.contains("..")||p.contains("\\"))return null;
                try{InputStream in=getAssets().open(p,AssetManager.ACCESS_STREAMING);String mime=p.endsWith(".html")?"text/html":p.endsWith(".js")||p.endsWith(".mjs")?"application/javascript":p.endsWith(".css")?"text/css":p.endsWith(".png")?"image/png":p.endsWith(".jpg")||p.endsWith(".jpeg")?"image/jpeg":p.endsWith(".mp3")?"audio/mpeg":p.endsWith(".mp4")?"video/mp4":p.endsWith(".svg")?"image/svg+xml":"application/octet-stream";return new WebResourceResponse(mime,mime.startsWith("text")||mime.contains("javascript")?"UTF-8":null,in);}catch(Exception ignored){return new WebResourceResponse("text/plain","UTF-8",404,"Not Found",java.util.Collections.emptyMap(),new java.io.ByteArrayInputStream(new byte[0]));}
            }
            @Override public void onPageFinished(WebView w,String url){
                super.onPageFinished(w,url);
                boolean landscape=url.contains("asat-konkan.html");
                setRequestedOrientation(landscape?ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE:ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED);
            }
            @Override public void onReceivedError(WebView w, WebResourceRequest req, WebResourceError err){
                if(req.isForMainFrame()&&req.getUrl().toString().startsWith(GAME)&&!offlineFallback){
                    offlineFallback=true;
                    w.loadUrl(LOCAL+"offline.html");
                }
            }
        });
        view.setWebChromeClient(new WebChromeClient(){
            @Override public boolean onShowFileChooser(WebView w,ValueCallback<Uri[]> c,FileChooserParams params){
                if(chooser!=null)chooser.onReceiveValue(null);
                chooser=c;
                try{startActivityForResult(params.createIntent(),PICK);return true;}catch(ActivityNotFoundException ex){chooser=null;c.onReceiveValue(null);return false;}
            }
        });
        if(state!=null)view.restoreState(state);else view.loadUrl(HOME);
    }
    private boolean isGame(Uri u){return "https".equals(u.getScheme())&&(("ramizmazin-collab.github.io".equals(u.getHost())&&u.getPath()!=null&&u.getPath().startsWith("/rzplay/"))||("appassets.androidplatform.net".equals(u.getHost())&&u.getPath()!=null&&u.getPath().startsWith("/assets/")));}
    @Override protected void onActivityResult(int request,int result,Intent data){
        super.onActivityResult(request,result,data);
        if(request==PICK&&chooser!=null){chooser.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(result,data));chooser=null;}
    }
    @Override protected void onSaveInstanceState(Bundle out){super.onSaveInstanceState(out);view.saveState(out);}
    @Override protected void onDestroy(){if(chooser!=null)chooser.onReceiveValue(null);view.destroy();super.onDestroy();}
}
