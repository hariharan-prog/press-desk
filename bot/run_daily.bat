@echo off
setlocal
cd /d "d:\mini pro\epaper_platform\bot"
set "PYTHON_EXE=C:\Users\Hariharan V\AppData\Local\Python\pythoncore-3.14-64\python.exe"
echo [%date% %time%] Starting daily PressDesk ePaper harvest... >> "harvest.log"
"%PYTHON_EXE%" "main.py" --keep-days 3 >> "harvest.log" 2>&1
set "HARVEST_RC=%ERRORLEVEL%"
echo [%date% %time%] Harvest exited with code %HARVEST_RC% >> "harvest.log"

if "%HARVEST_RC%"=="0" (
  echo [%date% %time%] Starting standalone OCR + translation pipeline... >> "harvest.log"
  cd /d "d:\mini pro\epaper_platform"
  "%PYTHON_EXE%" "pipeline\processor.py" --local-dir "d:\mini pro\epaper_platform\web\public\downloads" --dispatch-emails >> "bot\harvest.log" 2>&1
  echo [%date% %time%] OCR pipeline exited with code %ERRORLEVEL% >> "bot\harvest.log"
) else (
  echo [%date% %time%] Skipping OCR pipeline because harvest exited with %HARVEST_RC% >> "harvest.log"
)
endlocal
