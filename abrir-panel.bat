@echo off
setlocal
cd /d "%~dp0"
echo.
echo  Iniciando Panel de Casa...
echo  Se abrira en tu navegador en http://localhost:5177
echo.
start "" "http://localhost:5177"
node serve.js
if errorlevel 1 (
  echo.
  echo  No se pudo iniciar con Node.js.
  echo  Puedes abrir index.html directamente, pero las noticias pueden no cargar por restricciones del navegador.
  echo.
  pause
)
