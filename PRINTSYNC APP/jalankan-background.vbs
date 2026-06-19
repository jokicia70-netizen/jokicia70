Set WshShell = CreateObject("WScript.Shell")
' Menjalankan Batch file dengan parameter 0 (menyembunyikan jendela hitam CMD sepenuhnya)
WshShell.Run "cmd /c jalankan-server-silent.bat", 0, false
