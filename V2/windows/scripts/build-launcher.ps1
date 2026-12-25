$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$compiler = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
$output = Join-Path $root 'Codex用量监控.exe'
$assets = Join-Path $root 'outputs'
[void][IO.Directory]::CreateDirectory($assets)
$icon = Join-Path $assets 'monitor.ico'
Add-Type -AssemblyName System.Drawing
$bitmap = [Drawing.Bitmap]::new(128, 128)
$graphics = [Drawing.Graphics]::FromImage($bitmap)
$graphics.SmoothingMode = 'AntiAlias'
$shape = [Drawing.Drawing2D.GraphicsPath]::new()
foreach ($arc in @(@(2,2,180),@(64,2,270),@(64,64,0),@(2,64,90))) {
    $shape.AddArc($arc[0], $arc[1], 62, 62, $arc[2], 90)
}
$shape.CloseFigure()
$fill = [Drawing.Drawing2D.LinearGradientBrush]::new([Drawing.Rectangle]::new(0,0,128,128),
    [Drawing.Color]::FromArgb(40,99,205), [Drawing.Color]::FromArgb(13,33,75), 55)
$graphics.FillPath($fill, $shape)
$pen = [Drawing.Pen]::new([Drawing.Color]::White, 10)
$pen.StartCap = $pen.EndCap = $pen.LineJoin = 'Round'
$graphics.DrawLines($pen, [Drawing.Point[]]@(
    [Drawing.Point]::new(21,70), [Drawing.Point]::new(39,70), [Drawing.Point]::new(53,36),
    [Drawing.Point]::new(73,94), [Drawing.Point]::new(87,61), [Drawing.Point]::new(106,61)))
$graphics.FillEllipse([Drawing.Brushes]::Aquamarine, 96,51,20,20)
$stream = [IO.File]::Create($icon)
try {
    $image = [Drawing.Icon]::FromHandle($bitmap.GetHicon())
    $image.Save($stream)
    $image.Dispose()
} finally {
    $stream.Dispose()
    $pen.Dispose()
    $fill.Dispose()
    $shape.Dispose()
    $graphics.Dispose()
    $bitmap.Dispose()
}
$resources = Get-ChildItem (Join-Path $root 'src') -File |
    Where-Object { $_.Name -ne 'standalone.mjs' -and $_.Extension -in '.mjs','.js' } |
    ForEach-Object { "/resource:$($_.FullName),$($_.Name)" }
& $compiler /nologo /target:winexe /optimize+ /codepage:65001 "/win32icon:$icon" "/out:$output" @resources (Join-Path $PSScriptRoot 'Launcher.cs')
if ($LASTEXITCODE -ne 0) { throw '启动器编译失败' }
Get-Item -LiteralPath $output
