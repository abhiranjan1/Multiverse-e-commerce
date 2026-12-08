# Run this from PowerShell, inside C:\Multiverse-e-commerce.
# Does everything EXCEPT the push: init (first run only), stage, commit.
# After this finishes, push it yourself with:
#
#     git push -u origin main
#
# Safe to re-run later for future changes too (just commits whatever's new).

Set-Location $PSScriptRoot

if (-not (Test-Path ".git")) {
    Write-Host "Initializing git repo..."
    git init
    git branch -M main
    git remote add origin https://github.com/abhiranjan1/Multiverse-e-commerce.git
}

git add -A
git commit -m "Update: multi-vendor e-commerce platform"

Write-Host ""
Write-Host "Commit created. Now run:"
Write-Host "    git push -u origin main"
