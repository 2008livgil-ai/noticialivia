@echo off
cd /d "%~dp0"
echo Iniciando o Jornal da Livia...
node server.js
if errorlevel 1 (
  echo.
  echo Erro: Node.js nao iniciou o servidor.
  echo Instale o Node.js e tente novamente.
  pause
)
