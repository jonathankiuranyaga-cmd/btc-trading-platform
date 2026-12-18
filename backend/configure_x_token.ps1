$ErrorActionPreference = 'Stop'

$envPath = Join-Path $PSScriptRoot '.env'
$secureKey = Read-Host 'Enter your rotated X Consumer Key' -AsSecureString
$secureSecret = Read-Host 'Enter your rotated X Consumer Secret' -AsSecureString
$consumerKey = [System.Net.NetworkCredential]::new('', $secureKey).Password
$consumerSecret = [System.Net.NetworkCredential]::new('', $secureSecret).Password

if ([string]::IsNullOrWhiteSpace($consumerKey) -or [string]::IsNullOrWhiteSpace($consumerSecret)) {
    throw 'The X Consumer Key and Secret cannot be empty.'
}
if ($consumerKey -match '[\r\n]' -or $consumerSecret -match '[\r\n]') {
    throw 'The X Consumer Key and Secret must each be a single line.'
}

$encodedKey = [System.Net.WebUtility]::UrlEncode($consumerKey)
$encodedSecret = [System.Net.WebUtility]::UrlEncode($consumerSecret)
$credentials = [System.Convert]::ToBase64String(
    [System.Text.Encoding]::UTF8.GetBytes("${encodedKey}:${encodedSecret}")
)

try {
    $response = Invoke-RestMethod `
        -Uri 'https://api.x.com/oauth2/token' `
        -Method Post `
        -Headers @{ Authorization = "Basic $credentials" } `
        -ContentType 'application/x-www-form-urlencoded;charset=UTF-8' `
        -Body 'grant_type=client_credentials' `
        -TimeoutSec 20
} catch {
    $statusCode = $_.Exception.Response.StatusCode
    if ($statusCode) {
        throw "X token exchange failed (HTTP $statusCode). Verify the rotated credentials and app access."
    }
    throw "X token exchange failed ($($_.Exception.GetType().Name)). Check network access and try again."
}

if ($response.token_type -ne 'bearer' -or [string]::IsNullOrWhiteSpace($response.access_token)) {
    throw 'X returned an invalid token response.'
}

$lines = @()
if (Test-Path -LiteralPath $envPath) {
    $lines = [System.IO.File]::ReadAllLines($envPath)
}
$lines = @($lines | Where-Object { $_ -notmatch '^\s*X_BEARER_TOKEN\s*=' })
$lines += "X_BEARER_TOKEN=$($response.access_token)"

$encoding = [System.Text.UTF8Encoding]::new($false)
[System.IO.File]::WriteAllLines($envPath, [string[]]$lines, $encoding)
$consumerKey = $null
$consumerSecret = $null
$credentials = $null
$response = $null

Write-Host 'X Bearer Token saved to backend\.env. Credential values were not displayed.'
