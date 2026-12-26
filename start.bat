@echo off
cd /d "%~dp0"
reg add "HKCU\Software\Policies\Google\Chrome" /v PrintHeaderFooter /t REG_DWORD /d 0 /f >nul 2>&1
reg add "HKCU\Software\Policies\Microsoft\Edge" /v PrintHeaderFooter /t REG_DWORD /d 0 /f >nul 2>&1
if not exist node_modules call npm install
if not exist dist call npm run build
start "Dezerto POS Server" /min cmd /c node server/index.js
timeout /t 2 /nobreak >nul
set "URL=http://localhost:3000"
set FLAGS=--kiosk-printing --app=%URL% "--user-data-dir=%LOCALAPPDATA%\DezertoPOS"
for %%P in ("%ProgramFiles%\Google\Chrome\Application\chrome.exe" "%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe" "%LocalAppData%\Google\Chrome\Application\chrome.exe" "%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe" "%ProgramFiles%\Microsoft\Edge\Application\msedge.exe") do (
  if exist %%P (
    start "" %%P %FLAGS%
    exit /b
  )
)
start "" %URL%
