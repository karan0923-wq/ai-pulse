' Starts AI Pulse silently in the background (private to this laptop, 127.0.0.1 only)
' No terminal window pops up. Safe to run on login; serve.mjs exits cleanly if already running.
Option Explicit
Dim shell, fso, dir, nodePath
Set shell = CreateObject("WScript.Shell")
Set fso = CreateObject("Scripting.FileSystemObject")
dir = fso.GetParentFolderName(WScript.ScriptFullName)
shell.CurrentDirectory = dir

nodePath = "node"
If fso.FileExists("C:\Program Files\nodejs\node.exe") Then
  nodePath = """C:\Program Files\nodejs\node.exe"""
End If

shell.Run "cmd /c " & nodePath & " scripts\serve.mjs >> data\server.log 2>&1", 0, False
