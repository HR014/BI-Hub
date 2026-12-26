# Opens a PDF in Microsoft Word and saves it as .docx. Called by pdfToWord.js with temporary files only.
param([string]$In, [string]$Out, [string]$PidFile)
$ErrorActionPreference = 'Stop'
$before = @(Get-Process WINWORD -ErrorAction SilentlyContinue | ForEach-Object Id)
try { $word = New-Object -ComObject Word.Application } catch { [Console]::Error.WriteLine('NO_WORD'); exit 3 }
try {
  # Remember which Word is ours, so a stuck one can be closed without touching the user's Word.
  $own = Get-CimInstance Win32_Process -Filter "Name='WINWORD.EXE'" |
    Where-Object { $before -notcontains $_.ProcessId -and $_.CommandLine -match 'Embedding' } | Select-Object -First 1
  if ($own) { Set-Content -LiteralPath $PidFile -Value $own.ProcessId }
  $word.DisplayAlerts = 0
  $word.AutomationSecurity = 3
  $doc = $word.Documents.Open($In, $false, $true, $false)
  # Word sometimes places table text left of its cell, which hides the first letter.
  foreach ($table in $doc.Tables) {
    foreach ($p in $table.Range.Paragraphs) { if ($p.LeftIndent -lt 0 -and $p.FirstLineIndent -ge 0) { $p.LeftIndent = 0; $p.RightIndent = 0 } }
  }
  $doc.SaveAs2($Out, 16)
  $doc.Close([ref]0)
} finally {
  # If someone opened a document in this Word meanwhile, leave it to them.
  if ($word.Documents.Count -gt 0 -and $word.Documents.Item(1).FullName -notin @($In, $Out)) { $word.Visible = $true }
  else { $word.Quit([ref]0) }
}
