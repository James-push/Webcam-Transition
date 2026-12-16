@echo off
setlocal
title Vanish Cam launcher
cd /d "%~dp0"

rem ---- 1. Check Node.js ----
where npx >nul 2>nul || (
  echo Node.js is not installed. Get it from https://nodejs.org and run this again.
  pause & exit /b 1
)

rem ---- 2. Find OBS ----
set "OBSDIR=%ProgramFiles%\obs-studio\bin\64bit"
if not exist "%OBSDIR%\obs64.exe" set "OBSDIR=%ProgramFiles(x86)%\obs-studio\bin\64bit"
if not exist "%OBSDIR%\obs64.exe" (
  echo OBS Studio not found. Install it from https://obsproject.com and run this again.
  pause & exit /b 1
)

rem ---- 3. OBS must start with the camera flag, so close it if already open ----
tasklist /fi "imagename eq obs64.exe" | find /i "obs64.exe" >nul || goto obsclosed
echo OBS is open without webcam access. Please close OBS (also check the system tray).
echo Waiting for OBS to close...
:waitobs
timeout /t 2 /nobreak >nul
tasklist /fi "imagename eq obs64.exe" | find /i "obs64.exe" >nul && goto waitobs
echo OBS closed.
:obsclosed

rem ---- 4. Install the "VanishCam" scene collection once (never overwrites your edits) ----
set "SCENES=%APPDATA%\obs-studio\basic\scenes"
if not exist "%SCENES%" mkdir "%SCENES%"
if not exist "%SCENES%\VanishCam.json" (
  copy /y "obs\VanishCam.json" "%SCENES%\VanishCam.json" >nul
  echo Installed OBS scene collection "VanishCam".
)

rem ---- 5. Start the page server in its own minimized window ----
netstat -ano | find ":5173 " | find "LISTENING" >nul || (
  start "Vanish Cam server - close to stop" /min cmd /c "npx -y serve -l 5173 ."
  echo Starting page server...
  timeout /t 4 /nobreak >nul
)

rem ---- 6. Start OBS: webcam allowed, our scenes, virtual camera on ----
cd /d "%OBSDIR%"
start "" obs64.exe --enable-media-stream --collection "VanishCam" --scene "Vanish" --startvirtualcam

echo.
echo Done. In Teams or Zoom, choose "OBS Virtual Camera" as your camera.
echo First time only: in OBS right-click "Vanish cam" ^> Interact, press H, capture the room, record poses with V and A, press H again.
timeout /t 8 >nul
