param(
    [ValidateSet("debug", "release")]
    [string]$Mode = "debug"
)

$ErrorActionPreference = "Stop"
$projectRoot = Split-Path -Parent $PSScriptRoot
$portableJdkRoot = Join-Path $projectRoot ".jdk"
$portableJdk = $null
if (Test-Path -LiteralPath $portableJdkRoot) {
    $portableJdk = Get-ChildItem -LiteralPath $portableJdkRoot -Directory -Filter "jdk-21*" |
        Sort-Object Name -Descending |
        Select-Object -First 1
}
# Gradle 8.14 runs on Java 17-24, so look for an installed JDK 21 next.
# Android Studio's own Java (jbr) is only the last resort: newer Android
# Studio ships Java 25, which this Gradle can't run on.
$installedJdk = $null
$javaRoot = "C:\Program Files\Java"
if (Test-Path -LiteralPath $javaRoot) {
    $installedJdk = Get-ChildItem -LiteralPath $javaRoot -Directory -Filter "jdk-21*" |
        Sort-Object Name -Descending |
        Select-Object -First 1
}
$androidStudioJdk = "C:\Program Files\Android\Android Studio\jbr"

if ($portableJdk) {
    $env:JAVA_HOME = $portableJdk.FullName
    $env:Path = "$env:JAVA_HOME\bin;$env:Path"
}
elseif ($installedJdk) {
    $env:JAVA_HOME = $installedJdk.FullName
    $env:Path = "$env:JAVA_HOME\bin;$env:Path"
}
elseif (Test-Path -LiteralPath $androidStudioJdk) {
    $env:JAVA_HOME = $androidStudioJdk
    $env:Path = "$env:JAVA_HOME\bin;$env:Path"
}

$portableSdk = Join-Path $projectRoot ".android-sdk"
if (Test-Path -LiteralPath $portableSdk) {
    $env:ANDROID_HOME = $portableSdk
}
elseif (-not $env:ANDROID_HOME) {
    $env:ANDROID_HOME = Join-Path $env:LOCALAPPDATA "Android\Sdk"
}
$env:ANDROID_SDK_ROOT = $env:ANDROID_HOME
# Use Gradle's default cache (~/.gradle) unless GRADLE_USER_HOME is already set.
# A project-local cache hit Windows file-lock errors in caches/transforms.

Push-Location $projectRoot
try {
    & npx.cmd cap sync android
    if ($LASTEXITCODE -ne 0) {
        throw "Capacitor sync failed with exit code $LASTEXITCODE."
    }

    Push-Location (Join-Path $projectRoot "android")
    try {
        $task = if ($Mode -eq "release") { "assembleRelease" } else { "assembleDebug" }
        & .\gradlew.bat $task --no-daemon --max-workers=2
        if ($LASTEXITCODE -ne 0) {
            throw "Android build failed with exit code $LASTEXITCODE."
        }
    }
    finally {
        Pop-Location
    }

    if ($Mode -eq "release") {
        $releaseApk = Join-Path $projectRoot "android\app\build\outputs\apk\release\app-release.apk"
        $targetApk = Join-Path $projectRoot "release-app.apk"

        if (-not (Test-Path -LiteralPath $releaseApk)) {
            throw "Release APK was not found at $releaseApk."
        }

        Copy-Item -LiteralPath $releaseApk -Destination $targetApk -Force
        Write-Host "Release APK copied to $targetApk"
    }
}
finally {
    Pop-Location
}
