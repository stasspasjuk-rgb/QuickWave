param([string]$Path)
Add-Type -AssemblyName System.Drawing
$frames=foreach($n in 16,24,32,48,64,128,256){
 $bitmap=[Drawing.Bitmap]::new($n,$n)
 $g=[Drawing.Graphics]::FromImage($bitmap)
 $g.SmoothingMode='AntiAlias'
 $g.ScaleTransform($n/128,$n/128)
 $shape=[Drawing.Drawing2D.GraphicsPath]::new()
 $shape.AddArc(2,2,60,60,180,90)
 $shape.AddArc(66,2,60,60,270,90)
 $shape.AddArc(66,66,60,60,0,90)
 $shape.AddArc(2,66,60,60,90,90)
 $shape.CloseFigure()
 $brush=[Drawing.Drawing2D.LinearGradientBrush]::new([Drawing.Point]::new(0,120),[Drawing.Point]::new(112,0),[Drawing.Color]::FromArgb(97,48,255),[Drawing.Color]::FromArgb(255,144,53))
 $mix=[Drawing.Drawing2D.ColorBlend]::new()
 $mix.Colors=[Drawing.Color[]]@([Drawing.Color]::FromArgb(104,59,255),[Drawing.Color]::FromArgb(238,39,133),[Drawing.Color]::FromArgb(255,145,50))
 $mix.Positions=[single[]]@(0,.55,1)
 $brush.InterpolationColors=$mix
 $g.FillPath($brush,$shape)
 $pen=[Drawing.Pen]::new([Drawing.Color]::White,10)
 $pen.StartCap=$pen.EndCap=$pen.LineJoin='Round'
 $g.DrawLines($pen,[Drawing.Point[]]@([Drawing.Point]::new(17,66),[Drawing.Point]::new(31,66),[Drawing.Point]::new(43,32),[Drawing.Point]::new(62,96),[Drawing.Point]::new(80,44),[Drawing.Point]::new(91,66),[Drawing.Point]::new(111,66)))
 $memory=[IO.MemoryStream]::new()
 $bitmap.Save($memory,[Drawing.Imaging.ImageFormat]::Png)
 @{Size=$n%256;Bytes=$memory.ToArray()}
 $memory.Dispose();$g.Dispose();$shape.Dispose();$pen.Dispose();$brush.Dispose();$bitmap.Dispose()
}
$writer=[IO.BinaryWriter]::new([IO.File]::Create($Path))
try{
 $writer.Write([int16]0);$writer.Write([int16]1);$writer.Write([int16]$frames.Count)
 $offset=6+16*$frames.Count
 foreach($frame in $frames){
   $writer.Write([byte]$frame.Size);$writer.Write([byte]$frame.Size)
   $writer.Write([int16]0);$writer.Write([int16]1);$writer.Write([int16]32)
   $writer.Write([int]$frame.Bytes.Length);$writer.Write([int]$offset)
   $offset+=$frame.Bytes.Length
 }
 foreach($frame in $frames){$writer.Write([byte[]]$frame.Bytes)}
}finally{$writer.Dispose()}
