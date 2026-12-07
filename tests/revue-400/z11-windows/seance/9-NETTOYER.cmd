@echo off
rem Revue 4.0.0, zone 11 : efface tout ce que la seance a cree (a lancer a la fin).
schtasks /delete /f /tn "Humalis\humalis.z11-dll" >nul 2>&1
schtasks /delete /f /tn "Z11CoffreSysteme" >nul 2>&1
rmdir /s /q C:\z11 2>nul
rmdir /s /q C:\Users\Public\z11-temoins 2>nul
rmdir /s /q "%TEMP%\z11-cmd" 2>nul
for /d %%d in ("%LOCALAPPDATA%\humalis.z11-*") do rmdir /s /q "%%d"
echo Nettoyage fini.
pause
