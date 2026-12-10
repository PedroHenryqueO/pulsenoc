@echo off
setlocal
cd /d "%~dp0"
set "PULSE_NODE=node"
if exist ".tools\node-path.txt" set /p "PULSE_NODE="<".tools\node-path.txt"
if not "%PULSE_NODE%"=="node" if not exist "%PULSE_NODE%" set "PULSE_NODE=node"
if exist ".tools\node\node.exe" set "PULSE_NODE=%~dp0.tools\node\node.exe"
if "%~1"=="etapa11" (
  "%PULSE_NODE%" scripts/etapa11.js
  exit /b
)
if "%~1"=="etapa12" (
  "%PULSE_NODE%" --env-file=.env backend/src/server.js
  exit /b
)
if "%~1"=="servico" (
  "%PULSE_NODE%" scripts/demo-service.js
  exit /b
)
echo Use executar.cmd etapa11, executar.cmd etapa12 ou executar.cmd servico.
