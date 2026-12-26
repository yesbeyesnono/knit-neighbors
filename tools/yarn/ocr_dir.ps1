# 폴더 안 그림(jpg·png)을 Windows 기본 글자 읽기(한국어)로 읽어 같은 이름의 .txt 로 적는다.
# 쓰는 법: powershell -File tools/yarn/ocr_dir.ps1 <폴더>   (아래 폴더까지, 이미 읽은 그림은 건너뜀)
param([string]$Dir)
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$null = [Windows.Media.Ocr.OcrEngine,Windows.Foundation,ContentType=WindowsRuntime]
$null = [Windows.Graphics.Imaging.BitmapDecoder,Windows.Graphics,ContentType=WindowsRuntime]
$null = [Windows.Storage.StorageFile,Windows.Storage,ContentType=WindowsRuntime]
$null = [Windows.Globalization.Language,Windows.Globalization,ContentType=WindowsRuntime]
$asTask = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' })[0]
function Await($op, [Type]$t) { $task = $asTask.MakeGenericMethod($t).Invoke($null, @($op)); $task.Wait() | Out-Null; $task.Result }
$lang = [Windows.Globalization.Language]::new('ko')
$eng = [Windows.Media.Ocr.OcrEngine]::TryCreateFromLanguage($lang)
$n = 0
Get-ChildItem -LiteralPath $Dir -File -Recurse | Where-Object { $_.Extension -match '\.(jpg|jpeg|png)$' } | ForEach-Object {
  $out = [IO.Path]::ChangeExtension($_.FullName, '.txt')
  if (Test-Path -LiteralPath $out) { return }
  try {
    $f = Await ([Windows.Storage.StorageFile]::GetFileFromPathAsync($_.FullName)) ([Windows.Storage.StorageFile])
    $s = Await ($f.OpenAsync([Windows.Storage.FileAccessMode]::Read)) ([Windows.Storage.Streams.IRandomAccessStream])
    $d = Await ([Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync($s)) ([Windows.Graphics.Imaging.BitmapDecoder])
    $b = Await ($d.GetSoftwareBitmapAsync()) ([Windows.Graphics.Imaging.SoftwareBitmap])
    $r = Await ($eng.RecognizeAsync($b)) ([Windows.Media.Ocr.OcrResult])
    $txt = ($r.Lines | ForEach-Object { $_.Text }) -join "`n"
    [IO.File]::WriteAllText($out, $txt, [Text.Encoding]::UTF8)
    $s.Dispose(); $n++
  } catch { [IO.File]::WriteAllText($out, '', [Text.Encoding]::UTF8) }
}
Write-Output "read $n"
