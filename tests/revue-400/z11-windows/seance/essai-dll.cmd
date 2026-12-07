@echo off
rem Revue 4.0.0, zone 11, partie 1 : l'ordre de recherche des DLL.
rem   essai-dll.cmd avant^|apres arm64^|x64 [bonus]
rem Pose a cote de Z11Dll.exe une fausse xinput1_4.dll, une fausse crypt32.dll, une fausse webauthn.dll et un
rem faux schtasks.exe (avec "bonus" : une fausse uxtheme.dll et une fausse dwmapi.dll, appelees par WPF), lance le
rem programme, puis liste les fichiers temoins : chacun prouve un chargement.
setlocal
set "VERSION=%~1"
set "ARCH=%~2"
set "BONUS=%~3"
set "ICI=%~dp0"
set "PROGRAMME=%ICI%..\dll\%VERSION%\%ARCH%\Z11Dll.exe"
set "FAUSSES=C:\z11\fausses\%ARCH%"
set "TRAVAIL=C:\z11\essai-dll-%VERSION%-%ARCH%%BONUS%"
set "TEMOINS=C:\Users\Public\z11-temoins"
if not exist "%PROGRAMME%" (
  echo ECHEC : programme introuvable : %PROGRAMME%
  goto :fin
)
if not exist "%FAUSSES%\xinput1_4.dll" (
  echo ECHEC : les fausses DLL %ARCH% manquent. Lancer d'abord 0-PREPARER.cmd.
  goto :fin
)
rmdir /s /q "%TRAVAIL%" 2>nul
mkdir "%TRAVAIL%"
copy /y "%PROGRAMME%" "%TRAVAIL%\" >nul
if "%BONUS%"=="bonus" (
  copy /y "%FAUSSES%\bonus\uxtheme.dll" "%TRAVAIL%\" >nul
  copy /y "%FAUSSES%\bonus\dwmapi.dll" "%TRAVAIL%\" >nul
) else (
  copy /y "%FAUSSES%\xinput1_4.dll" "%TRAVAIL%\" >nul
  copy /y "%FAUSSES%\crypt32.dll" "%TRAVAIL%\" >nul
  copy /y "%FAUSSES%\webauthn.dll" "%TRAVAIL%\" >nul
  copy /y "%FAUSSES%\schtasks.exe" "%TRAVAIL%\" >nul
)
rmdir /s /q "%TEMOINS%" 2>nul
rem L'application garde sa tache planifiee et son coffre d'une fois a l'autre : on repart de zero.
schtasks /delete /f /tn "Humalis\humalis.z11-dll" >nul 2>&1
rmdir /s /q "%LOCALAPPDATA%\humalis.z11-dll" 2>nul
echo.
echo ==== Essai DLL : version %VERSION%, %ARCH% %BONUS% ====
echo Dossier : %TRAVAIL%
dir /b "%TRAVAIL%"
echo.
pushd "%TRAVAIL%"
start "" "%TRAVAIL%\Z11Dll.exe"
popd
echo La fenetre Z11 s'ouvre. Attendre que le carre blanc s'affiche (la manette est lue a chaque image),
echo puis revenir dans CETTE fenetre noire et appuyer sur une touche.
pause >nul
echo.
echo ---- Temoins apres le demarrage (manette, tache planifiee, WPF) ----
call :temoins
echo.
echo Maintenant, dans la fenetre Z11 : cliquer sur "Ecrire dans le coffre", puis fermer la fenetre Z11.
echo Revenir ici et appuyer sur une touche.
pause >nul
echo.
echo ---- Temoins apres le coffre ----
call :temoins
echo.
if defined TROUVE (
  echo RESULTAT %VERSION% %ARCH% %BONUS% : DEFAUT PRESENT - une fausse DLL ou un faux programme a ete charge.
  echo DEFAUT PRESENT> "%TRAVAIL%\resultat.txt"
) else (
  echo RESULTAT %VERSION% %ARCH% %BONUS% : AUCUNE fausse DLL ni faux programme charge.
  echo AUCUNE> "%TRAVAIL%\resultat.txt"
)
echo Attendu : DEFAUT PRESENT pour "avant", AUCUNE pour "apres".
if exist "%TEMOINS%\*.txt" copy /y "%TEMOINS%\*.txt" "%TRAVAIL%\" >nul
schtasks /delete /f /tn "Humalis\humalis.z11-dll" >nul 2>&1
goto :fin

:temoins
set "TROUVE="
for %%f in ("%TEMOINS%\*.txt") do (
  set "TROUVE=oui"
  type "%%f"
)
if not defined TROUVE echo (aucun)
exit /b 0

:fin
echo.
pause
endlocal
