$ErrorActionPreference = 'Stop'

# Rutas
$root    = 'C:\Users\USUARIO\OneDrive\Documents\UNP\UNP VI CICLO\Logistica Empresarial\newsimulador'
$orig    = 'C:\Users\USUARIO\OneDrive\Documents\UNP\UNP VI CICLO\Logistica Empresarial\Informe_Simulacion-dx.docx'
$outDocx = Join-Path $root 'Informe_Simulacion_Logistics_Tycoon.docx'
$outPdf  = Join-Path $root 'Informe_Simulacion_Logistics_Tycoon.pdf'
$html    = Join-Path $root 'docs\informe-body.html'

function Set-WordHeading([object]$doc, [string]$text, [int]$styleId, [int]$fromPos) {
  $r = $doc.Range($fromPos, $doc.Content.End)
  $f = $r.Find
  $f.ClearFormatting()
  if ($f.Execute($text, $false, $false, $false, $false, $false, $true, 0, $false)) {
    try { $r.Style = $doc.Styles.Item($styleId) } catch { Write-Output ("  estilo fallo: " + $text) }
  } else {
    Write-Output ("  no encontrado: " + $text)
  }
}

# Copia de seguridad de trabajo
Copy-Item $orig $outDocx -Force
try { Unblock-File $outDocx } catch {}

$word = New-Object -ComObject Word.Application
$word.Visible = $false
$word.DisplayAlerts = 0
$doc = $null

try {
  $doc = $word.Documents.Open($outDocx, $false, $false, $false)

  # Fuente base Times New Roman (como el resto del documento)
  try {
    $n = $doc.Styles.Item(-1)
    $n.Font.Name = 'Times New Roman'
    $n.Font.Size = 12
    $n.ParagraphFormat.SpaceAfter = 6
    Write-Output 'Estilo Normal ajustado a Times New Roman 12.'
  } catch { Write-Output ('Normal: ' + $_.Exception.Message) }

  # 1) Borrar desde INDICE hasta el final (se conserva la caratula)
  $rng = $doc.Content
  $f = $rng.Find
  $f.ClearFormatting()
  if ($f.Execute('ÍNDICE', $false, $false, $false, $false, $false, $true, 0, $false)) {
    $start = $rng.Start
    $doc.Range($start, $doc.Content.End).Delete() | Out-Null
    Write-Output 'Cuerpo del informe anterior eliminado.'
  } else {
    Write-Output 'ADVERTENCIA: no se encontro INDICE.'
  }

  # 2) Reemplazar el titulo de la caratula
  $r = $doc.Content
  $f = $r.Find
  $f.ClearFormatting()
  $f.Replacement.ClearFormatting()
  $ok1 = $f.Execute('en la Empresa', $false, $false, $false, $false, $false, $true, 1, $false, 'en un Centro de Distribución', 2)
  Write-Output ('Titulo parte 1 reemplazado: ' + $ok1)
  $r = $doc.Content
  $f = $r.Find
  $f.ClearFormatting()
  $f.Replacement.ClearFormatting()
  $ok2 = $f.Execute('TECHSTORE', $false, $false, $false, $false, $false, $true, 1, $false, 'Logistics Tycoon', 2)
  Write-Output ('Titulo parte 2 reemplazado: ' + $ok2)

  # 3) INDICE + tabla de contenido
  $sel = $word.Selection
  $sel.EndKey(6) | Out-Null
  $sel.TypeText('ÍNDICE')
  $pRange = $sel.Paragraphs.Item(1).Range
  $pRange.Bold = $true
  $pRange.Font.Size = 14
  $pRange.Font.Name = 'Times New Roman'
  $pRange.ParagraphFormat.Alignment = 1
  $pRange.ParagraphFormat.SpaceAfter = 10
  $sel.TypeParagraph()
  $doc.TablesOfContents.Add($sel.Range, $true, 1, 3) | Out-Null
  Write-Output ('Tabla de contenido creada: ' + $doc.TablesOfContents.Count)

  # 4) Insertar el contenido del informe
  $sel.EndKey(6) | Out-Null
  $sel.InsertFile($html)
  Write-Output 'Contenido insertado.'

  # 5) Actualizar y validar el indice
  $tocOk = $false
  $toc = $doc.TablesOfContents.Item(1)
  $toc.Update()
  $tt = $toc.Range.Text
  if ($tt -match 'Error|no se encontr|No table|Tabla de contenido vac') {
    Write-Output 'Indice vacio; aplicando estilos como respaldo...'
    $h1s = @('1. Introducción','2. Objetivos','3. El escenario y el pedido de ejemplo','4. El proceso logístico representado','5. El centro de distribución simulado','6. Descripción técnica de la simulación','7. Importancia del proceso para la empresa','8. Resultados de la validación','9. Conclusiones','10. Referencias','Anexo A. Cómo ejecutar el simulador')
    $h2s = @('2.1 Objetivo general','2.2 Objetivos específicos','4.1 Estados del pedido','6.1 Controles disponibles','6.2 Modo de juego y progresión','6.3 Panel de información y evaluación')
    $afterToc = $doc.TablesOfContents.Item(1).Range.End
    foreach ($t in $h1s) { Set-WordHeading $doc $t -2 $afterToc }
    foreach ($t in $h2s) { Set-WordHeading $doc $t -3 $afterToc }
    $doc.TablesOfContents.Item(1).Update()
    $tt = $doc.TablesOfContents.Item(1).Range.Text
  }
  if ($tt -match 'Error|no se encontr|No table|Tabla de contenido vac') {
    Write-Output 'Indice no disponible: se elimina.'
    $doc.TablesOfContents.Item(1).Delete()
    $r = $doc.Content
    $f = $r.Find
    $f.ClearFormatting()
    if ($f.Execute('ÍNDICE', $false, $false, $false, $false, $false, $true, 0, $false)) {
      $r.Paragraphs.Item(1).Range.Delete() | Out-Null
    }
  } else {
    $tocOk = $true
    Write-Output ('Indice OK. Entradas aprox.: ' + $doc.TablesOfContents.Item(1).Range.Paragraphs.Count)
  }

  # 6) Estilos de titulos
  try { $s = $doc.Styles.Item(-2); $s.Font.Name='Times New Roman'; $s.Font.Size=14; $s.Font.Bold=$true; $s.Font.Color=0; $s.ParagraphFormat.SpaceBefore=12; $s.ParagraphFormat.SpaceAfter=6 } catch {}
  try { $s = $doc.Styles.Item(-3); $s.Font.Name='Times New Roman'; $s.Font.Size=13; $s.Font.Bold=$true; $s.Font.Color=0; $s.ParagraphFormat.SpaceBefore=10; $s.ParagraphFormat.SpaceAfter=4 } catch {}
  try { $s = $doc.Styles.Item(-4); $s.Font.Name='Times New Roman'; $s.Font.Size=12; $s.Font.Bold=$true; $s.Font.Color=0 } catch {}
  foreach ($id in @(-21,-22,-23)) { try { $s = $doc.Styles.Item($id); $s.Font.Name='Times New Roman'; $s.Font.Size=11 } catch {} }

  # 7) Guardar, estadisticas y PDF
  $doc.Save()
  $doc.Repaginate()
  $pages = $doc.ComputeStatistics(2)
  $words = $doc.ComputeStatistics(0)
  Write-Output ('Documento guardado. Paginas: ' + $pages + ' | Palabras: ' + $words)
  $doc.ExportAsFixedFormat($outPdf, 17)
  Write-Output ('PDF exportado: ' + $outPdf)
}
finally {
  if ($doc) { $doc.Close(0) | Out-Null }
  $word.Quit()
  [System.Runtime.InteropServices.Marshal]::ReleaseComObject($word) | Out-Null
  [GC]::Collect()
  [GC]::WaitForPendingFinalizers()
}
Write-Output 'PROCESO TERMINADO'
