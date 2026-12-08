package com.qingqiu.voucher;

import android.content.ContentValues;
import android.content.Intent;
import android.media.MediaScannerConnection;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;
import android.webkit.JavascriptInterface;
import android.webkit.WebSettings;
import android.webkit.WebView;
import androidx.activity.EdgeToEdge;
import androidx.core.content.FileProvider;
import com.getcapacitor.BridgeActivity;
import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import org.json.JSONObject;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);

        WebView webView = getBridge() != null ? getBridge().getWebView() : null;
        if (webView != null) {
            WebSettings settings = webView.getSettings();
            settings.setDomStorageEnabled(true);
            settings.setDatabaseEnabled(true);
            settings.setMediaPlaybackRequiresUserGesture(false);
            webView.addJavascriptInterface(new AndroidNativeBridge(), "AndroidNative");
        }
    }

    private static byte[] decodeDataUrl(String dataUrl) {
        String base64Part = dataUrl;
        int commaIdx = dataUrl.indexOf(',');
        if (commaIdx >= 0) {
            base64Part = dataUrl.substring(commaIdx + 1);
        }
        return Base64.decode(base64Part, Base64.DEFAULT);
    }

    private static String sanitizeFilename(String filename, String fallback) {
        if (filename == null || filename.trim().isEmpty()) {
            return fallback;
        }
        return filename.replaceAll("[\\\\/:*?\"<>|]", "_");
    }

    private static String jsonResult(boolean ok, String message) {
        try {
            JSONObject obj = new JSONObject();
            obj.put("ok", ok);
            obj.put("message", message);
            return obj.toString();
        } catch (Exception e) {
            return ok ? "{\"ok\":true}" : "{\"ok\":false}";
        }
    }

    public class AndroidNativeBridge {

        @JavascriptInterface
        public String saveImageToGallery(String dataUrl, String filename) {
            try {
                byte[] bytes = decodeDataUrl(dataUrl);
                String safeName = sanitizeFilename(filename, "qingqiu_voucher.png");
                if (!safeName.toLowerCase().endsWith(".png")) {
                    safeName = safeName + ".png";
                }

                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    ContentValues values = new ContentValues();
                    values.put(MediaStore.Images.Media.DISPLAY_NAME, safeName);
                    values.put(MediaStore.Images.Media.MIME_TYPE, "image/png");
                    values.put(
                        MediaStore.Images.Media.RELATIVE_PATH,
                        Environment.DIRECTORY_PICTURES + "/青丘验券"
                    );
                    values.put(MediaStore.Images.Media.IS_PENDING, 1);

                    Uri uri = getContentResolver().insert(
                        MediaStore.Images.Media.EXTERNAL_CONTENT_URI,
                        values
                    );
                    if (uri == null) {
                        return jsonResult(false, "创建相册文件失败");
                    }
                    try (OutputStream out = getContentResolver().openOutputStream(uri)) {
                        if (out == null) {
                            return jsonResult(false, "写入相册失败");
                        }
                        out.write(bytes);
                        out.flush();
                    }
                    values.clear();
                    values.put(MediaStore.Images.Media.IS_PENDING, 0);
                    getContentResolver().update(uri, values, null, null);
                } else {
                    File picturesDir = Environment.getExternalStoragePublicDirectory(
                        Environment.DIRECTORY_PICTURES
                    );
                    File targetDir = new File(picturesDir, "青丘验券");
                    if (!targetDir.exists()) {
                        targetDir.mkdirs();
                    }
                    File outFile = new File(targetDir, safeName);
                    try (FileOutputStream fos = new FileOutputStream(outFile)) {
                        fos.write(bytes);
                        fos.flush();
                    }
                    MediaScannerConnection.scanFile(
                        MainActivity.this,
                        new String[] { outFile.getAbsolutePath() },
                        new String[] { "image/png" },
                        null
                    );
                }

                return jsonResult(true, "已保存到手机相册（相册 / 青丘验券）");
            } catch (Exception e) {
                return jsonResult(false, "保存失败：" + e.getMessage());
            }
        }

        @JavascriptInterface
        public String shareImage(String dataUrl, String filename) {
            try {
                byte[] bytes = decodeDataUrl(dataUrl);
                String safeName = sanitizeFilename(filename, "qingqiu_voucher.png");
                if (!safeName.toLowerCase().endsWith(".png")) {
                    safeName = safeName + ".png";
                }

                File shareFile = new File(getCacheDir(), safeName);
                try (FileOutputStream fos = new FileOutputStream(shareFile)) {
                    fos.write(bytes);
                    fos.flush();
                }

                Uri contentUri = FileProvider.getUriForFile(
                    MainActivity.this,
                    getPackageName() + ".fileprovider",
                    shareFile
                );

                Intent intent = new Intent(Intent.ACTION_SEND);
                intent.setType("image/png");
                intent.putExtra(Intent.EXTRA_STREAM, contentUri);
                intent.putExtra(Intent.EXTRA_SUBJECT, "青丘 · 舒缓头疗体验礼券");
                intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);

                Intent chooser = Intent.createChooser(intent, "分享青丘体验礼券");
                runOnUiThread(() -> startActivity(chooser));
                return jsonResult(true, "已打开系统分享");
            } catch (Exception e) {
                return jsonResult(false, "分享失败：" + e.getMessage());
            }
        }

        @JavascriptInterface
        public String saveBackupJson(String jsonText, String filename) {
            try {
                byte[] bytes = jsonText.getBytes(StandardCharsets.UTF_8);
                String safeName = sanitizeFilename(filename, "qingqiu_backup.json");
                if (!safeName.toLowerCase().endsWith(".json")) {
                    safeName = safeName + ".json";
                }

                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    ContentValues values = new ContentValues();
                    values.put(MediaStore.Downloads.DISPLAY_NAME, safeName);
                    values.put(MediaStore.Downloads.MIME_TYPE, "application/json");
                    values.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS);
                    values.put(MediaStore.Downloads.IS_PENDING, 1);

                    Uri uri = getContentResolver().insert(
                        MediaStore.Downloads.EXTERNAL_CONTENT_URI,
                        values
                    );
                    if (uri == null) {
                        return jsonResult(false, "创建备份文件失败");
                    }
                    try (OutputStream out = getContentResolver().openOutputStream(uri)) {
                        if (out == null) {
                            return jsonResult(false, "写入备份文件失败");
                        }
                        out.write(bytes);
                        out.flush();
                    }
                    values.clear();
                    values.put(MediaStore.Downloads.IS_PENDING, 0);
                    getContentResolver().update(uri, values, null, null);
                } else {
                    File dir = Environment.getExternalStoragePublicDirectory(
                        Environment.DIRECTORY_DOWNLOADS
                    );
                    if (!dir.exists()) {
                        dir.mkdirs();
                    }
                    File outFile = new File(dir, safeName);
                    try (FileOutputStream fos = new FileOutputStream(outFile)) {
                        fos.write(bytes);
                        fos.flush();
                    }
                }

                return jsonResult(true, "备份已保存至手机「下载」目录：" + safeName);
            } catch (Exception e) {
                return jsonResult(false, "备份失败：" + e.getMessage());
            }
        }
    }
}
