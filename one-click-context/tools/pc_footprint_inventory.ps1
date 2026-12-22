param(
    [Parameter(Mandatory = $true)]
    [string]$OutputPath
)

$ErrorActionPreference = 'Stop'

if (Test-Path -LiteralPath $OutputPath) {
    throw 'Output file already exists. Choose a new destination; existing data is never overwritten.'
}

# This is an explicit, local, read-only inventory. It does not execute discovered tools.
# It never records usernames, computer names, absolute paths, processes, browser data,
# environment variables, cookies, credentials, SSH material, wallet files or recent files.

function Get-FileVersionMetadata {
    param([string]$CommandName)

    $command = Get-Command -Name $CommandName -ErrorAction SilentlyContinue |
        Where-Object { $_.CommandType -eq 'Application' } |
        Select-Object -First 1

    if (-not $command -or -not $command.Source) {
        return [ordered]@{
            id = $CommandName
            found = $false
            file_version = $null
        }
    }

    $version = $null
    try {
        $item = Get-Item -LiteralPath $command.Source -ErrorAction Stop
        $candidate = $item.VersionInfo.ProductVersion
        if ($candidate) {
            $version = ([string]$candidate -replace '[\r\n\t]', ' ').Trim()
            if ($version.Length -gt 100) { $version = $version.Substring(0, 100) }
        }
    } catch {
        # Presence remains useful; missing version metadata is non-fatal.
    }

    return [ordered]@{
        id = $CommandName
        found = $true
        file_version = $version
    }
}

$os = Get-CimInstance -ClassName Win32_OperatingSystem
$cpu = Get-CimInstance -ClassName Win32_Processor | Select-Object -First 1
$video = @(Get-CimInstance -ClassName Win32_VideoController -ErrorAction SilentlyContinue)

$gpus = @(
    foreach ($item in $video) {
        [ordered]@{
            model = ([string]$item.Name -replace '[\r\n\t]', ' ').Trim()
            driver_version = ([string]$item.DriverVersion -replace '[\r\n\t]', ' ').Trim()
            reported_adapter_ram_mb = if ($null -ne $item.AdapterRAM) {
                [int64][math]::Floor([double]$item.AdapterRAM / 1MB)
            } else { $null }
        }
    }
)

$toolNames = @(
    'git', 'python', 'python3', 'node', 'npm', 'pnpm', 'ffmpeg', 'ffprobe',
    'codex', 'claude', 'aider', 'opencode', 'gemini', 'ollama', 'uv', 'rustc', 'cargo'
)

$tools = @(
    foreach ($name in $toolNames) {
        Get-FileVersionMetadata -CommandName $name
    }
)

$payload = [ordered]@{
    schema = 'krypton.pc-footprint.v1'
    collected_at = [DateTime]::UtcNow.ToString('o')
    consent = 'USER_INITIATED_LOCAL'
    scope = 'ALLOWLISTED_METADATA_ONLY'
    os = [ordered]@{
        caption = [string]$os.Caption
        version = [string]$os.Version
        architecture = [string]$os.OSArchitecture
    }
    cpu = [ordered]@{
        model = ([string]$cpu.Name -replace '[\r\n\t]', ' ').Trim()
        cores = [int]$cpu.NumberOfCores
        logical_processors = [int]$cpu.NumberOfLogicalProcessors
    }
    memory = [ordered]@{
        total_physical_mb = [int64][math]::Round([double]$os.TotalVisibleMemorySize / 1024)
        free_physical_mb = [int64][math]::Round([double]$os.FreePhysicalMemory / 1024)
    }
    gpu = $gpus
    tools = $tools
    collection_notice = 'No usernames, hostnames, file paths, processes, browser data, credentials, environment variables or wallet material collected.'
}

$json = $payload | ConvertTo-Json -Depth 6
$parent = Split-Path -Parent $OutputPath
if ($parent -and -not (Test-Path -LiteralPath $parent)) {
    throw 'Output directory does not exist. Create it explicitly first.'
}

$stream = [System.IO.File]::Open(
    [System.IO.Path]::GetFullPath($OutputPath),
    [System.IO.FileMode]::CreateNew,
    [System.IO.FileAccess]::Write,
    [System.IO.FileShare]::None
)
try {
    $writer = [System.IO.StreamWriter]::new($stream, [System.Text.UTF8Encoding]::new($false))
    try { $writer.Write($json) } finally { $writer.Dispose() }
} finally {
    if ($stream) { $stream.Dispose() }
}

Write-Output ('Created consented metadata report. Tools checked: ' + $tools.Count + '. No executable was run.')
