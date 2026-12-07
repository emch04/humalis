@echo off
rem Partie 4 : un autre compte (SYSTEM) essaie de relire le coffre de la personne.
rem A lancer par clic droit > "Executer en tant qu'administrateur" (la tache planifiee SYSTEM le demande).
chcp 65001 >nul
setlocal
net session >nul 2>&1
if errorlevel 1 (
  echo ECHEC : ce script doit etre lance en administrateur ^(clic droit, Executer en tant qu'administrateur^).
  pause
  exit /b 1
)
set "ARCH=arm64"
if /i "%PROCESSOR_ARCHITECTURE%"=="AMD64" set "ARCH=x64"
set "TRAVAIL=C:\z11\coffre-systeme"
rmdir /s /q "%TRAVAIL%" 2>nul
mkdir "%TRAVAIL%"
copy /y "%~dp0coffre\%ARCH%\Z11Coffre.exe" "%TRAVAIL%\" >nul
rem La valeur est ecrite par la personne : l'administrateur garde le meme compte (seul le jeton est eleve).
"%TRAVAIL%\Z11Coffre.exe" preparer-systeme "%TRAVAIL%"
schtasks /create /f /tn "Z11CoffreSysteme" /tr "\"%TRAVAIL%\coffre-systeme.cmd\"" /sc once /st 23:59 /ru SYSTEM >nul
schtasks /run /tn "Z11CoffreSysteme" >nul
echo Tache SYSTEM lancee, 15 secondes...
timeout /t 15 /nobreak >nul
schtasks /delete /f /tn "Z11CoffreSysteme" >nul
echo.
echo ==== Ce que SYSTEM a lu ====
if exist "%TRAVAIL%\coffre-systeme.txt" (type "%TRAVAIL%\coffre-systeme.txt") else (echo ECHEC : la tache SYSTEM n'a rien ecrit.)
echo Attendu : ILLISIBLE avec et sans l'entropie, "UN AUTRE COMPTE NE RELIT PAS LE COFFRE".
pause
endlocal
