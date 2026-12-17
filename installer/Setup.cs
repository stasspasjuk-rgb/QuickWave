using System;
using System.IO;
using System.Drawing;
using System.Threading;
using System.Reflection;
using System.Windows.Forms;
using System.Globalization;
using System.Management.Automation;
[assembly:AssemblyVersion("3.0.0.0")]
[assembly:AssemblyProduct("QuickWave")]
[assembly:AssemblyTitle("QuickWave Setup")]
class Setup : Form {
    bool ru=CultureInfo.CurrentUICulture.TwoLetterISOLanguageName=="ru", working, failed;
    string action="Install";
    readonly Label detail=new Label();
    readonly ProgressBar bar=new ProgressBar();
    readonly TextBox log=new TextBox();
    readonly Button install=new Button(), repair=new Button(), remove=new Button(), language=new Button(), cancel=new Button();
    CancellationTokenSource cancelSource;
    readonly Color surface=Color.FromArgb(42,36,59);
    string T(string a,string b){return ru?a:b;}
    void Place(Control c,int x,int y,int w,int h){
        c.SetBounds(x,y,w,h);
        Controls.Add(c);
        Button b=c as Button;
        if(b!=null){
            b.FlatStyle=FlatStyle.Flat;b.FlatAppearance.BorderSize=0;
            b.BackColor=surface;b.ForeColor=Color.White;b.Cursor=Cursors.Hand;
        }
    }
    void Translate(){
        language.Text=ru?"EN":"RU";
        install.Text=failed?T("Повторить","Retry"):T("Установить","Install");
        repair.Text=T("Восстановить","Repair");remove.Text=T("Удалить","Uninstall");cancel.Text=T("Закрыть","Close");
        detail.Text=T("Настроим Spicetify, заменим старый помощник обновлений и перезапустим Spotify. Если Spicetify отсутствует, загрузим его с GitHub.",
            "Set up Spicetify, replace the legacy updater and restart Spotify. Missing Spicetify files will be downloaded from GitHub.");
    }
    Setup(string mode){
        AutoScaleMode=AutoScaleMode.Dpi;
        Font=new Font("Segoe UI",10);Text="QuickWave   /   3.0.0";
        ClientSize=new Size(604,464);FormBorderStyle=FormBorderStyle.FixedSingle;MaximizeBox=false;
        StartPosition=FormStartPosition.CenterScreen;BackColor=Color.FromArgb(20,16,31);ForeColor=Color.White;
        Place(new Label {Text="QuickWave",Font=new Font("Segoe UI",24,FontStyle.Bold)},88,23,350,55);
        Place(language,510,30,62,35);
        Place(detail,32,93,540,65);Place(bar,32,161,540,9);
        Place(log,32,190,540,175);log.Multiline=true;log.ReadOnly=true;log.ScrollBars=ScrollBars.Vertical;
        log.BackColor=surface;log.ForeColor=Color.Lavender;log.BorderStyle=BorderStyle.None;log.Font=new Font("Consolas",9);
        Place(install,32,388,148,44);Place(repair,188,388,151,44);Place(remove,347,388,105,44);Place(cancel,460,388,112,44);
        install.BackColor=Color.FromArgb(204,178,255);install.ForeColor=BackColor;
        language.Click+=delegate{ru=!ru;Translate();};
        install.Click+=delegate{Begin(failed?action:"Install");};
        repair.Click+=delegate{Begin("Repair");};
        remove.Click+=delegate{if(MessageBox.Show(T("Удалить QuickWave из Spotify?","Remove QuickWave from Spotify?"),Text,MessageBoxButtons.YesNo)==DialogResult.Yes)Begin("Remove");};
        cancel.Click+=delegate{if(!working)Close();else CancelWork();};
        FormClosing+=(s,e)=>{if(working){e.Cancel=true;CancelWork();}};
        Translate();
        if(mode=="quickwave://update"||mode=="quickwave://repair"){
            action=mode.EndsWith("repair")?"Repair":"Update";
            Shown+=delegate{if(MessageBox.Show(T("Применить изменения QuickWave и перезапустить Spotify?","Apply QuickWave changes and restart Spotify?"),Text,MessageBoxButtons.OKCancel)==DialogResult.OK)Begin(action);};
        }
    }
    protected override void OnPaint(PaintEventArgs e){
        base.OnPaint(e);
        e.Graphics.SmoothingMode=System.Drawing.Drawing2D.SmoothingMode.AntiAlias;
        using(var brush=new System.Drawing.Drawing2D.LinearGradientBrush(new Point(32,44),new Point(78,55),Color.Plum,Color.Aquamarine))
        using(var pen=new Pen(brush,4)){
            e.Graphics.DrawLines(pen,new[]{new Point(32,52),new Point(40,52),new Point(46,37),new Point(55,67),new Point(64,41),new Point(70,52),new Point(78,52)});
        }
    }
    void CancelWork(){
        cancelSource.Cancel();cancel.Enabled=false;
        detail.Text=T("Отменяем после безопасного завершения этапа…","Cancelling after this step…");
    }
    void Report(string line){
        if(String.IsNullOrWhiteSpace(line))return;
        if(line.StartsWith("#")){
            int n=line.IndexOf(' '),v;
            if(n>0&&Int32.TryParse(line.Substring(1,n-1),out v)){bar.Value=v;detail.Text=line.Substring(n+1);}
        }
        log.AppendText(line+Environment.NewLine);
    }
    void Begin(string op){
        working=true;action=op;cancelSource=new CancellationTokenSource();
        install.Enabled=repair.Enabled=remove.Enabled=language.Enabled=false;
        bar.Value=0;log.Clear();cancel.Text=T("Отмена","Cancel");
        var thread=new Thread(new ThreadStart(Run));thread.Start();
    }
    static Stream Resource(string name){return Assembly.GetExecutingAssembly().GetManifestResourceStream(name);}
    static void Extract(string dir){
        Directory.CreateDirectory(dir);
        foreach(var name in new[]{"release.json","QuickWave-CustomApp.zip"}){
            using(var src=Resource(name))using(var dest=File.Create(Path.Combine(dir,name)))src.CopyTo(dest);
        }
    }
    void Run(){
        string dir=Path.Combine(Path.GetTempPath(),"QuickWave-"+Guid.NewGuid());
        string error=null;
        try{
            Extract(dir);
            using(var ps=PowerShell.Create())
            using(var input=new PSDataCollection<PSObject>())
            using(var output=new PSDataCollection<PSObject>())
            using(var reader=new StreamReader(Resource("Update.ps1"))){
                ps.AddScript(reader.ReadToEnd()).AddParameter("Action",action).AddParameter("Bundle",dir)
                  .AddParameter("Setup",Application.ExecutablePath).AddParameter("Language",ru?"ru":"en")
                  .AddParameter("Cancellation",cancelSource.Token);
                output.DataAdded+=(s,e)=>{var line=Convert.ToString(output[e.Index]);BeginInvoke(new Action(()=>Report(line)));};
                input.Complete();
                ps.EndInvoke(ps.BeginInvoke<PSObject,PSObject>(input,output));
                if(ps.HadErrors&&ps.Streams.Error.Count>0)throw new Exception(ps.Streams.Error[0].ToString());
            }
        }catch(Exception ex){error=ex.GetBaseException().Message;}
        finally{
            try{if(Directory.Exists(dir))Directory.Delete(dir,true);}catch(IOException){}
            BeginInvoke(new Action(()=>{
                working=false;failed=error!=null;
                install.Enabled=repair.Enabled=remove.Enabled=language.Enabled=cancel.Enabled=true;
                Translate();
                if(error!=null)Report(error);
                detail.Text=failed?(cancelSource.IsCancellationRequested?T("Отменено","Cancelled"):T("Ошибка. Подробности ниже.","Failed. See the log below.")):
                    (action=="Remove"?T("QuickWave удалён","QuickWave removed"):T("Готово. Откройте QuickWave в Spotify.","Ready. Open QuickWave in Spotify."));
            }));
        }
    }
    [STAThread] static void Main(string[] args){
        bool first;
        using(var guard=new Mutex(true,@"Local\QuickWaveSetup",out first)){
            if(!first)return;
            Application.EnableVisualStyles();
            Application.Run(new Setup(args.Length==1?args[0].TrimEnd('/'):""));
        }
    }
}
