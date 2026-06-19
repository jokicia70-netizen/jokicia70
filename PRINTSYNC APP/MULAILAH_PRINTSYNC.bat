@echo off
title Launcher PRINTSYNC WORKSPACE
color 0D
cls

echo ============================================================
echo      PRINTSYNC WORKSPACE - INTEGRATED LAYOUT V3.2
echo ============================================================
echo.
echo [SISTEM] Menyiapkan peluncuran aplikasi percetakan...
echo.

cd /d "%~dp0"

:: 1. Deteksi otomatis node_modules
if not exist "node_modules\" (
    echo [INFO] Folder dependensi (node_modules) belum terpasang.
    echo [DIPROSES] Menjalankan 'npm install' untuk memasang modul aplikasi...
    echo Harap tunggu beberapa saat hingga selesai...
    echo.
    call npm install
    if errorlevel 1 (
        echo [ERROR] Gagal mengunduh modul. Pastikan koneksi internet aktif dan Node.js sudah terpasang!
        pause
        exit
    )
    echo [SUKSES] Instalasi modul selesai!
    echo.
)

:: 2. Bebaskan Port 3000 dari sisa-sisa server yang menggantung sebelumnya
echo [SISTEM] Memeriksa ketersediaan Port 3000...
set port_occupied=0
for /f "tokens=5" %%a in ('netstat -aon ^| findstr :3000 ^| findstr LISTENING') do (
    echo [SISTEM] Menutup server lama yang menggantung (PID: %%a)...
    taskkill /F /PID %%a >nul 2>&1
    set port_occupied=1
)

:: 3. Delay penyiapan browser
echo [SISTEM] Menyalakan server backend dan membuka browser...
ping 127.0.0.1 -n 3 >nul

:: Buka halaman utama secara otomatis
start "" "http://localhost:3000"

echo.
echo ============================================================
echo    PRINTSYNC WORKSPACE AKTIF DAN BERJALAN!
echo ============================================================
echo.
echo  - SILAKAN GUNAKAN APLIKASI DI BROWSER ANDA (localhost:3000)
echo  - JANGAN MENUTUP JENDELA CMD INI SELAMA BERKERJA.
echo  - Untuk menghentikan server, tekan tombol silang (X) 
echo    atau ketik CTRL+C di jendela ini.
echo.
echo ============================================================
echo.

npm run dev
