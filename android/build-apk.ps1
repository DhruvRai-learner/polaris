# Run with PowerShell 7 on Windows, a JDK and Android SDK 35.
# A first signing identity is created only when -CreateSigningKey is explicit.
[CmdletBinding()]
param(
    [string]$Sdk = $(if ($env:ANDROID_HOME) { $env:ANDROID_HOME } else { Join-Path $env:LOCALAPPDATA 'PolarisAndroid/sdk' }),
    [string]$OutputDirectory = (Join-Path $env:USERPROFILE 'Downloads/Polaris-Android-1.0.0'),
    [switch]$CreateSigningKey,
    [switch]$UseBuiltWeb
)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$toolsDir = Join-Path $Sdk 'build-tools/35.0.0'
if (!(Test-Path -LiteralPath $toolsDir)) { $toolsDir = Join-Path $Sdk 'build-tools/android-15' }
$platform = Join-Path $Sdk 'platforms/android-35/android.jar'
$aapt2 = Join-Path $toolsDir 'aapt2.exe'
$align = Join-Path $toolsDir 'zipalign.exe'
$d8 = Join-Path $toolsDir 'lib/d8.jar'
$signer = Join-Path $toolsDir 'lib/apksigner.jar'
foreach ($path in $platform,$aapt2,$align,$d8,$signer) {
    if (!(Test-Path -LiteralPath $path)) { throw "Missing SDK component: $path" }
}
function Invoke-PolarisTool {
    param([string]$Program, [string[]]$Arguments)
    & $Program @Arguments
    if ($LASTEXITCODE -ne 0) { throw "$Program exited with $LASTEXITCODE" }
}
$stage = Join-Path $env:TEMP ('polaris-apk-' + [guid]::NewGuid().ToString('N'))
$keys = Join-Path $env:LOCALAPPDATA 'PolarisAndroid/signing'
$keystore = Join-Path $keys 'polaris-release.p12'
$passfile = Join-Path $keys 'polaris-release.dpapi'
$apk = Join-Path $OutputDirectory 'Polaris-1.0.0.apk'
$priorPass = $env:POLARIS_STORE_PASS
Push-Location -LiteralPath $root
try {
    if (!$UseBuiltWeb) {
        Invoke-PolarisTool 'npm.cmd' @('run','content:check')
        Invoke-PolarisTool 'npm.cmd' @('run','build')
    }
    Invoke-PolarisTool 'npm.cmd' @('run','check:public')
    foreach ($folder in $OutputDirectory, $stage, "$stage/classes", "$stage/dex") {
        New-Item -ItemType Directory -Path $folder -Force | Out-Null
    }
    $webRoot = (Resolve-Path -LiteralPath "$root/dist").Path
    $files = [IO.Directory]::GetFiles($webRoot, '*', [IO.SearchOption]::AllDirectories)
    $assets = @{}
    Invoke-PolarisTool $aapt2 @('compile','--dir',"$PSScriptRoot/res",'-o',"$stage/resources.zip")
    Invoke-PolarisTool $aapt2 @('link','-I',$platform,'--manifest',"$PSScriptRoot/AndroidManifest.xml",
        '-o',"$stage/base.apk","$stage/resources.zip")
    Invoke-PolarisTool 'javac.exe' @('-encoding','UTF-8','--release','8','-classpath',$platform,
        '-d',"$stage/classes","$PSScriptRoot/src/MainActivity.java")
    Invoke-PolarisTool 'jar.exe' @('cf',"$stage/app.jar",'-C',"$stage/classes",'.')
    Invoke-PolarisTool 'java.exe' @('-cp',$d8,'com.android.tools.r8.D8','--release','--min-api','26',
        '--lib',$platform,'--output',"$stage/dex","$stage/app.jar")
    $archive = [System.IO.Compression.ZipFile]::Open("$stage/base.apk", 'Update')
    try {
        [System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile($archive, "$stage/dex/classes.dex", 'classes.dex') | Out-Null
        # Android AssetManager uses forward slashes, including in Windows builds.
        foreach ($file in $files) {
            $name = 'assets/web/' + [IO.Path]::GetRelativePath($webRoot, $file).Replace('\','/')
            $assets[$name] = $file
            [IO.Compression.ZipFileExtensions]::CreateEntryFromFile($archive, $file, $name) | Out-Null
        }
    } finally { $archive.Dispose() }
    Invoke-PolarisTool $align @('-P','16','4',"$stage/base.apk","$stage/aligned.apk")

    if (!(Test-Path -LiteralPath $keystore)) {
        if (!$CreateSigningKey -or (Test-Path -LiteralPath $passfile)) {
            throw 'Missing release keystore. Restore the original key for updates.'
        }
        New-Item -ItemType Directory -Path $keys -Force | Out-Null
        $entropy = [byte[]]::new(32)
        [System.Security.Cryptography.RandomNumberGenerator]::Fill($entropy)
        $env:POLARIS_STORE_PASS = [Convert]::ToBase64String($entropy)
        $protected = ConvertTo-SecureString $env:POLARIS_STORE_PASS -AsPlainText -Force
        Invoke-PolarisTool 'keytool.exe' @('-genkeypair','-storetype','PKCS12','-keystore',$keystore,
            '-alias','polaris','-keyalg','RSA','-keysize','4096','-sigalg','SHA256withRSA',
            '-validity','10950','-dname','CN=Polaris, O=Polaris Study',
            '-storepass:env','POLARIS_STORE_PASS','-keypass:env','POLARIS_STORE_PASS')
        ConvertFrom-SecureString $protected | Set-Content -LiteralPath $passfile -Encoding ascii
    } else {
        $protected = ConvertTo-SecureString (Get-Content -LiteralPath $passfile -Raw).Trim()
        $env:POLARIS_STORE_PASS = [System.Net.NetworkCredential]::new('', $protected).Password
    }
    Invoke-PolarisTool 'java.exe' @('-jar',$signer,'sign','--ks',$keystore,'--ks-key-alias','polaris',
        '--ks-pass','env:POLARIS_STORE_PASS','--v4-signing-enabled','false','--out',"$stage/release.apk","$stage/aligned.apk")
    $env:POLARIS_STORE_PASS = $priorPass
    Invoke-PolarisTool 'java.exe' @('-jar',$signer,'verify','--verbose','--print-certs',"$stage/release.apk")
    Invoke-PolarisTool $align @('-c','-P','16','4',"$stage/release.apk")
    Invoke-PolarisTool (Join-Path $toolsDir 'aapt.exe') @('dump','badging',"$stage/release.apk")
    $signed = [IO.Compression.ZipFile]::OpenRead("$stage/release.apk")
    try {
        if (!$signed.GetEntry('assets/web/index.html')) { throw 'Missing Android entry point' }
        foreach ($name in $assets.Keys) {
            $entry = $signed.GetEntry($name)
            if (!$entry) { throw "Invalid Android asset path: $name" }
            $stream = $entry.Open()
            try { $packed = [Security.Cryptography.SHA256]::HashData($stream) }
            finally { $stream.Dispose() }
            $original = [Security.Cryptography.SHA256]::HashData([IO.File]::ReadAllBytes($assets[$name]))
            if ([Convert]::ToHexString($packed) -ne [Convert]::ToHexString($original)) {
                throw "Packaged file differs from dist: $name"
            }
        }
        Write-Output "Verified all $($assets.Count) Android asset paths and hashes."
    } finally { $signed.Dispose() }
    $hash = (Get-FileHash -Algorithm SHA256 -LiteralPath "$stage/release.apk").Hash.ToLowerInvariant()
    if ((Test-Path -LiteralPath $apk) -and (Get-FileHash -LiteralPath $apk).Hash -ne $hash) {
        throw 'The output folder already contains another build. Choose a different folder.'
    }
    Copy-Item -LiteralPath "$stage/release.apk" -Destination $apk
    "$hash  Polaris-1.0.0.apk" | Set-Content -LiteralPath "$apk.sha256" -Encoding ascii
    Write-Output "APK $apk"
    Write-Output "SHA256 $hash"
} finally {
    $env:POLARIS_STORE_PASS = $priorPass
    Pop-Location
    $resolvedStage = [System.IO.Path]::GetFullPath($stage)
    $tempDir = [System.IO.Path]::GetFullPath($env:TEMP).TrimEnd('\')
    if ((Split-Path -Parent $resolvedStage) -eq $tempDir -and
        (Split-Path -Leaf $resolvedStage) -match '^polaris-apk-[a-f0-9]{32}$' -and
        (Test-Path -LiteralPath $resolvedStage)) {
        Remove-Item -LiteralPath $resolvedStage -Recurse -Force
    }
}
