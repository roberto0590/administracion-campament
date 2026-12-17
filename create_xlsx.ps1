# Script para crear XLSX desde CSV usando .NET
param(
    [string]$csvPath = "C:\Users\cesar\Documents\PROYECTOS IJ 2026\administracion-campament\Reporte_Presupuesto_Campamento.csv",
    [string]$xlsxPath = "C:\Users\cesar\Documents\PROYECTOS IJ 2026\administracion-campament\Reporte_Presupuesto_Campamento.xlsx"
)

# Cargar assemblies necesarios
Add-Type -AssemblyName System.IO.Packaging
Add-Type -AssemblyName System.Xml.Linq

# Función para crear archivo XLSX
function Create-XlsxFromCsv {
    param([string]$CsvPath, [string]$XlsxPath)

    # Leer CSV
    $content = Get-Content $CsvPath -Encoding UTF8
    $lines = $content | ConvertFrom-Csv -Delimiter ";"

    # Crear estructura XML para el workbook
    $xlWb = @"
<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006" mc:Ignorable="x15" xmlns:x15="http://schemas.microsoft.com/office/spreadsheetml/2010/11/main">
    <fileVersion appName="xl" lastEdited="4" lowestEdited="4" rupBuild="16816"/>
    <workbookPr defaultTheme="1"/>
    <bookViews>
        <workbookView xWindow="0" yWindow="0" windowWidth="19020" windowHeight="11010" tabRatio="500" activeTab="0"/>
    </bookViews>
    <sheets>
        <sheet name="Reporte de Presupuesto" sheetId="1" r:id="rId1"/>
    </sheets>
    <definedNames/>
    <calcPr calcId="140080"/>
</workbook>
"@

    # Crear estructura básica del directorio temporal
    $tempDir = New-Item -ItemType Directory -Path (Join-Path $env:TEMP "xlsx_temp_$(Get-Random)") -Force
    $docPropsDir = New-Item -ItemType Directory -Path (Join-Path $tempDir "docProps") -Force
    $xlDir = New-Item -ItemType Directory -Path (Join-Path $tempDir "xl") -Force
    $rlDir = New-Item -ItemType Directory -Path (Join-Path $xlDir "worksheets") -Force
    $relDir = New-Item -ItemType Directory -Path (Join-Path $xlDir "_rels") -Force
    $relsDir = New-Item -ItemType Directory -Path (Join-Path $tempDir "_rels") -Force

    # Crear archivos necesarios

    # _rels/.rels
    $relsContent = @"
<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
    <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
    <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>
    <Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/>
</Relationships>
"@
    Set-Content -Path (Join-Path $relsDir ".rels") -Value $relsContent -Encoding UTF8

    # xl/_rels/workbook.xml.rels
    $xlRelsContent = @"
<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
    <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
    <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
    <Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/sharedStrings" Target="sharedStrings.xml"/>
</Relationships>
"@
    Set-Content -Path (Join-Path $relDir "workbook.xml.rels") -Value $xlRelsContent -Encoding UTF8

    # [Content_Types].xml
    $ctContent = @"
<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
    <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
    <Default Extension="xml" ContentType="application/xml"/>
    <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
    <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
    <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
    <Override PartName="/xl/sharedStrings.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sharedStrings+xml"/>
    <Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>
    <Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.custom-properties+xml"/>
</Types>
"@
    Set-Content -Path (Join-Path $tempDir "[Content_Types].xml") -Value $ctContent -Encoding UTF8

    # docProps/core.xml
    $corePropsContent = @"
<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/officeDocument/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:dcmitype="http://purl.org/dc/dcmitype/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
    <dc:creator>Administracion Campamento</dc:creator>
    <cp:lastModifiedBy>Admin</cp:lastModifiedBy>
    <dcterms:created xsi:type="dcterms:W3CDTF">$(Get-Date -Format 'yyyy-MM-ddTHH:mm:ssZ')</dcterms:created>
    <dcterms:modified xsi:type="dcterms:W3CDTF">$(Get-Date -Format 'yyyy-MM-ddTHH:mm:ssZ')</dcterms:modified>
</cp:coreProperties>
"@
    Set-Content -Path (Join-Path $docPropsDir "core.xml") -Value $corePropsContent -Encoding UTF8

    # docProps/app.xml
    $appPropsContent = @"
<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties" xmlns:vt="http://schemas.openxmlformats.org/officeDocument/2006/docPropsVTypes">
    <TotalTime>0</TotalTime>
    <Application>PowerShell XLSX Generator</Application>
</Properties>
"@
    Set-Content -Path (Join-Path $docPropsDir "app.xml") -Value $appPropsContent -Encoding UTF8

    # xl/styles.xml
    $stylesContent = @"
<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
    <fonts count="2">
        <font><sz val="11"/><color theme="1"/><name val="Calibri"/><family val="2"/></font>
        <font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/><family val="2"/></font>
    </fonts>
    <fills count="3">
        <fill><patternFill patternType="none"/></fill>
        <fill><patternFill patternType="gray125"/></fill>
        <fill><patternFill patternType="solid"><fgColor rgb="FF366092"/></patternFill></fill>
    </fills>
    <borders count="2">
        <border><left/><right/><top/><bottom/><diagonal/></border>
        <border><left style="thin"/><right style="thin"/><top style="thin"/><bottom style="thin"/><diagonal/></border>
    </borders>
    <cellStyleXfs count="1">
        <xf numFmtId="0" fontId="0" fillId="0" borderId="0"/>
    </cellStyleXfs>
    <cellXfs count="4">
        <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
        <xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1"/>
        <xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1"/>
        <xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1"/>
    </cellXfs>
    <cellStyles count="1">
        <cellStyle name="Normal" xfId="0" builtinId="0"/>
    </cellStyles>
    <tableStyles count="0"/>
</styleSheet>
"@
    Set-Content -Path (Join-Path $xlDir "styles.xml") -Value $stylesContent -Encoding UTF8

    # xl/sharedStrings.xml
    $strings = New-Object System.Collections.ArrayList
    $stringXmlContent = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" count="TOTAL_COUNT" uniqueCount="UNIQUE_COUNT">'

    $stringDict = @{}
    $stringIndex = 0

    # Procesar datos
    $rows = @()
    $rows += ($content[0])  # Header

    foreach ($line in $content[1..($content.Count - 1)]) {
        $rows += $line
    }

    # Crear worksheet
    $sheetContent = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>'
    $rowNum = 0

    foreach ($row in $rows) {
        $rowNum++
        $sheetContent += "<row r='$rowNum'>"

        # Parsear CSV (manejo básico)
        $values = $row -split '(?<=")"?;(?=(?:[^"]*"[^"]*")*[^"]*$)' | ForEach-Object {
            $_ -replace '^"|"$', ''
        }

        $colNum = 0
        foreach ($value in $values) {
            $colNum++
            $col = [char](64 + $colNum)
            $cellRef = "$col$rowNum"

            if ($rowNum -eq 1) {
                # Header row
                $sheetContent += "<c r='$cellRef' s='1' t='inlineStr'><is><t>$value</t></is></c>"
            } else {
                # Data rows
                if ($value -match '^[\d.,]+$') {
                    # Número
                    $value = $value -replace ',', '.'
                    $sheetContent += "<c r='$cellRef' s='3'><v>$value</v></c>"
                } else {
                    # Texto
                    $sheetContent += "<c r='$cellRef' s='2' t='inlineStr'><is><t>$value</t></is></c>"
                }
            }
        }

        $sheetContent += "</row>"
    }

    $sheetContent += "</sheetData><pageMargins left='0.7' top='0.75' right='0.7' bottom='0.75' header='0.3' footer='0.3'/></worksheet>"
    Set-Content -Path (Join-Path $rlDir "sheet1.xml") -Value $sheetContent -Encoding UTF8

    # xl/workbook.xml
    Set-Content -Path (Join-Path $xlDir "workbook.xml") -Value $xlWb -Encoding UTF8

    # xl/sharedStrings.xml (simplificado)
    $sharedStringsContent = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" count="0" uniqueCount="0"></sst>'
    Set-Content -Path (Join-Path $xlDir "sharedStrings.xml") -Value $sharedStringsContent -Encoding UTF8

    # Crear ZIP (XLSX)
    if (Test-Path $XlsxPath) {
        Remove-Item $XlsxPath -Force
    }

    # Comprimir archivo
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    [System.IO.Compression.ZipFile]::CreateFromDirectory($tempDir, $XlsxPath, [System.IO.Compression.CompressionLevel]::Optimal, $false)

    # Limpiar
    Remove-Item $tempDir -Recurse -Force

    return $XlsxPath
}

# Crear archivo XLSX
try {
    $result = Create-XlsxFromCsv -CsvPath $csvPath -XlsxPath $xlsxPath
    Write-Host "✓ Archivo XLSX generado exitosamente!" -ForegroundColor Green
    Write-Host "  Ubicación: $xlsxPath" -ForegroundColor Cyan
    Get-Item $xlsxPath | ForEach-Object { Write-Host "  Tamaño: $([Math]::Round($_.Length/1KB, 2)) KB" -ForegroundColor Cyan }
} catch {
    Write-Host "✗ Error: $_" -ForegroundColor Red
}

