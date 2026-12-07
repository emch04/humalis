@echo off
rem Partie 3 : pourCmd dans le vrai cmd.exe (le debogueur VS Code sous Windows), avec Node.
chcp 65001 >nul
where node >nul 2>&1 || (echo ECHEC : node est introuvable dans le PATH. & pause & exit /b 1)
node "%~dp0outils\essai-cmd.mjs"
echo.
echo Le bilan est aussi dans %TEMP%\z11-cmd\bilan.txt
pause
