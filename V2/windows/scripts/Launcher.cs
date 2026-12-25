using System;
using System.Diagnostics;
using System.IO;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Windows.Forms;

internal static class Launcher
{
    private const string Caption = "Codex 用量监控";

    [DllImport("kernel32.dll", CharSet = CharSet.Unicode, ExactSpelling = true)]
    private static extern int GetPackageFamilyName(IntPtr process, ref uint length, StringBuilder name);

    [DllImport("user32.dll")]
    private static extern bool SetForegroundWindow(IntPtr window);

    [DllImport("user32.dll")]
    private static extern IntPtr GetForegroundWindow();

    [DllImport("user32.dll")]
    private static extern uint GetWindowThreadProcessId(IntPtr window, out int processId);

    [DllImport("user32.dll")]
    private static extern bool IsIconic(IntPtr window);

    [DllImport("user32.dll")]
    private static extern bool ShowWindowAsync(IntPtr window, int command);

    private static Process FindDesktop()
    {
        int sessionId;
        using (Process current = Process.GetCurrentProcess()) sessionId = current.SessionId;
        foreach (Process candidate in Process.GetProcessesByName("ChatGPT"))
        {
            try
            {
                if (candidate.SessionId == sessionId && candidate.MainWindowHandle != IntPtr.Zero)
                {
                    var family = new StringBuilder(128);
                    uint length = (uint)family.Capacity;
                    if (GetPackageFamilyName(candidate.Handle, ref length, family) == 0 &&
                        family.ToString() == "OpenAI.Codex_2p2nqsd0c76g0")
                        return candidate;
                }
            }
            catch (InvalidOperationException) { /* The process exited during enumeration. */ }
            candidate.Dispose();
        }
        return null;
    }

    private static bool ConfirmRestart(Process desktop)
    {
        DialogResult answer = MessageBox.Show(
            "Codex 正在运行。是否关闭并重新打开，启用顶部用量监控？\n\n" +
            "重启会关闭当前 Codex 的所有窗口，可能中断正在进行的任务。请先保存工作。\n\n" +
            "选择“否”会保留当前窗口并退出启动器。",
            Caption, MessageBoxButtons.YesNo, MessageBoxIcon.Question, MessageBoxDefaultButton.Button2);
        if (answer != DialogResult.Yes) return false;
        if (desktop.HasExited) return true;

        desktop.Refresh();
        IntPtr window = desktop.MainWindowHandle;
        if (window == IntPtr.Zero) return WaitForManualExit(desktop);
        if (IsIconic(window)) ShowWindowAsync(window, 9); // SW_RESTORE
        SetForegroundWindow(window);
        SpinWait.SpinUntil(() => GetForegroundWindow() == window || desktop.HasExited, 1000);
        if (desktop.HasExited) return true;
        int owner;
        if (GetWindowThreadProcessId(window, out owner) != 0 && owner == desktop.Id &&
            !desktop.HasExited && GetForegroundWindow() == window)
        {
            // The Windows application menu binds Quit to Ctrl+Q. Closing a window can leave the tray running.
            SendKeys.SendWait("^q");
            if (desktop.WaitForExit(15000)) return true;
        }
        return WaitForManualExit(desktop);
    }

    private static bool WaitForManualExit(Process desktop)
    {
        while (desktop == null || !desktop.HasExited)
        {
            DialogResult answer = MessageBox.Show(
                "Codex 尚未完全退出。请处理保存提示，或从系统托盘退出 Codex，然后点“重试”。\n\n" +
                "点“取消”停止启动，不会强制结束进程。",
                Caption, MessageBoxButtons.RetryCancel, MessageBoxIcon.Information);
            if (answer != DialogResult.Retry) return false;
            if (desktop == null) return true;
        }
        return true;
    }

    // Each build has its own resources so an update cannot overwrite a running helper.
    private static string PrepareModules(string root)
    {
        Assembly assembly = Assembly.GetExecutingAssembly();
        string folder = Path.Combine(root, "launcher", assembly.ManifestModule.ModuleVersionId.ToString("N"));
        Directory.CreateDirectory(folder);
        foreach (string file in assembly.GetManifestResourceNames())
        {
            using (Stream input = assembly.GetManifestResourceStream(file))
            using (FileStream output = File.Create(Path.Combine(folder, file)))
                input.CopyTo(output);
        }
        return folder;
    }

    private static string FindNode()
    {
        foreach (string folder in Environment.GetEnvironmentVariable("PATH").Split(';'))
        {
            string directory = folder.Trim().Trim('"');
            if (!Path.IsPathRooted(directory)) continue;
            string candidate = Path.Combine(directory, "node.exe");
            if (File.Exists(candidate) && FileVersionInfo.GetVersionInfo(candidate).FileMajorPart >= 24)
                return candidate;
        }
        throw new InvalidOperationException("未找到 Node.js 24 或更高版本。请安装后重新启动。");
    }

    [STAThread]
    private static int Main()
    {
        bool acquired;
        using (var startup = new Mutex(true, @"Local\CodexUsageToolbarV2.Start", out acquired))
        {
            if (!acquired) return 0;
            try
            {
                string root = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "CodexUsageToolbarV2");
                string node = FindNode();
                var command = new ProcessStartInfo(node, "launcher.mjs --notify-ready") {
                    UseShellExecute = false, CreateNoWindow = true, RedirectStandardOutput = true
                };
                while (true)
                {
                    using (Process desktop = FindDesktop())
                    {
                        if (desktop != null && !ConfirmRestart(desktop)) return 0;
                    }
                    if (command.WorkingDirectory.Length == 0) command.WorkingDirectory = PrepareModules(root);
                    DateTime started = DateTime.UtcNow;
                    using (Process helper = Process.Start(command))
                    {
                        if (helper.StandardOutput.ReadLine() == "READY") return 0;
                        helper.WaitForExit();
                        int code = helper.ExitCode;
                        if (code == 0) return 0;
                        if (code == 2)
                        {
                            if (!WaitForManualExit(null)) return 0;
                            continue;
                        }
                        string error = Path.Combine(root, "logs", "last-error.txt");
                        string reason = File.GetLastWriteTimeUtc(error) >= started
                            ? File.ReadAllText(error, Encoding.UTF8)
                            : "监控启动失败，退出码 " + code + "。请检查 " + Path.GetDirectoryName(error);
                        MessageBox.Show(reason, Caption, MessageBoxButtons.OK, MessageBoxIcon.Error);
                        return code;
                    }
                }
            }
            catch (Exception error)
            {
                MessageBox.Show(error.Message, Caption, MessageBoxButtons.OK, MessageBoxIcon.Error);
                return 5;
            }
        }
    }
}
