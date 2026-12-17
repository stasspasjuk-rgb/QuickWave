using System;
using System.IO;
using System.Threading;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Windows.Interop;
using System.Globalization;
using System.Management.Automation;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Markup;
using System.Windows.Media;
using System.Windows.Media.Animation;
using System.Windows.Media.Imaging;
using System.Windows.Shapes;
using Path=System.IO.Path;
[assembly:AssemblyVersion("3.0.2.0")]
[assembly:AssemblyProduct("QuickWave")]
[assembly:AssemblyTitle("QuickWave Setup")]
[assembly:System.Runtime.Versioning.TargetFramework(".NETFramework,Version=v4.8")]
class Setup : Window {
    bool ru=CultureInfo.CurrentUICulture.TwoLetterISOLanguageName=="ru", working, failed, done;
    string action="Install";
    readonly TextBlock detail,heading,percent;
    readonly CheckBox automatic;
    bool enableAuto;
    static readonly string LocalDir=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"QuickWave");
    readonly TextBox log;
    readonly Button install, repair, remove, language, cancel, details;
    readonly Grid view,meter;
    readonly ScaleTransform scale;
    CancellationTokenSource cancelSource;
    string T(string a,string b){return ru?a:b;}
    TElement Part<TElement>(string name) where TElement:FrameworkElement {
        return (TElement)view.FindName(name);
    }
    void Translate(){
        automatic.Content=T("Автообновление и восстановление при закрытом Spotify","Update and repair automatically when Spotify is closed");
        language.Content=ru?"EN":"RU";
        install.Content=failed?T("Повторить","Retry"):T("Установить QuickWave","Install QuickWave");
        repair.Content=T("Восстановить","Repair");remove.Content=T("Удалить","Uninstall");
        cancel.Content=working?T("Отмена","Cancel"):T("Закрыть","Close");
        details.Content=(log.Visibility==Visibility.Visible?"−  ":"+  ")+T("Журнал установки","Installation log");
        heading.Text=working?T("Настраиваем QuickWave","Setting up QuickWave"):
            failed?T("Установка прервана","Setup interrupted"):
            done?T("Готово","All done"):T("Моя волна в Spotify","My Wave in Spotify");
        if(!working&&!failed&&!done)detail.Text=T(
          "Настроим Spicetify и перезапустим Spotify. Если Spicetify ещё нет, загрузим его с GitHub. Фоновая проверка по желанию выполняется раз в час.",
          "We’ll set up Spicetify from GitHub if needed and restart Spotify. Optional background checks run hourly.");
    }
    void Animate(){
        var canvas=Part<Canvas>("Ribbon");
        for(int i=0;i<32;i++){
            double u=i/31.0;
            var curve=new BezierSegment(new Point(130,-30+u*226),new Point(370,270-u*258),new Point(590,73+u*84),true);
            var figure=new PathFigure(new Point(-32,145-u*53),new PathSegment[]{curve},false);
            var path=new System.Windows.Shapes.Path{
              Data=new PathGeometry(new[]{figure}),Stroke=(Brush)view.Resources["Spectrum"],
              Opacity=.18+.67*Math.Pow(u,4),StrokeThickness=1.6
            };
            canvas.Children.Add(path);
            if(SystemParameters.ClientAreaAnimation){
                var ease=new SineEase{EasingMode=EasingMode.EaseInOut};
                var duration=TimeSpan.FromSeconds(3.6+u*1.6);
                curve.BeginAnimation(BezierSegment.Point1Property,new PointAnimation(new Point(185,175-u*168),duration){EasingFunction=ease,AutoReverse=true,RepeatBehavior=RepeatBehavior.Forever});
                curve.BeginAnimation(BezierSegment.Point2Property,new PointAnimation(new Point(406,22+u*204),duration){EasingFunction=ease,AutoReverse=true,RepeatBehavior=RepeatBehavior.Forever});
            }
        }
    }
    [StructLayout(LayoutKind.Sequential)] struct RectPx {public int Left,Top,Right,Bottom;}
    [StructLayout(LayoutKind.Sequential)] struct Monitor {public int Size;public RectPx Display,Work;public int Flags;}
    [DllImport("user32.dll")] static extern IntPtr MonitorFromWindow(IntPtr hwnd,int flag);
    [DllImport("user32.dll")] static extern bool GetMonitorInfo(IntPtr monitor,ref Monitor data);
    [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr hwnd,out RectPx rect);
    [DllImport("user32.dll")] static extern bool SetWindowPos(IntPtr hwnd,IntPtr after,int x,int y,int cx,int cy,int flags);
    // Keep the bottom controls reachable when the log expands or the monitor DPI changes.
    void FitScreen(){
        var hwnd=new WindowInteropHelper(this).Handle;
        var source=HwndSource.FromHwnd(hwnd);
        if(source==null||source.CompositionTarget==null||WindowState==WindowState.Minimized)return;
        var monitor=new Monitor{Size=Marshal.SizeOf(typeof(Monitor))};
        RectPx rect;
        if(!GetMonitorInfo(MonitorFromWindow(hwnd,2),ref monitor)||!GetWindowRect(hwnd,out rect))return;
        var area=monitor.Work;
        var dpi=source.CompositionTarget.TransformToDevice;
        MaxHeight=(area.Bottom-area.Top-20)/dpi.M22;
        Width=Math.Min(576,(area.Right-area.Left-20)/dpi.M11);
        int y=Math.Max(area.Top,Math.Min(rect.Top,area.Bottom-(rect.Bottom-rect.Top)-6));
        int x=Math.Max(area.Left,Math.Min(rect.Left,area.Right-(rect.Right-rect.Left)));
        if(y!=rect.Top||x!=rect.Left)SetWindowPos(hwnd,IntPtr.Zero,x,y,0,0,0x15);
    }
    Setup(string mode){
        Title="QuickWave Setup";FontFamily=new FontFamily("Segoe UI");FontSize=14;
        Foreground=Brushes.White;Background=new SolidColorBrush(Color.FromRgb(17,17,22));
        UseLayoutRounding=true;WindowStartupLocation=WindowStartupLocation.CenterScreen;
        Width=Math.Min(576,SystemParameters.WorkArea.Width-24);
        MaxHeight=SystemParameters.WorkArea.Height*.94;
        SizeToContent=SizeToContent.Height;ResizeMode=ResizeMode.CanMinimize;
        using(var reader=new StreamReader(Resource("Setup.xaml")))view=(Grid)XamlReader.Parse(reader.ReadToEnd());
        Content=view;
        using(var stream=Resource("QuickWave.ico")){
            var frames=new IconBitmapDecoder(stream,BitmapCreateOptions.PreservePixelFormat,BitmapCacheOption.OnLoad).Frames;
            Icon=frames[2];Part<Image>("Brand").Source=frames[5];
        }
        automatic=Part<CheckBox>("Automatic");
        automatic.IsChecked=File.Exists(Path.Combine(LocalDir,"automatic.on"));
        heading=Part<TextBlock>("Heading");detail=Part<TextBlock>("Detail");percent=Part<TextBlock>("Percent");
        log=Part<TextBox>("Log");meter=Part<Grid>("Meter");
        scale=(ScaleTransform)Part<Border>("Progress").RenderTransform;
        install=Part<Button>("Install");repair=Part<Button>("Repair");remove=Part<Button>("Remove");
        cancel=Part<Button>("Cancel");language=Part<Button>("Locale");details=Part<Button>("Details");
        language.Click+=delegate{ru=!ru;Translate();};
        details.Click+=delegate{log.Visibility=log.IsVisible?Visibility.Collapsed:Visibility.Visible;Translate();};
        install.Click+=delegate{Begin(failed?action:"Install");};
        repair.Click+=delegate{Begin("Repair");};
        remove.Click+=delegate{if(MessageBox.Show(this,T("Удалить QuickWave из Spotify?","Remove QuickWave from Spotify?"),Title,MessageBoxButton.YesNo)==MessageBoxResult.Yes)Begin("Remove");};
        cancel.Click+=delegate{if(!working)Close();else CancelWork();};
        Closing+=(s,e)=>{if(working){e.Cancel=true;CancelWork();}};
        Loaded+=delegate{FitScreen();};
        SizeChanged+=delegate{Dispatcher.BeginInvoke(new Action(FitScreen));};
        DpiChanged+=delegate{Dispatcher.BeginInvoke(new Action(FitScreen));};
        Translate();Animate();
        if(mode=="quickwave://update"||mode=="quickwave://repair"){
            action=mode.EndsWith("repair")?"Repair":"Update";
            ContentRendered+=delegate{if(MessageBox.Show(this,T("Применить изменения QuickWave и перезапустить Spotify?","Apply QuickWave changes and restart Spotify?"),Title,MessageBoxButton.OKCancel)==MessageBoxResult.OK)Begin(action);};
        }
    }
    void CancelWork(){
        cancelSource.Cancel();cancel.IsEnabled=false;
        detail.Text=T("Отменяем после завершения этапа…","Cancelling after this step…");
    }
    void Report(string line){
        if(String.IsNullOrWhiteSpace(line))return;
        if(line.StartsWith("#")){
            int n=line.IndexOf(' '),v;
            if(n>0&&Int32.TryParse(line.Substring(1,n-1),out v)){
                scale.BeginAnimation(ScaleTransform.ScaleXProperty,new DoubleAnimation(v/100.0,TimeSpan.FromMilliseconds(280)));
                percent.Text=v+"%";detail.Text=line.Substring(n+1);
            }
        }
        log.AppendText(line+Environment.NewLine);log.ScrollToEnd();
    }
    void Begin(string op){
        enableAuto=automatic.IsChecked==true;automatic.IsEnabled=false;working=true;action=op;cancelSource=new CancellationTokenSource();
        install.IsEnabled=repair.IsEnabled=remove.IsEnabled=language.IsEnabled=false;
        scale.BeginAnimation(ScaleTransform.ScaleXProperty,null);
        percent.Text="0%";meter.Visibility=Visibility.Visible;log.Clear();Translate();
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
                  .AddParameter("Setup",Assembly.GetExecutingAssembly().Location).AddParameter("Language",ru?"ru":"en")
                  .AddParameter("AutoUpdate",enableAuto).AddParameter("Cancellation",cancelSource.Token);
                output.DataAdded+=(s,e)=>{var line=Convert.ToString(output[e.Index]);Dispatcher.BeginInvoke(new Action(()=>Report(line)));};
                input.Complete();
                ps.EndInvoke(ps.BeginInvoke<PSObject,PSObject>(input,output));
                if(ps.HadErrors&&ps.Streams.Error.Count>0)throw new Exception(ps.Streams.Error[0].ToString());
            }
        }catch(Exception ex){error=ex.GetBaseException().Message;}
        finally{
            try{if(Directory.Exists(dir))Directory.Delete(dir,true);}catch(IOException){}
            Dispatcher.BeginInvoke(new Action(()=>{
                automatic.IsEnabled=true;working=false;failed=error!=null;
                install.IsEnabled=repair.IsEnabled=remove.IsEnabled=language.IsEnabled=cancel.IsEnabled=true;
                done=!failed; if(error!=null){Report(error);log.Visibility=Visibility.Visible;} Translate();
                detail.Text=failed?(cancelSource.IsCancellationRequested?T("Отменено","Cancelled"):T("Ошибка. Подробности ниже.","Failed. See the log below.")):
                    (action=="Remove"?T("QuickWave удалён","QuickWave removed"):T("Готово. Откройте QuickWave в Spotify.","Ready. Open QuickWave in Spotify."));
            }));
        }
    }
    static void Maintain(){
        string dir=Path.Combine(Path.GetTempPath(),"QuickWave-"+Guid.NewGuid());
        string logPath=Path.Combine(LocalDir,"maintenance.log");
        try {
            if(!File.Exists(Path.Combine(LocalDir,"automatic.on")))return;
            Extract(dir);
            using(var ps=PowerShell.Create())
            using(var reader=new StreamReader(Resource("Update.ps1"))){
                ps.AddScript(reader.ReadToEnd()).AddParameter("Action","Maintain")
                  .AddParameter("Bundle",dir).AddParameter("NoRestart",true);
                var result=ps.Invoke();
                if(ps.HadErrors && ps.Streams.Error.Count>0)throw new Exception(ps.Streams.Error[0].ToString());
                File.WriteAllText(logPath,DateTime.Now+Environment.NewLine+String.Join(Environment.NewLine,result));
            }
        } catch(Exception ex){
            Environment.ExitCode=1;
            try{File.WriteAllText(logPath,DateTime.Now+" "+ex.GetBaseException().Message);}catch(IOException){}
        } finally {
            try{if(Directory.Exists(dir))Directory.Delete(dir,true);}catch(IOException){}
        }
    }
    [STAThread] static void Main(string[] args){
        bool first;
        using(var guard=new Mutex(true,@"Local\QuickWaveSetup",out first)){
            if(!first)return;
            if(args.Length==1 && args[0]=="--maintenance"){Maintain();return;}
            AppContext.SetSwitch("Switch.System.Windows.DoNotScaleForDpiChanges",false);
            new Application().Run(new Setup(args.Length==1?args[0].TrimEnd('/'):""));
        }
    }
}
