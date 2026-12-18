# Prepara o terminal para compilar o Estúdio: PATH, Rust (D:\Tools\rust) e o compilador C++
# do VS Build Tools (D:\Tools\BuildTools). Útil depois de formatar o Windows, quando o Build Tools
# fica no D: mas o Windows perde o registro dele e o Rust não acha o link.exe.
#
# Uso:  . .\scripts\ambiente.ps1   (com o ponto na frente, para valer no terminal atual)

$env:Path = [Environment]::GetEnvironmentVariable('Path', 'Machine') + ';' + [Environment]::GetEnvironmentVariable('Path', 'User')
if (-not $env:RUSTUP_HOME) { $env:RUSTUP_HOME = 'D:\Tools\rust\rustup' }
if (-not $env:CARGO_HOME) { $env:CARGO_HOME = 'D:\Tools\rust\cargo' }
foreach ($p in "$env:CARGO_HOME\bin", 'D:\Tools\gh\bin') {
    if ((Test-Path $p) -and ($env:Path -notlike "*$p*")) { $env:Path = "$p;$env:Path" }
}

if (-not (Get-Command link.exe -ErrorAction SilentlyContinue)) {
    $vcvars = 'D:\Tools\BuildTools\VC\Auxiliary\Build\vcvars64.bat'
    if (Test-Path $vcvars) {
        # Roda o vcvars num cmd e copia as variáveis que ele define para este PowerShell.
        cmd /c "`"$vcvars`" >nul && set" | ForEach-Object {
            if ($_ -match '^([^=]+)=(.*)$') { Set-Item -Path "env:$($Matches[1])" -Value $Matches[2] }
        }
    } else {
        Write-Warning "vcvars64.bat não encontrado: instale o VS Build Tools (C++) em D:\Tools\BuildTools"
    }
}

foreach ($c in 'git', 'node', 'npm', 'cargo', 'link') {
    $x = Get-Command $c -ErrorAction SilentlyContinue
    if (-not $x) { Write-Warning "$c não encontrado no PATH" }
}
