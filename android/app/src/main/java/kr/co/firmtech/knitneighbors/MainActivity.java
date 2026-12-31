package kr.co.firmtech.knitneighbors;

import android.content.ContentValues;
import android.content.Intent;
import android.content.pm.ActivityInfo;
import android.content.res.Configuration;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Matrix;
import android.media.ExifInterface;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.MediaStore;
import android.util.Base64;
import android.webkit.JavascriptInterface;
import android.webkit.WebSettings;
import androidx.core.content.FileProvider;
import com.getcapacitor.BridgeActivity;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;

public class MainActivity extends BridgeActivity {
  @Override
  public void onCreate(Bundle savedInstanceState) {
    super.onCreate(savedInstanceState);
    // 폰의 '글자 크기' 설정과 무관하게 iOS 웹뷰와 같은 배율로 그린다(안드로이드만 글자가 커져 레이아웃이 깨지는 것 방지)
    WebSettings ws = getBridge().getWebView().getSettings();
    ws.setTextZoom(100);
    fitOrientation(getResources().getConfiguration());
    getBridge().getWebView().addJavascriptInterface(new KnNative(), "KnNative");
  }

  // 화면(웹)에서 만든 사진을 사진첩에 저장한다 — 뜨개 마을 런웨이 표지(2026-12-12 대표: Android 에서도 사진 저장이 되게)
  // Android 10 이상: 사진첩(Pictures/knitup)에 바로 저장(권한 필요 없음) → "saved"
  // Android 9 이하: 저장 권한을 새로 받지 않고 공유 창을 연다(거기서 갤러리·메신저 등으로 보냄) → "shared"
  // 받는 것은 JPEG 한 장(base64, 12MB 이하)뿐
  private class KnNative {
    // 웹뷰가 못 여는 사진(갤럭시 '고효율 사진' HEIC 등)을 열어 JPEG 로 바꿔 돌려준다(2026-12-19 — 회원 문의: 갤러리 사진이 "형식을 열 수 없어요")
    // 받는 것: 사진 파일(base64), 긴 변 최대 크기 → 돌려주는 것: JPEG(base64), 못 열면 ""
    @JavascriptInterface
    public String toJpeg(String b64, int max) {
      try {
        if (b64 == null || b64.length() > 44 * 1024 * 1024) return "";
        byte[] data = Base64.decode(b64, Base64.DEFAULT);
        if (max < 200) max = 200;
        if (max > 2400) max = 2400;
        BitmapFactory.Options o = new BitmapFactory.Options();
        o.inJustDecodeBounds = true;
        BitmapFactory.decodeByteArray(data, 0, data.length, o);
        if (o.outWidth <= 0 || o.outHeight <= 0) return "";
        int big = Math.max(o.outWidth, o.outHeight), ss = 1;
        while (big / (ss * 2) >= max) ss *= 2;
        o = new BitmapFactory.Options();
        o.inSampleSize = ss;
        Bitmap bm = BitmapFactory.decodeByteArray(data, 0, data.length, o);
        if (bm == null) return "";
        int deg = 0;
        try {
          ExifInterface ex = new ExifInterface(new ByteArrayInputStream(data));
          int r = ex.getAttributeInt(ExifInterface.TAG_ORIENTATION, ExifInterface.ORIENTATION_NORMAL);
          if (r == ExifInterface.ORIENTATION_ROTATE_90) deg = 90;
          else if (r == ExifInterface.ORIENTATION_ROTATE_180) deg = 180;
          else if (r == ExifInterface.ORIENTATION_ROTATE_270) deg = 270;
        } catch (Throwable e) { /* 방향 정보를 못 읽으면 그대로 */ }
        float k = Math.min(1f, (float) max / Math.max(bm.getWidth(), bm.getHeight()));
        if (deg != 0 || k < 1f) {
          Matrix m = new Matrix();
          if (k < 1f) m.postScale(k, k);
          if (deg != 0) m.postRotate(deg);
          Bitmap t = Bitmap.createBitmap(bm, 0, 0, bm.getWidth(), bm.getHeight(), m, true);
          if (t != bm) { bm.recycle(); bm = t; }
        }
        ByteArrayOutputStream os = new ByteArrayOutputStream();
        bm.compress(Bitmap.CompressFormat.JPEG, 85, os);
        bm.recycle();
        return Base64.encodeToString(os.toByteArray(), Base64.NO_WRAP);
      } catch (Throwable e) {
        return "";
      }
    }

    @JavascriptInterface
    public String saveImage(String b64) {
      try {
        if (b64 == null || b64.length() > 16 * 1024 * 1024) return "";
        byte[] data = Base64.decode(b64, Base64.DEFAULT);
        if (data.length < 4 || (data[0] & 0xFF) != 0xFF || (data[1] & 0xFF) != 0xD8) return "";   // JPEG 만
        String name = "knitup_" + System.currentTimeMillis() + ".jpg";
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
          ContentValues v = new ContentValues();
          v.put(MediaStore.Images.Media.DISPLAY_NAME, name);
          v.put(MediaStore.Images.Media.MIME_TYPE, "image/jpeg");
          v.put(MediaStore.Images.Media.RELATIVE_PATH, "Pictures/knitup");
          v.put(MediaStore.Images.Media.IS_PENDING, 1);
          Uri u = getContentResolver().insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, v);
          if (u == null) return "";
          try (OutputStream os = getContentResolver().openOutputStream(u)) {
            if (os == null) throw new java.io.IOException("no stream");
            os.write(data);
          } catch (Exception e) {
            getContentResolver().delete(u, null, null);
            return "";
          }
          ContentValues done = new ContentValues();
          done.put(MediaStore.Images.Media.IS_PENDING, 0);
          getContentResolver().update(u, done, null, null);
          return "saved";
        }
        File f = new File(getCacheDir(), name);
        try (FileOutputStream os = new FileOutputStream(f)) { os.write(data); }
        Uri u = FileProvider.getUriForFile(MainActivity.this, getPackageName() + ".fileprovider", f);
        Intent it = new Intent(Intent.ACTION_SEND);
        it.setType("image/jpeg");
        it.putExtra(Intent.EXTRA_STREAM, u);
        it.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        startActivity(Intent.createChooser(it, "사진 저장 · 공유"));
        return "shared";
      } catch (Exception e) {
        return "";
      }
    }
  }

  @Override
  public void onConfigurationChanged(Configuration newConfig) {
    super.onConfigurationChanged(newConfig);
    fitOrientation(newConfig);   // 폴드를 펼치거나 접을 때 다시 정한다
  }

  // 휴대폰(짧은 변 600dp 미만 — 접은 폴드 포함)은 세로로 고정, 패드와 펼친 폴드는 돌아가게 둔다(2026-12-09: 휴대폰을 눕히면 화면이 가운데 작은 카드로만 보였음)
  private void fitOrientation(Configuration c) {
    int want = c.smallestScreenWidthDp > 0 && c.smallestScreenWidthDp < 600
        ? ActivityInfo.SCREEN_ORIENTATION_PORTRAIT
        : ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED;
    if (getRequestedOrientation() != want) setRequestedOrientation(want);
  }
}
