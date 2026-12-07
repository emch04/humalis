@echo off
rem Revue 4.0.0, zone 11 : la preparation de la seance (une fois, au debut).
rem Construit les fausses DLL et le faux schtasks.exe dans C:\z11\fausses (outils C++ de Visual Studio 2022).
mkdir C:\z11 2>nul
call "%~dp0outils\construire-fausses.cmd"
echo.
echo Preparation finie. Suite : 1-DLL-AVANT-ARM64.cmd puis 1-DLL-APRES-ARM64.cmd (voir LISEZMOI-SEANCE.txt).
pause
