package kr.co.firmtech.knitneighbors;

import android.content.pm.ActivityInfo;
import android.content.res.Configuration;
import android.os.Bundle;
import android.webkit.WebSettings;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
  @Override
  public void onCreate(Bundle savedInstanceState) {
    super.onCreate(savedInstanceState);
    // 폰의 '글자 크기' 설정과 무관하게 iOS 웹뷰와 같은 배율로 그린다(안드로이드만 글자가 커져 레이아웃이 깨지는 것 방지)
    WebSettings ws = getBridge().getWebView().getSettings();
    ws.setTextZoom(100);
    fitOrientation(getResources().getConfiguration());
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
