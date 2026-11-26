@echo off
chcp 65001 >nul

echo Starting Taiwan Insect Map (Backend & Frontend)...

start "InsectMap-Backend" /D "%~dp0backend" cmd /k "npm run dev"
timeout /t 2 /nobreak >nul

start "InsectMap-Frontend" /D "%~dp0frontend" cmd /k "npm run dev"
timeout /t 3 /nobreak >nul

start "" "http://localhost:5173/"

echo.
echo Done! Browser opened at http://localhost:5173/
pause