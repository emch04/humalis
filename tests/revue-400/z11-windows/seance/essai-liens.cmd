@echo off
rem Revue 4.0.0, zone 11, partie 2 : OuvrirExterne et les adresses piegees.
rem   essai-liens.cmd avant^|apres
rem Ouvre Z11Liens.exe : un lien par adresse piegee (liste dans adresses-piegees.txt).
setlocal
set "VERSION=%~1"
set "ICI=%~dp0"
set "PROGRAMME=%ICI%..\liens\%VERSION%\arm64\Z11Liens.exe"
set "TRAVAIL=C:\z11\essai-liens-%VERSION%"
if not exist "%PROGRAMME%" (
  echo ECHEC : programme introuvable : %PROGRAMME%
  goto :fin
)
rmdir /s /q "%TRAVAIL%" 2>nul
mkdir "%TRAVAIL%"
copy /y "%PROGRAMME%" "%TRAVAIL%\" >nul
rmdir /s /q "C:\Users\Public\z11-temoins" 2>nul
echo.
echo ==== Essai des liens : version %VERSION% ====
echo La fenetre Z11 Liens s'ouvre. Cliquer sur chaque lien, dans l'ordre, et noter ce qui se passe :
echo   - un message rouge en francais : l'adresse est refusee ;
echo   - le navigateur, le courriel ou le telephone s'ouvre : regarder l'adresse qu'il a recue ;
echo   - la calculatrice ou les Parametres de Windows s'ouvrent : DEFAUT.
echo Le resultat attendu de chaque lien est dans adresses-piegees.txt.
echo Fermer la fenetre Z11 Liens a la fin.
echo.
start "" /wait "%TRAVAIL%\Z11Liens.exe"
echo.
tasklist /fi "imagename eq CalculatorApp.exe" | find /i "CalculatorApp.exe" >nul && echo ATTENTION : la calculatrice tourne : une adresse a lance un programme.
tasklist /fi "imagename eq SystemSettings.exe" | find /i "SystemSettings.exe" >nul && echo ATTENTION : les Parametres de Windows sont ouverts : une adresse ms-settings: est passee.
:fin
echo.
pause
endlocal
