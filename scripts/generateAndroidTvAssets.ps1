Add-Type -AssemblyName System.Drawing

$repoRoot = Split-Path -Parent $PSScriptRoot
$logoPath = Join-Path $repoRoot "static\images\logo.png"
$resDir = Join-Path $repoRoot "android\app\src\main\res"

if (-not (Test-Path $logoPath)) {
  Write-Error "No se encontró static\images\logo.png"
  exit 1
}

$srcImg = [System.Drawing.Image]::FromFile($logoPath)

function Save-CenteredGraphic {
  param(
    [string]$OutPath,
    [int]$Width,
    [int]$Height,
    [double]$PaddingRatio = 0.84,
    [bool]$AddRedBar = $false
  )

  $dir = Split-Path -Parent $OutPath
  if (-not (Test-Path $dir)) {
    New-Item -ItemType Directory -Path $dir -Force | Out-Null
  }

  $bmp = New-Object System.Drawing.Bitmap($Width, $Height)
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
  $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
  $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality

  $bgBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(255, 20, 20, 20))
  $g.FillRectangle($bgBrush, 0, 0, $Width, $Height)

  if ($AddRedBar) {
    $barH = [Math]::Max(4, [int][Math]::Round($Height * 0.035))
    $redBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(255, 229, 9, 20))
    $g.FillRectangle($redBrush, 0, $Height - $barH, $Width, $barH)
    $redBrush.Dispose()
  }

  $maxW = $Width * $PaddingRatio
  $maxH = $Height * $PaddingRatio
  $scale = [Math]::Min($maxW / $srcImg.Width, $maxH / $srcImg.Height)
  $drawW = [int][Math]::Round($srcImg.Width * $scale)
  $drawH = [int][Math]::Round($srcImg.Height * $scale)
  $drawX = [int][Math]::Round(($Width - $drawW) / 2.0)
  $drawY = [int][Math]::Round(($Height - $drawH) / 2.0)

  $g.DrawImage($srcImg, $drawX, $drawY, $drawW, $drawH)

  $bmp.Save($OutPath, [System.Drawing.Imaging.ImageFormat]::Png)
  $bgBrush.Dispose()
  $g.Dispose()
  $bmp.Dispose()
}

# 1. Banner oficial Android TV / Google TV (320x180)
Save-CenteredGraphic -OutPath (Join-Path $resDir "drawable-xhdpi\tv_banner.png") -Width 320 -Height 180 -PaddingRatio 0.86 -AddRedBar $true
Save-CenteredGraphic -OutPath (Join-Path $resDir "drawable\tv_banner.png") -Width 320 -Height 180 -PaddingRatio 0.86 -AddRedBar $true

# 2. Iconos de aplicación en todas las densidades
$densities = @{
  "mipmap-mdpi"    = 48
  "mipmap-hdpi"    = 72
  "mipmap-xhdpi"   = 96
  "mipmap-xxhdpi"  = 144
  "mipmap-xxxhdpi" = 192
}

foreach ($entry in $densities.GetEnumerator()) {
  $folder = Join-Path $resDir $entry.Key
  $size = $entry.Value
  Save-CenteredGraphic -OutPath (Join-Path $folder "ic_launcher.png") -Width $size -Height $size -PaddingRatio 0.88
  Save-CenteredGraphic -OutPath (Join-Path $folder "ic_launcher_round.png") -Width $size -Height $size -PaddingRatio 0.85
  Save-CenteredGraphic -OutPath (Join-Path $folder "ic_launcher_foreground.png") -Width $size -Height $size -PaddingRatio 0.66
}

# 3. Reemplazar el splash por defecto de Capacitor por el splash oscuro #141414 con logo Zapping Stream
Save-CenteredGraphic -OutPath (Join-Path $resDir "drawable\splash.png") -Width 1280 -Height 720 -PaddingRatio 0.38
$splashFolders = @(
  "drawable-land-mdpi", "drawable-land-hdpi", "drawable-land-xhdpi", "drawable-land-xxhdpi", "drawable-land-xxxhdpi",
  "drawable-port-mdpi", "drawable-port-hdpi", "drawable-port-xhdpi", "drawable-port-xxhdpi", "drawable-port-xxxhdpi"
)
foreach ($sf in $splashFolders) {
  Save-CenteredGraphic -OutPath (Join-Path $resDir "$sf\splash.png") -Width 1280 -Height 720 -PaddingRatio 0.38
}

$srcImg.Dispose()
Write-Output "Assets de Android TV (tv_banner, iconos y splash Zapping Stream) generados correctamente."
