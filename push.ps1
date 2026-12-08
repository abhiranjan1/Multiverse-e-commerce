# Run this from PowerShell, inside C:\Multiverse-e-commerce (double-click
# also works if your system runs .ps1 on double-click; otherwise right-click
# > "Run with PowerShell", or open PowerShell here and run: .\push.ps1 )
#
# Safe to re-run any time you want to push new changes — it only initializes
# git and adds the remote once, then just adds/commits/pushes whatever is new.

Set-Location $PSScriptRoot

if (-not (Test-Path ".git")) {
    Write-Host "Initializing git repo..."
    git init
    git branch -M main
    git remote add origin https://github.com/abhiranjan1/Multiverse-e-commerce.git
}

git add -A
git commit -m "Update: multi-vendor e-commerce platform" 2>$null
if ($LASTEXITCODE -ne 0) {
    Write-Host "Nothing new to commit — pushing anyway in case an earlier push failed partway."
}

git push -u origin main

Write-Host ""
Write-Host "Done. If this is your first push and it asked you to sign in, a browser"
Write-Host "window should have opened for GitHub's own login (Git Credential Manager) —"
Write-Host "that's the right way to authenticate; it never asks you to paste a token here."
