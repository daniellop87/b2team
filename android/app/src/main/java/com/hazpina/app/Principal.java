package com.hazpina.app;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.AlertDialog;
import android.app.DownloadManager;
import android.content.ActivityNotFoundException;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ActivityInfo;
import android.content.pm.PackageManager;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.net.Uri;
import android.net.http.SslError;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.print.PrintAttributes;
import android.print.PrintManager;
import android.provider.MediaStore;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.text.InputType;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.view.WindowManager;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.SslErrorHandler;
import android.webkit.URLUtil;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;

import java.util.Locale;

/** La web de Haz Piña dentro de una aplicación: cámara, fotos, voz, descargas, impresión y pantalla completa. */
public class Principal extends Activity {
    private static final int PIDE_FICHERO = 1, PIDE_CAMARA_QR = 2, PIDE_CAMARA_FOTO = 3, PIDE_GUARDAR = 4;
    private static final int FONDO = Color.rgb(12, 58, 45);

    private FrameLayout raiz;
    private WebView web;
    private View sinConexion, aparte;
    private WebChromeClient.CustomViewCallback cierraAparte;
    private ValueCallback<Uri[]> esperaFichero;
    private WebChromeClient.FileChooserParams pideFichero;
    private PermissionRequest esperaCamara;
    private Uri fotoNueva;
    private String[] esperaDescarga;
    private volatile TextToSpeech voz;
    private volatile boolean hayVoz;

    // ---------- arranque ----------
    @Override
    protected void onCreate(Bundle estado) {
        super.onCreate(estado);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        raiz = new FrameLayout(this);
        raiz.setBackgroundColor(FONDO);
        // Desde Android 15 la aplicación ocupa toda la pantalla: aquí se deja sitio a las barras y al teclado.
        raiz.setOnApplyWindowInsetsListener((v, i) -> {
            if (Build.VERSION.SDK_INT >= 30) {
                android.graphics.Insets m = i.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                v.setPadding(m.left, m.top, m.right, m.bottom);
                return WindowInsets.CONSUMED;
            }
            v.setPadding(i.getSystemWindowInsetLeft(), i.getSystemWindowInsetTop(), i.getSystemWindowInsetRight(), i.getSystemWindowInsetBottom());
            return i.consumeSystemWindowInsets();
        });
        setContentView(raiz);
        preparaVoz();
        String s = BuildConfig.DE_PRUEBA ? getIntent().getStringExtra("servidor") : null; // lo usan las pruebas automáticas
        if (s != null) getPreferences(MODE_PRIVATE).edit().putString("servidor", s).apply();
        if (!creaWeb()) return;
        if (servidor().isEmpty()) preguntaServidor();
        else if (estado == null || web.restoreState(estado) == null) abre(getIntent());
    }

    private String servidor() {
        return BuildConfig.DE_PRUEBA ? getPreferences(MODE_PRIVATE).getString("servidor", BuildConfig.SERVIDOR) : BuildConfig.SERVIDOR;
    }

    private boolean esNuestra(Uri u) {
        Uri s = Uri.parse(servidor());
        return u != null && s.getScheme() != null && s.getScheme().equalsIgnoreCase(u.getScheme())
                && s.getAuthority() != null && s.getAuthority().equalsIgnoreCase(u.getAuthority());
    }

    private void abre(Intent i) {
        Uri u = i == null ? null : i.getData();
        web.loadUrl(esNuestra(u) ? u.toString() : servidor() + "/app");
    }

    @Override
    protected void onNewIntent(Intent i) {
        super.onNewIntent(i);
        if (web != null && esNuestra(i.getData())) web.loadUrl(i.getData().toString());
    }

    @SuppressLint({"SetJavaScriptEnabled", "AddJavascriptInterface"})
    private boolean creaWeb() {
        try {
            web = new WebView(this);
        } catch (RuntimeException e) { // el componente del sistema se está actualizando o está desactivado
            TextView t = new TextView(this);
            t.setText(R.string.sin_webview);
            t.setTextColor(Color.WHITE);
            t.setTextSize(18);
            t.setPadding(60, 60, 60, 60);
            raiz.addView(t);
            return false;
        }
        web.setBackgroundColor(FONDO);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setTextZoom(100);
        s.setUserAgentString(s.getUserAgentString() + " HazPinaApp/" + BuildConfig.VERSION_NAME);
        WebView.setWebContentsDebuggingEnabled(BuildConfig.DE_PRUEBA);
        // Solo se cargan páginas de nuestro servidor (ver shouldOverrideUrlLoading), así que nadie más llega a este puente.
        Puente puente = BuildConfig.DE_PRUEBA ? new PuenteDePrueba() : new Puente();
        web.addJavascriptInterface(puente, "PinaApp");
        web.setWebViewClient(new Navegacion());
        web.setWebChromeClient(new Pagina());
        web.setDownloadListener((url, agente, disposicion, tipo, largo) -> descarga(url, disposicion, tipo));
        raiz.addView(web, 0, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        web.requestFocus();
        return true;
    }

    // ---------- navegación ----------
    private class Navegacion extends WebViewClient {
        @Override
        public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
            return r.isForMainFrame() && fuera(r.getUrl());
        }

        @Override
        @SuppressWarnings("deprecation") // la que usan Android 5 y 6
        public boolean shouldOverrideUrlLoading(WebView v, String url) {
            return fuera(Uri.parse(url));
        }

        private boolean fuera(Uri u) {
            if (esNuestra(u)) return false;
            String e = String.valueOf(u.getScheme()).toLowerCase(Locale.ROOT);
            if (e.equals("http") || e.equals("https") || e.equals("mailto") || e.equals("tel")) lanza(new Intent(Intent.ACTION_VIEW, u));
            return true;
        }

        @Override
        public void onPageStarted(WebView v, String url, Bitmap icono) {
            quitaSinConexion();
        }

        @Override
        public void doUpdateVisitedHistory(WebView v, String url, boolean recarga) {
            // La pantalla grande va a pantalla completa y en horizontal; el resto, como tenga cada uno el móvil.
            String ruta = Uri.parse(url).getPath();
            boolean grande = ruta != null && ruta.startsWith("/pantalla/");
            setRequestedOrientation(grande ? ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE : ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED);
            completa(grande);
        }

        @Override
        public void onReceivedError(WebView v, WebResourceRequest r, WebResourceError e) {
            if (r.isForMainFrame()) avisaSinConexion();
        }

        @Override
        @SuppressWarnings("deprecation") // la que usa Android 5
        public void onReceivedError(WebView v, int codigo, String texto, String url) {
            if (Build.VERSION.SDK_INT < 23) avisaSinConexion();
        }

        @Override
        public void onReceivedSslError(WebView v, SslErrorHandler h, SslError e) {
            h.cancel();
            avisaSinConexion();
        }

        @Override
        public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) {
            // El sistema ha cerrado la página por falta de memoria: se vuelve a abrir por donde iba.
            String url = v.getUrl();
            raiz.removeView(v);
            v.destroy();
            if (creaWeb()) web.loadUrl(url == null ? servidor() + "/app" : url);
            return true;
        }
    }

    private void completa(boolean si) {
        getWindow().getDecorView().setSystemUiVisibility(si
                ? View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                  | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                : View.SYSTEM_UI_FLAG_VISIBLE);
    }

    private void lanza(Intent i) {
        try {
            startActivity(i);
        } catch (ActivityNotFoundException | SecurityException e) {
            Toast.makeText(this, R.string.sin_aplicacion, Toast.LENGTH_LONG).show();
        }
    }

    private void avisaSinConexion() {
        if (sinConexion != null) return;
        LinearLayout c = new LinearLayout(this);
        c.setOrientation(LinearLayout.VERTICAL);
        c.setGravity(Gravity.CENTER);
        c.setBackgroundColor(FONDO);
        c.setClickable(true);
        int m = Math.round(24 * getResources().getDisplayMetrics().density);
        c.setPadding(m, m, m, m);
        TextView t = new TextView(this);
        t.setText(R.string.sin_conexion);
        t.setTextColor(Color.WHITE);
        t.setTextSize(18);
        t.setGravity(Gravity.CENTER);
        t.setPadding(0, 0, 0, m);
        c.addView(t);
        Button b = new Button(this);
        b.setText(R.string.reintentar);
        b.setOnClickListener(v -> web.reload());
        c.addView(b);
        if (BuildConfig.DE_PRUEBA) {
            Button s = new Button(this);
            s.setText(R.string.cambiar_servidor);
            s.setOnClickListener(v -> preguntaServidor());
            c.addView(s);
        }
        sinConexion = c;
        raiz.addView(c, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        b.requestFocus();
    }

    private void quitaSinConexion() {
        if (sinConexion == null) return;
        raiz.removeView(sinConexion);
        sinConexion = null;
        web.requestFocus();
    }

    private void preguntaServidor() {
        EditText e = new EditText(this);
        e.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_URI);
        e.setSingleLine(true);
        e.setHint("http://192.168.1.20:3000");
        e.setText(servidor());
        new AlertDialog.Builder(this).setTitle(R.string.servidor_titulo).setMessage(R.string.servidor_texto).setView(e)
                .setCancelable(!servidor().isEmpty())
                .setPositiveButton(R.string.abrir, (d, q) -> {
                    String s = e.getText().toString().trim();
                    if (!s.contains("://")) s = (s.matches("^[0-9.]+(:.*)?$") || s.startsWith("localhost") ? "http://" : "https://") + s;
                    Uri u = Uri.parse(s);
                    if (u.getHost() == null || u.getHost().isEmpty()) {
                        preguntaServidor();
                        return;
                    }
                    getPreferences(MODE_PRIVATE).edit().putString("servidor", u.getScheme() + "://" + u.getAuthority()).apply();
                    web.clearHistory();
                    abre(null);
                }).show();
    }

    // ---------- cámara, fotos y pantalla completa ----------
    private class Pagina extends WebChromeClient {
        @Override
        public void onPermissionRequest(PermissionRequest r) {
            boolean camara = r.getResources().length == 1 && PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(r.getResources()[0]);
            if (!camara || !esNuestra(r.getOrigin())) {
                r.deny();
            } else if (tiene(Manifest.permission.CAMERA)) {
                r.grant(r.getResources());
            } else {
                if (esperaCamara != null) esperaCamara.deny();
                esperaCamara = r;
                requestPermissions(new String[]{Manifest.permission.CAMERA}, PIDE_CAMARA_QR);
            }
        }

        @Override
        public void onPermissionRequestCanceled(PermissionRequest r) {
            if (esperaCamara == r) esperaCamara = null;
        }

        @Override
        public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> responde, FileChooserParams p) {
            if (esperaFichero != null) esperaFichero.onReceiveValue(null);
            esperaFichero = responde;
            pideFichero = p;
            if (puedeFotografiar() && !tiene(Manifest.permission.CAMERA)) requestPermissions(new String[]{Manifest.permission.CAMERA}, PIDE_CAMARA_FOTO);
            else eligeFichero();
            return true;
        }

        @Override
        public void onShowCustomView(View v, CustomViewCallback c) {
            if (aparte != null) onHideCustomView();
            aparte = v;
            cierraAparte = c;
            raiz.addView(v, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
            completa(true);
        }

        @Override
        public void onHideCustomView() {
            if (aparte == null) return;
            raiz.removeView(aparte);
            aparte = null;
            cierraAparte.onCustomViewHidden();
            String url = web.getUrl();
            completa(url != null && String.valueOf(Uri.parse(url).getPath()).startsWith("/pantalla/"));
        }
    }

    private boolean tiene(String permiso) {
        return Build.VERSION.SDK_INT < 23 || checkSelfPermission(permiso) == PackageManager.PERMISSION_GRANTED;
    }

    private boolean puedeFotografiar() {
        return Build.VERSION.SDK_INT >= 29 && getPackageManager().hasSystemFeature(PackageManager.FEATURE_CAMERA_ANY);
    }

    private void eligeFichero() {
        if (esperaFichero == null) return;
        // El sistema solo mira el primer tipo que pide la web (JPEG): se piden todos.
        Intent galeria = pideFichero.createIntent().setType("image/*").putExtra(Intent.EXTRA_MIME_TYPES, new String[]{"image/jpeg", "image/png", "image/webp"});
        Intent i = Intent.createChooser(galeria, getString(R.string.elige_foto));
        fotoNueva = null;
        if (puedeFotografiar() && tiene(Manifest.permission.CAMERA)) {
            try {
                ContentValues v = new ContentValues();
                v.put(MediaStore.Images.Media.DISPLAY_NAME, "hazpina-" + System.currentTimeMillis() + ".jpg");
                v.put(MediaStore.Images.Media.MIME_TYPE, "image/jpeg");
                fotoNueva = getContentResolver().insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, v);
            } catch (RuntimeException e) {
                fotoNueva = null; // sin espacio o sin almacén: queda la galería
            }
            if (fotoNueva != null) {
                Intent foto = new Intent(MediaStore.ACTION_IMAGE_CAPTURE).putExtra(MediaStore.EXTRA_OUTPUT, fotoNueva)
                        .addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION | Intent.FLAG_GRANT_READ_URI_PERMISSION);
                i.putExtra(Intent.EXTRA_INITIAL_INTENTS, new Intent[]{foto});
            }
        }
        try {
            startActivityForResult(i, PIDE_FICHERO);
        } catch (ActivityNotFoundException e) {
            entregaFichero(null);
            Toast.makeText(this, R.string.sin_aplicacion, Toast.LENGTH_LONG).show();
        }
    }

    private void entregaFichero(Uri[] u) {
        ValueCallback<Uri[]> r = esperaFichero;
        esperaFichero = null;
        if (r != null) r.onReceiveValue(u);
    }

    @Override
    protected void onActivityResult(int que, int como, Intent datos) {
        super.onActivityResult(que, como, datos);
        if (que != PIDE_FICHERO) return;
        Uri[] u = WebChromeClient.FileChooserParams.parseResult(como, datos);
        if (u == null && como == RESULT_OK && datos != null && datos.getClipData() != null) {
            u = new Uri[datos.getClipData().getItemCount()];
            for (int k = 0; k < u.length; k++) u[k] = datos.getClipData().getItemAt(k).getUri();
        }
        if (fotoNueva != null) {
            if (u == null && como == RESULT_OK) u = new Uri[]{fotoNueva};
            else borraFotoVacia();
            fotoNueva = null;
        }
        entregaFichero(u);
    }

    private void borraFotoVacia() {
        try {
            getContentResolver().delete(fotoNueva, null, null); // solo el hueco que creamos nosotros
        } catch (RuntimeException ignorado) {
            // el sistema lo limpia solo
        }
    }

    @Override
    public void onRequestPermissionsResult(int que, String[] permisos, int[] dados) {
        boolean si = dados.length > 0 && dados[0] == PackageManager.PERMISSION_GRANTED;
        if (que == PIDE_CAMARA_QR && esperaCamara != null) {
            if (si) esperaCamara.grant(esperaCamara.getResources());
            else esperaCamara.deny();
            esperaCamara = null;
        } else if (que == PIDE_CAMARA_FOTO) {
            eligeFichero();
        } else if (que == PIDE_GUARDAR && esperaDescarga != null) {
            String[] d = esperaDescarga;
            esperaDescarga = null;
            if (si) descarga(d[0], d[1], d[2]);
        }
    }

    // ---------- descargas e impresión ----------
    private void descarga(String url, String disposicion, String tipo) {
        if (!esNuestra(Uri.parse(url))) return;
        if (Build.VERSION.SDK_INT >= 23 && Build.VERSION.SDK_INT < 29 && !tiene(Manifest.permission.WRITE_EXTERNAL_STORAGE)) {
            esperaDescarga = new String[]{url, disposicion, tipo};
            requestPermissions(new String[]{Manifest.permission.WRITE_EXTERNAL_STORAGE}, PIDE_GUARDAR);
            return;
        }
        String nombre = URLUtil.guessFileName(url, disposicion, tipo);
        try {
            DownloadManager.Request r = new DownloadManager.Request(Uri.parse(url)).setMimeType(tipo).setTitle(nombre)
                    .setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED)
                    .setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, nombre);
            String galletas = CookieManager.getInstance().getCookie(url);
            if (galletas != null) r.addRequestHeader("Cookie", galletas);
            r.addRequestHeader("User-Agent", web.getSettings().getUserAgentString());
            ((DownloadManager) getSystemService(Context.DOWNLOAD_SERVICE)).enqueue(r);
            Toast.makeText(this, getString(R.string.descargando, nombre), Toast.LENGTH_LONG).show();
        } catch (RuntimeException e) {
            Toast.makeText(this, R.string.sin_descarga, Toast.LENGTH_LONG).show();
        }
    }

    private void imprime() {
        PrintManager p = (PrintManager) getSystemService(Context.PRINT_SERVICE);
        if (p == null) {
            Toast.makeText(this, R.string.sin_impresora, Toast.LENGTH_LONG).show();
            return;
        }
        String n = getString(R.string.app_name);
        p.print(n, web.createPrintDocumentAdapter(n), new PrintAttributes.Builder().setMediaSize(PrintAttributes.MediaSize.ISO_A4).build());
    }

    // ---------- voz del presentador ----------
    private void preparaVoz() {
        voz = new TextToSpeech(this, estado -> runOnUiThread(() -> {
            if (estado != TextToSpeech.SUCCESS || voz == null) return;
            int r = voz.setLanguage(new Locale("es", "ES"));
            if (r < TextToSpeech.LANG_AVAILABLE) r = voz.setLanguage(new Locale("es"));
            if (r < TextToSpeech.LANG_AVAILABLE) return;
            voz.setOnUtteranceProgressListener(new UtteranceProgressListener() {
                @Override public void onStart(String id) { }
                @Override public void onDone(String id) { avisaVoz("fin", id); }
                @Override public void onError(String id) { avisaVoz("error", id); }
            });
            hayVoz = true;
            avisaVoz("lista", "0");
        }));
    }

    private void avisaVoz(String que, String id) {
        if (!id.matches("\\d+")) return;
        runOnUiThread(() -> {
            if (web != null) web.evaluateJavascript("window.pinaVoz&&pinaVoz('" + que + "','" + id + "')", null);
        });
    }

    /** Lo que la web puede pedirle a la aplicación (ver public/js/arranque.js). */
    private class Puente {
        @JavascriptInterface
        public boolean hayVoz() {
            return hayVoz;
        }

        @JavascriptInterface
        public void di(String texto, String id, float ritmo, float volumen) {
            TextToSpeech v = voz;
            if (!hayVoz || v == null) {
                avisaVoz("error", id);
                return;
            }
            v.setSpeechRate(Math.max(.5f, Math.min(2f, ritmo)));
            Bundle b = new Bundle();
            b.putFloat(TextToSpeech.Engine.KEY_PARAM_VOLUME, Math.max(0f, Math.min(1f, volumen)));
            if (v.speak(texto, TextToSpeech.QUEUE_ADD, b, id) != TextToSpeech.SUCCESS) avisaVoz("error", id);
        }

        @JavascriptInterface
        public void calla() {
            TextToSpeech v = voz;
            if (v != null) v.stop();
        }

        @JavascriptInterface
        public void imprime() {
            runOnUiThread(Principal.this::imprime);
        }
    }

    private class PuenteDePrueba extends Puente {
        @JavascriptInterface
        public void servidor() {
            runOnUiThread(Principal.this::preguntaServidor);
        }
    }

    // ---------- vida de la aplicación ----------
    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        if (sinConexion == null && web != null && web.canGoBack()) web.goBack();
        else super.onBackPressed();
    }

    @Override
    protected void onSaveInstanceState(Bundle b) {
        super.onSaveInstanceState(b);
        if (web != null) web.saveState(b);
    }

    @Override
    protected void onPause() {
        super.onPause();
        CookieManager.getInstance().flush();
    }

    @Override
    protected void onStop() {
        super.onStop();
        if (voz != null) voz.stop();
        if (web != null) web.onPause();
    }

    @Override
    protected void onStart() {
        super.onStart();
        if (web != null) web.onResume();
    }

    @Override
    protected void onDestroy() {
        TextToSpeech v = voz;
        voz = null;
        hayVoz = false;
        if (v != null) v.shutdown();
        if (web != null) {
            raiz.removeView(web);
            web.destroy();
            web = null;
        }
        super.onDestroy();
    }
}
