# Creates a Desktop shortcut for the game (launcher .cmd + custom icon).
$project = "C:\Users\R.M.T\Documents\Pack pour mon jeu\odyssee-stellaire"
$desktop = [Environment]::GetFolderPath('Desktop')
$link = Join-Path $desktop 'Odyssee Stellaire.lnk'

$shell = New-Object -ComObject WScript.Shell
$shortcut = $shell.CreateShortcut($link)
$shortcut.TargetPath = Join-Path $project 'Lancer-Odyssee-Stellaire.cmd'
$shortcut.WorkingDirectory = $project
$shortcut.IconLocation = Join-Path $project 'icon.ico'
$shortcut.WindowStyle = 7
$shortcut.Description = "Odyssee Stellaire - jeu d'exploration spatiale"
$shortcut.Save()

if (Test-Path $link) {
  Write-Output "OK $link"
} else {
  Write-Output "FAILED"
}
