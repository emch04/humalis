@echo off
rem Partie 4 : le coffre DPAPI, essais de la personne connectee.
chcp 65001 >nul
set "ARCH=arm64"
if /i "%PROCESSOR_ARCHITECTURE%"=="AMD64" set "ARCH=x64"
"%~dp0coffre\%ARCH%\Z11Coffre.exe" essai
echo.
echo Si la partie 1 "apres" a ete faite (bouton "Ecrire dans le coffre" clique) :
"%~dp0coffre\%ARCH%\Z11Coffre.exe" application
pause
