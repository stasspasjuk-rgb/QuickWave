// Integration test for the .NET Framework host used by Setup.cs.
// Supply a disposable Spicetify profile and an EXE built from this checkout.
using System;
using System.IO;
using System.Management.Automation;
using System.Reflection;
class EmbeddedInstaller {
    static int Main(string[] args) {
        string root=Path.GetFullPath(args[0]);
        if(root==Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData) ||
           root!=Environment.GetEnvironmentVariable("APPDATA") ||
           Path.Combine(root,"spicetify")!=Environment.GetEnvironmentVariable("SPICETIFY_CONFIG"))
            throw new Exception("Isolated profile required");
        string dir=Path.Combine(root,"bundle-"+Guid.NewGuid());
        var asm=Assembly.Load(File.ReadAllBytes(args[1]));
        asm.GetType("Setup").GetMethod("Extract",BindingFlags.Static|BindingFlags.NonPublic)
            .Invoke(null,new object[]{dir});
        using(var reader=new StreamReader(asm.GetManifestResourceStream("Update.ps1")))
        using(var ps=PowerShell.Create()){
            string script=reader.ReadToEnd();
            if(script.IndexOf("Expand-Archive",StringComparison.OrdinalIgnoreCase)>=0)
                throw new Exception("Legacy Archive dependency detected");
            ps.AddScript(script).AddParameter("Action","Install").AddParameter("Bundle",dir)
                .AddParameter("NoRestart",true);
            bool ok=false;
            try {
                foreach(var entry in ps.Invoke()){
                    string line=entry.ToString();
                    if(line.StartsWith("#"))Console.WriteLine(line);
                    if(line=="#100 OK")ok=true;
                }
            }catch(Exception e){Console.WriteLine(e.Message);return 1;}
            foreach(var err in ps.Streams.Error)Console.WriteLine(err);
            return ok && !ps.HadErrors ? 0 : 1;
        }
    }
}
