$ErrorActionPreference = "Continue"

Write-Host "Testando upload de DXF..."

$filePath = "C:\Users\felip\Desktop\Drawing18.dxf"
$apiUrl = "http://127.0.0.1:5001/api/upload"

if (-not (Test-Path $filePath)) {
    Write-Host "[ERRO] Arquivo nao encontrado: $filePath"
    exit 1
}

$file = Get-Item $filePath
Write-Host "Arquivo: $($file.Name) - $([math]::Round($file.Length / 1KB, 2)) KB"

# Create multipart form data
$boundary = [guid]::NewGuid().ToString()
$fileBytes = [System.IO.File]::ReadAllBytes($filePath)

$body = @"
--$boundary
Content-Disposition: form-data; name="file"; filename="$($file.Name)"
Content-Type: application/octet-stream

$( [System.Text.Encoding]::UTF8.GetString($fileBytes) )
--$boundary--
"@

try {
    $response = Invoke-RestMethod -Uri $apiUrl -Method POST -Body $body -ContentType "multipart/form-data; boundary=$boundary" -TimeoutSec 60
    Write-Host "SUCESSO!"
    Write-Host "Response: $($response | ConvertTo-Json -Depth 3)"
} catch {
    Write-Host "[ERRO] $($_.Exception.Message)"
    Write-Host "Status: $($_.Exception.Response.StatusCode)"
    
    # Try to get more details
    if ($_.Exception.Response) {
        $stream = $_.Exception.Response.GetResponseStream()
        $reader = New-Object System.IO.StreamReader($stream)
        $errorBody = $reader.ReadToEnd()
        Write-Host "Response Body: $errorBody"
    }
}
