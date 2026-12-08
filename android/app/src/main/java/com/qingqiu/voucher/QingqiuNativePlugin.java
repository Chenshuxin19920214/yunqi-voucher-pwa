package com.qingqiu.voucher;

import android.app.Activity;
import android.content.ContentValues;
import android.content.Intent;
import android.media.MediaScannerConnection;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;
import androidx.activity.result.ActivityResult;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;

@CapacitorPlugin(name = "QingqiuNative")
public class QingqiuNativePlugin extends Plugin {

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

    @PluginMethod
    public void scanQrCode(PluginCall call) {
        Intent intent = new Intent(getContext(), QingqiuScanActivity.class);
        startActivityForResult(call, intent, "handleScanResult");
    }

    @ActivityCallback
    private void handleScanResult(PluginCall call, ActivityResult result) {
        if (call == null) return;
        JSObject ret = new JSObject();
        if (result.getResultCode() == Activity.RESULT_OK && result.getData() != null) {
            String code = result.getData().getStringExtra(QingqiuScanActivity.EXTRA_CODE);
            ret.put("ok", true);
            ret.put("code", code != null ? code : "");
            call.resolve(ret);
        } else {
            ret.put("ok", false);
            ret.put("cancelled", true);
            call.resolve(ret);
        }
    }

    @PluginMethod
    public void saveImageToGallery(PluginCall call) {
        String dataUrl = call.getString("dataUrl");
        String filename = call.getString("filename", "qingqiu_voucher.png");
        if (dataUrl == null || dataUrl.isEmpty()) {
            call.reject("缺少图片数据");
            return;
        }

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

                Uri uri = getContext().getContentResolver().insert(
                    MediaStore.Images.Media.EXTERNAL_CONTENT_URI,
                    values
                );
                if (uri == null) {
                    call.reject("创建相册文件失败");
                    return;
                }
                try (OutputStream out = getContext().getContentResolver().openOutputStream(uri)) {
                    if (out == null) {
                        call.reject("写入相册失败");
                        return;
                    }
                    out.write(bytes);
                    out.flush();
                }
                values.clear();
                values.put(MediaStore.Images.Media.IS_PENDING, 0);
                getContext().getContentResolver().update(uri, values, null, null);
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
                    getContext(),
                    new String[] { outFile.getAbsolutePath() },
                    new String[] { "image/png" },
                    null
                );
            }

            JSObject ret = new JSObject();
            ret.put("ok", true);
            ret.put("message", "已保存到手机相册（相册 / 青丘验券）");
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("保存失败：" + e.getMessage());
        }
    }

    @PluginMethod
    public void shareImage(PluginCall call) {
        String dataUrl = call.getString("dataUrl");
        String filename = call.getString("filename", "qingqiu_voucher.png");
        if (dataUrl == null || dataUrl.isEmpty()) {
            call.reject("缺少图片数据");
            return;
        }

        try {
            byte[] bytes = decodeDataUrl(dataUrl);
            String safeName = sanitizeFilename(filename, "qingqiu_voucher.png");
            if (!safeName.toLowerCase().endsWith(".png")) {
                safeName = safeName + ".png";
            }

            File shareFile = new File(getContext().getCacheDir(), safeName);
            try (FileOutputStream fos = new FileOutputStream(shareFile)) {
                fos.write(bytes);
                fos.flush();
            }

            Uri contentUri = FileProvider.getUriForFile(
                getContext(),
                getContext().getPackageName() + ".fileprovider",
                shareFile
            );

            Intent intent = new Intent(Intent.ACTION_SEND);
            intent.setType("image/png");
            intent.putExtra(Intent.EXTRA_STREAM, contentUri);
            intent.putExtra(Intent.EXTRA_SUBJECT, "青丘 · 舒缓头疗体验礼券");
            intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);

            Intent chooser = Intent.createChooser(intent, "分享青丘体验礼券");
            getActivity().runOnUiThread(() -> getActivity().startActivity(chooser));

            JSObject ret = new JSObject();
            ret.put("ok", true);
            ret.put("message", "已打开系统分享");
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("分享失败：" + e.getMessage());
        }
    }

    @PluginMethod
    public void saveBackupJson(PluginCall call) {
        String jsonText = call.getString("jsonText");
        String filename = call.getString("filename", "qingqiu_backup.json");
        if (jsonText == null || jsonText.isEmpty()) {
            call.reject("备份数据为空");
            return;
        }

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

                Uri uri = getContext().getContentResolver().insert(
                    MediaStore.Downloads.EXTERNAL_CONTENT_URI,
                    values
                );
                if (uri == null) {
                    call.reject("创建备份文件失败");
                    return;
                }
                try (OutputStream out = getContext().getContentResolver().openOutputStream(uri)) {
                    if (out == null) {
                        call.reject("写入备份文件失败");
                        return;
                    }
                    out.write(bytes);
                    out.flush();
                }
                values.clear();
                values.put(MediaStore.Downloads.IS_PENDING, 0);
                getContext().getContentResolver().update(uri, values, null, null);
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

            JSObject ret = new JSObject();
            ret.put("ok", true);
            ret.put("message", "备份已保存至手机「下载」目录：" + safeName);
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("备份失败：" + e.getMessage());
        }
    }
}
