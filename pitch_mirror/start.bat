@echo off
rem Double-click this file to start Pitch Mirror on Windows.
rem It gets the newest version, starts the server and opens the web page.
rem Keep the window open while you use the app. Press Ctrl+C or close it to stop.
title Pitch Mirror
cd /d "%~dp0"

rem Already running? Then only open the page.
curl -s -f -o nul http://127.0.0.1:8000/api/health && (start "" http://localhost:8000 & exit /b)

rem Get the newest version, then start this file again in case it changed too.
if not "%~1"=="run" (
  echo Checking for updates...
  git pull --ff-only || echo Could not update. Starting the version on this computer.
  call "%~f0" run
  exit /b
)

rem Use the project's own .venv if there is one, else Python 3.12, else the newest Python.
set "PY=py -3.12"
%PY% -c "" 2>nul || set "PY=py -3"
if exist ".venv\Scripts\python.exe" set "PY=.venv\Scripts\python.exe"

rem Install the libraries the first time, or when one is missing.
%PY% -c "import sys; from importlib.util import find_spec as f; sys.exit(any(f(m) is None for m in ['fastapi','uvicorn','multipart','dotenv','faster_whisper','librosa','cv2','imageio_ffmpeg','edge_tts','gtts']))" || %PY% -m pip install -r requirements.txt

rem Open the page as soon as the server answers.
start "" /min powershell -NoProfile -Command "for($i=0;$i -lt 120;$i++){try{Invoke-WebRequest http://127.0.0.1:8000/api/health -UseBasicParsing -TimeoutSec 2 | Out-Null; Start-Process http://localhost:8000; break}catch{Start-Sleep 1}}"

%PY% -m uvicorn server:app --reload
echo.
echo The server has stopped. If you see an error above, copy the last lines.
pause
