$root = (Get-Location).Path
$output = Join-Path $root 'combined.txt'
$files = @(Get-ChildItem -LiteralPath $root -Recurse -File -Force |
    Where-Object { $_.Extension -in '.html', '.css', '.js' } |
    Sort-Object FullName)

& {
    foreach ($file in $files) {
        $path = Resolve-Path -LiteralPath $file.FullName -Relative
        "===== $path ====="
        Get-Content -LiteralPath $file.FullName -Raw -Encoding UTF8
        ""
    }
} | Set-Content -LiteralPath $output -Encoding UTF8

if ($files.Count) { "Combined $($files.Count) files into $output" }
else { "No HTML, CSS, or JS files found in $root" }