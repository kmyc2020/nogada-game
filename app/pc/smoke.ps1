# 프로그램을 켜서 창이 떴는지 보고 화면을 찍는다. 쓰는 법: smoke.ps1 <exe> <화면을 둘 폴더>
param([string]$Exe, [string]$Out)
$ErrorActionPreference = 'Stop'
New-Item -ItemType Directory -Force $Out | Out-Null
$p = Start-Process -FilePath (Resolve-Path $Exe) -PassThru
Start-Sleep 25
$p.Refresh()
Add-Type -AssemblyName System.Windows.Forms, System.Drawing
$b = [System.Windows.Forms.Screen]::PrimaryScreen.Bounds
$bmp = New-Object System.Drawing.Bitmap $b.Width, $b.Height
[System.Drawing.Graphics]::FromImage($bmp).CopyFromScreen($b.Location, [System.Drawing.Point]::Empty, $b.Size)
$bmp.Save((Join-Path (Resolve-Path $Out) 'window.png'))
$small = New-Object System.Drawing.Bitmap $bmp, ([int]($b.Width / 2)), ([int]($b.Height / 2))
$ms = New-Object System.IO.MemoryStream
$small.Save($ms, [System.Drawing.Imaging.ImageFormat]::Jpeg)
Write-Output "화면 window: $([Convert]::ToBase64String($ms.ToArray()))"
if ($p.HasExited) { throw "켜자마자 꺼졌습니다($($p.ExitCode))" }
if ($p.MainWindowHandle -eq 0) { throw '창이 뜨지 않았습니다' }
if (-not (Get-Process msedgewebview2 -ErrorAction SilentlyContinue)) { throw '화면을 그리는 WebView2가 없습니다' }
Stop-Process -Id $p.Id
