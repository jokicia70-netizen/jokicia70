@echo off
title Hentikan Server PrintSync
echo ====================================================
echo      MENGHENTIKAN SERVER PRINTSYNC (PORT 3000)
echo ====================================================
echo.

:: Temukan PID proses yang mengunci port 3000 dan matikan paksa
set found=0
for /f "tokens=5" %%a in ('netstat -aon ^| findstr :3000 ^| findstr LISTENING') do (
    taskkill /F /PID %%a >nul 2>&1
    set found=1
)

if %found%==1 (
    echo [SUKSES] Server PrintSync di port 3000 berhasil dihentikan.
) else (
    echo [INFO] Tidak ada server PrintSync aktif yang berjalan di port 3000.
)

echo.
echo Jendela ini akan tertutup otomatis dalam 3 detik...
timeout /t 3 >nul
exit
