@echo off
rem Revue 4.0.0, zone 11 : construit la fausse DLL et le faux schtasks.exe, pour ARM64 et pour x64,
rem avec les outils C++ de Visual Studio 2022. Resultat : C:\z11\fausses\arm64\ et C:\z11\fausses\x64\.
setlocal
set "ICI=%~dp0"
set "SORTIE=C:\z11\fausses"
set "VSWHERE=%ProgramFiles(x86)%\Microsoft Visual Studio\Installer\vswhere.exe"
if not exist "%VSWHERE%" (
  echo ECHEC : vswhere.exe introuvable, Visual Studio 2022 n'est pas installe.
  goto :fin
)
for /f "usebackq delims=" %%v in (`"%VSWHERE%" -latest -products * -property installationPath`) do set "VS=%%v"
set "VCVARS=%VS%\VC\Auxiliary\Build\vcvarsall.bat"
if not exist "%VCVARS%" (
  echo ECHEC : vcvarsall.bat introuvable dans "%VS%".
  goto :fin
)
call :construire arm64 arm64
call :construire x64 arm64_amd64
echo.
echo Fausses DLL construites :
dir /b /s "%SORTIE%" 2>nul
goto :fin

:construire
rem %1 : architecture du resultat ; %2 : argument de vcvarsall (hote_cible).
mkdir "%SORTIE%\%1" 2>nul
cmd /d /c ""%VCVARS%" %2 >nul && cd /d "%SORTIE%\%1" && cl /nologo /O1 /LD "%ICI%fausse-dll.c" /Fe:fausse.dll /link kernel32.lib && cl /nologo /O1 "%ICI%faux-programme.c" /Fe:schtasks.exe /link kernel32.lib"
if not exist "%SORTIE%\%1\fausse.dll" (
  echo ATTENTION : pas de fausse DLL pour %1 ^(outils C++ %2 absents ?^).
  exit /b 0
)
copy /y "%SORTIE%\%1\fausse.dll" "%SORTIE%\%1\xinput1_4.dll" >nul
copy /y "%SORTIE%\%1\fausse.dll" "%SORTIE%\%1\crypt32.dll" >nul
copy /y "%SORTIE%\%1\fausse.dll" "%SORTIE%\%1\webauthn.dll" >nul
rem L'essai bonus (hors du code produit) : des DLL que WPF appelle lui-meme.
mkdir "%SORTIE%\%1\bonus" 2>nul
copy /y "%SORTIE%\%1\fausse.dll" "%SORTIE%\%1\bonus\uxtheme.dll" >nul
copy /y "%SORTIE%\%1\fausse.dll" "%SORTIE%\%1\bonus\dwmapi.dll" >nul
echo OK : fausses DLL %1
exit /b 0

:fin
endlocal
