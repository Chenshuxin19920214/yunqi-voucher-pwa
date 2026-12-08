package com.qingqiu.voucher;

import android.Manifest;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.os.Bundle;
import android.view.View;
import android.widget.TextView;
import android.widget.Toast;
import androidx.annotation.NonNull;
import androidx.appcompat.app.AppCompatActivity;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;
import com.google.zxing.BarcodeFormat;
import com.google.zxing.ResultPoint;
import com.journeyapps.barcodescanner.BarcodeCallback;
import com.journeyapps.barcodescanner.BarcodeResult;
import com.journeyapps.barcodescanner.DecoratedBarcodeView;
import com.journeyapps.barcodescanner.DefaultDecoderFactory;
import com.journeyapps.barcodescanner.camera.CameraSettings;
import java.util.Collections;
import java.util.List;

public class QingqiuScanActivity extends AppCompatActivity {

    public static final String EXTRA_CODE = "scanned_code";
    private static final int REQ_CAMERA_PERMISSION = 1001;

    private DecoratedBarcodeView barcodeView;
    private TextView torchBtn;
    private boolean torchOn = false;
    private boolean finished = false;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setContentView(R.layout.activity_qingqiu_scan);

        barcodeView = findViewById(R.id.zxing_barcode_scanner);
        torchBtn = findViewById(R.id.btn_scan_torch);
        TextView backBtn = findViewById(R.id.btn_scan_back);

        // Configure QR-only decoder + rear camera continuous hardware autofocus for instant scan!
        barcodeView.getBarcodeView().setDecoderFactory(
            new DefaultDecoderFactory(Collections.singletonList(BarcodeFormat.QR_CODE))
        );
        CameraSettings settings = new CameraSettings();
        settings.setRequestedCameraId(0);
        settings.setAutoFocusEnabled(true);
        settings.setFocusMode(CameraSettings.FocusMode.CONTINUOUS);
        barcodeView.getBarcodeView().setCameraSettings(settings);
        barcodeView.setStatusText("");

        backBtn.setOnClickListener(v -> {
            setResult(RESULT_CANCELED);
            finish();
        });

        boolean hasFlash = getPackageManager().hasSystemFeature(PackageManager.FEATURE_CAMERA_FLASH);
        if (!hasFlash) {
            torchBtn.setVisibility(View.INVISIBLE);
        } else {
            torchBtn.setOnClickListener(v -> {
                torchOn = !torchOn;
                if (torchOn) {
                    barcodeView.setTorchOn();
                    torchBtn.setText("关灯");
                } else {
                    barcodeView.setTorchOff();
                    torchBtn.setText("开灯");
                }
            });
        }

        barcodeView.decodeContinuous(
            new BarcodeCallback() {
                @Override
                public void barcodeResult(BarcodeResult result) {
                    if (finished || result == null || result.getText() == null) return;
                    String code = result.getText().trim();
                    if (code.isEmpty()) return;
                    finished = true;
                    barcodeView.pause();
                    Intent data = new Intent();
                    data.putExtra(EXTRA_CODE, code);
                    setResult(RESULT_OK, data);
                    finish();
                }

                @Override
                public void possibleResultPoints(List<ResultPoint> resultPoints) {
                    // optional
                }
            }
        );

        if (ContextCompat.checkSelfPermission(this, Manifest.permission.CAMERA)
            != PackageManager.PERMISSION_GRANTED) {
            ActivityCompat.requestPermissions(
                this,
                new String[] { Manifest.permission.CAMERA },
                REQ_CAMERA_PERMISSION
            );
        }
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.CAMERA)
            == PackageManager.PERMISSION_GRANTED) {
            barcodeView.resume();
        }
    }

    @Override
    protected void onPause() {
        super.onPause();
        barcodeView.pause();
    }

    @Override
    public void onRequestPermissionsResult(
        int requestCode,
        @NonNull String[] permissions,
        @NonNull int[] grantResults
    ) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode == REQ_CAMERA_PERMISSION) {
            if (grantResults.length > 0 && grantResults[0] == PackageManager.PERMISSION_GRANTED) {
                barcodeView.resume();
            } else {
                Toast.makeText(this, "需要相机权限才能扫码核销", Toast.LENGTH_LONG).show();
                setResult(RESULT_CANCELED);
                finish();
            }
        }
    }
}
