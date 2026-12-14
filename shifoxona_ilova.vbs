Set WshShell = CreateObject("WScript.Shell")
' Serverni yashirin (qora oynasiz) holda ishga tushirish
WshShell.Run "cmd /c cd /d C:\Users\mrizo\Desktop\Shifoxona && node server.js", 0, False
' Server yonishi uchun 2 soniya kutish
WScript.Sleep 2000
' Saytni alohida dastur oynasi va har safar toza sessiyada ochish
WshShell.Run "msedge.exe --inprivate --app=http://localhost:4000", 1, False