@echo off
:: Bergeser ke folder tempat file batch ini berada
cd /d "%~dp0"

:: 1. Bersihkan sisa port 3000 jika tersangkut agar tidak terjadi error bentrok
for /f "tokens=5" %%a in ('netstat -aon ^| findstr :3000 ^| findstr LISTENING') do (
    taskkill /F /PID %%a >nul 2>&1
)

:: 2. Tunggu 2 detik sebelum membuka browser agar server sempat mulai booting
ping 127.0.0.1 -n 3 >nul

:: 3. Buka browser secara otomatis ke alamat local port 3000
start "" "http://localhost:3000"

:: 4. Jalankan server utama
npm run dev
