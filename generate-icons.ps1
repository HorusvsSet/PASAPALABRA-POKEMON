<#
.SYNOPSIS
    Genera todos los iconos PNG necesarios para el PWA a partir del SVG
.DESCRIPTION
    Usa .NET System.Drawing (built-in en Windows) para convertir icon.svg a múltiples tamaños PNG
    No requiere instalaciones externas - funciona en Windows estándar
#>

param(
    [string]$SvgPath = ".\icon.svg",
    [string]$OutputDir = "."
)

$Sizes = @(72, 96, 128, 144, 152, 192, 384, 512)

Write-Host "🎮 Generando iconos PWA para Rosco Pokémon..." -ForegroundColor Yellow

# Cargar ensamblados necesarios
Add-Type -AssemblyName System.Drawing
Add-Type -AssemblyName System.Windows.Forms

# Verificar que el SVG existe
if (-not (Test-Path $SvgPath)) {
    Write-Error "No se encuentra $SvgPath"
    exit 1
}

# Crear directorio de salida si no existe
if (-not (Test-Path $OutputDir)) {
    New-Item -ItemType Directory -Path $OutputDir -Force | Out-Null
}

# Función para renderizar SVG a bitmap usando WebBrowser control (truco para SVG)
function RenderSvgToBitmap {
    param([string]$SvgFile, [int]$Width, [int]$Height)

    # Usar un WebBrowser control oculto para renderizar SVG
    $browser = New-Object System.Windows.Forms.WebBrowser
    $browser.Width = $Width
    $browser.Height = $Height
    $browser.ScrollBarsEnabled = $false
    $browser.ScriptErrorsSuppressed = $true

    $html = @"
<!DOCTYPE html>
<html>
<head>
    <meta charset="utf-8">
    <style>
        body { margin: 0; padding: 0; background: transparent; width: ${Width}px; height: ${Height}px; }
        svg { width: 100%; height: 100%; display: block; }
    </style>
</head>
<body>
    $(Get-Content $SvgFile -Raw)
</body>
</html>
"@

    $browser.DocumentText = $html

    # Esperar a que cargue
    $start = Get-Date
    while ($browser.ReadyState -ne 'Complete') {
        System.Windows.Forms.Application::DoEvents()
        if ((Get-Date) - $start).TotalSeconds -gt 10 {
            throw "Timeout renderizando SVG"
        }
        Start-Sleep -Milliseconds 50
    }

    # Capturar bitmap
    $bitmap = New-Object System.Drawing.Bitmap($Width, $Height)
    $browser.DrawToBitmap($bitmap, New-Object System.Drawing.Rectangle(0, 0, $Width, $Height))

    return $bitmap
}

# Generar cada tamaño
foreach ($size in $Sizes) {
    $output = Join-Path $OutputDir "icon-$size.png"
    Write-Host "  Generando $size×$size..." -NoNewline

    try {
        $bmp = RenderSvgToBitmap $SvgPath $size $size
        $bmp.Save($output, [System.Drawing.Imaging.ImageFormat]::Png)
        $bmp.Dispose()
        Write-Host " ✅" -ForegroundColor Green
    } catch {
        Write-Host " ❌" -ForegroundColor Red
        Write-Warning "Error: $($_.Exception.Message)"

        # Fallback: crear PNG simple de color sólido
        $fallback = New-Object System.Drawing.Bitmap($size, $size)
        $g = [System.Drawing.Graphics]::FromImage($fallback)
        $brush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(26, 26, 46))
        $g.FillRectangle($brush, 0, 0, $size, $size)

        # Dibujar círculo amarillo simple
        $pen = New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(255, 203, 5), 4)
        $g.DrawEllipse($pen, 10, 10, $size - 20, $size - 20)

        $fallback.Save($output, [System.Drawing.Imaging.ImageFormat]::Png)
        $fallback.Dispose()
        $g.Dispose()
        $brush.Dispose()
        $pen.Dispose()
        Write-Host "  (usando fallback simple)" -ForegroundColor Yellow
    }
}

# Generar favicon.ico (16, 32, 48)
Write-Host "  Generando favicon.ico..." -NoNewline
try {
    $iconSizes = @(16, 32, 48)
    $iconStream = New-Object System.IO.MemoryStream
    $iconWriter = New-Object System.IO.BinaryWriter($iconStream)

    # ICONDIR header
    $iconWriter.Write([ushort]0)   // Reserved
    $iconWriter.Write([ushort]1)   // Type 1 = ICO
    $iconWriter.Write([ushort]$iconSizes.Count)

    $offset = 6 + ($iconSizes.Count * 16)
    $imageData = @()

    foreach ($iconSize in $iconSizes) {
        $bmp = RenderSvgToBitmap $SvgPath $iconSize $iconSize
        $ms = New-Object System.IO.MemoryStream
        $bmp.Save($ms, [System.Drawing.Imaging.ImageFormat]::Png)
        $pngBytes = $ms.ToArray()
        $ms.Dispose()
        $bmp.Dispose()

        # ICONDIRENTRY
        $iconWriter.Write([byte]$iconSize)
        $iconWriter.Write([byte]$iconSize)
        $iconWriter.Write([byte]0)      // Color count
        $iconWriter.Write([byte]0)      // Reserved
        $iconWriter.Write([ushort]0)    // Planes
        $iconWriter.Write([ushort]32)   // Bit count
        $iconWriter.Write([uint]$pngBytes.Length)
        $iconWriter.Write([uint]$offset)

        $imageData += $pngBytes
        $offset += $pngBytes.Length
    }

    # Escribir datos de imagen
    foreach ($bytes in $imageData) {
        $iconWriter.Write($bytes)
    }

    $iconWriter.Flush()
    [System.IO.File]::WriteAllBytes((Join-Path $OutputDir "favicon.ico"), $iconStream.ToArray())
    $iconStream.Dispose()
    Write-Host " ✅" -ForegroundColor Green
} catch {
    Write-Host " ❌" -ForegroundColor Red
    Write-Warning "Error favicon: $($_.Exception.Message)"
}

Write-Host ""
Write-Host "🎉 ¡Iconos generados correctamente!" -ForegroundColor Green
Write-Host "Archivos creados:" -ForegroundColor Cyan
Get-ChildItem $OutputDir -Filter "icon-*.png" | ForEach-Object { Write-Host "  $($_.Name) ($($_.Length) bytes)" }
if (Test-Path (Join-Path $OutputDir "favicon.ico")) {
    Write-Host "  favicon.ico"
}