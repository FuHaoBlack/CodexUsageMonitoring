using System;
using System.Collections;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.IO.Compression;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Web.Script.Serialization;
using System.Windows.Forms;
using System.Xml.Linq;

internal static class Launcher
{
    private const string Caption = "Codex 用量监控";
    private const string PackageFamily = "OpenAI.Codex_2p2nqsd0c76g0";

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
                        family.ToString() == PackageFamily)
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

    // Load the Windows Runtime projection supplied by Windows, without an SDK dependency.
    private static string DiscoverPackage()
    {
        Type managerType = Type.GetType("Windows.Management.Deployment.PackageManager, Windows.Management.Deployment, ContentType=WindowsRuntime", true);
        object manager = Activator.CreateInstance(managerType);
        MethodInfo find = managerType.GetMethod("FindPackagesForUser", new[] { typeof(string), typeof(string) });
        Version newest = null;
        object installation = null;
        foreach (object package in (IEnumerable)find.Invoke(manager, new object[] { "", PackageFamily }))
        {
            object location = package.GetType().GetProperty("InstalledLocation").GetValue(package, null);
            string folder = (string)location.GetType().GetProperty("Path").GetValue(location, null);
            XElement manifest = XElement.Load(Path.Combine(folder, "AppxManifest.xml"));
            XNamespace ns = manifest.Name.Namespace;
            XElement applications = manifest.Element(ns + "Applications");
            if (applications == null) continue;
            Version version = Version.Parse((string)manifest.Element(ns + "Identity").Attribute("Version"));
            if (newest != null && version <= newest) continue;
            var entries = new List<object>();
            foreach (XElement app in applications.Elements(ns + "Application"))
            {
                if ((string)app.Attribute("Id") != "App") continue;
                entries.Add(new { Id = "App", Executable = (string)app.Attribute("Executable"),
                    EntryPoint = (string)app.Attribute("EntryPoint") });
            }
            if (entries.Count == 0) continue;
            newest = version;
            installation = new { InstallLocation = folder, Version = version.ToString(), Applications = entries };
        }
        if (installation == null) throw new InvalidOperationException("未找到 Microsoft Store 版 Codex，请先安装或修复 Codex。");
        return new JavaScriptSerializer().Serialize(installation);
    }

    private static string RunningProcesses()
    {
        int sessionId;
        using (Process current = Process.GetCurrentProcess()) sessionId = current.SessionId;
        var rows = new List<object>();
        foreach (Process candidate in Process.GetProcessesByName("ChatGPT"))
        using (candidate)
        {
            try
            {
                if (candidate.SessionId == sessionId)
                    rows.Add(new { ProcessId = candidate.Id, ExecutablePath = candidate.MainModule.FileName });
            }
            catch (InvalidOperationException) { /* The process exited during enumeration. */ }
        }
        return new JavaScriptSerializer().Serialize(rows);
    }

    private static string PrepareModules(string root)
    {
        Assembly assembly = Assembly.GetExecutingAssembly();
        string folder = Path.Combine(root, "launcher", assembly.ManifestModule.ModuleVersionId.ToString("N"));
        Directory.CreateDirectory(folder);
        foreach (string file in assembly.GetManifestResourceNames())
        {
            if (file.EndsWith(".gz", StringComparison.Ordinal)) continue;
            using (Stream input = assembly.GetManifestResourceStream(file))
            using (FileStream output = File.Create(Path.Combine(folder, file)))
                input.CopyTo(output);
        }
        return folder;
    }

    private static string PrepareRuntime(string root)
    {
        Assembly assembly = Assembly.GetExecutingAssembly();
        string resource = Array.Find(assembly.GetManifestResourceNames(), name => name.EndsWith(".exe.gz", StringComparison.Ordinal));
        string folder = Path.Combine(root, "runtime", resource.Substring(0, resource.Length - ".exe.gz".Length));
        string path = Path.Combine(folder, "node.exe");
        if (File.Exists(path)) return path;
        Directory.CreateDirectory(folder);
        string temporary = path + ".tmp";
        using (Stream source = assembly.GetManifestResourceStream(resource))
        using (var unpack = new GZipStream(source, CompressionMode.Decompress))
        using (FileStream output = File.Create(temporary))
        {
            unpack.CopyTo(output);
        }
        File.Move(temporary, path);
        return path;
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
                string package = DiscoverPackage();
                var command = new ProcessStartInfo(PrepareRuntime(root), "launcher.mjs --notify-ready --bundled") {
                    WorkingDirectory = PrepareModules(root), UseShellExecute = false,
                    CreateNoWindow = true, RedirectStandardOutput = true
                };
                command.EnvironmentVariables["CODEX_MONITOR_PACKAGE"] = package;
                while (true)
                {
                    using (Process desktop = FindDesktop())
                    {
                        if (desktop != null && !ConfirmRestart(desktop)) return 0;
                    }
                    command.EnvironmentVariables["CODEX_MONITOR_PROCESSES"] = RunningProcesses();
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
