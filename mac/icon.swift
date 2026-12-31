import AppKit
let dir=URL(fileURLWithPath:CommandLine.arguments[1])
for s in [16,32,128,256,512] {
 for factor in [1,2] {
 let n=s*factor
 let image=NSBitmapImageRep(bitmapDataPlanes:nil,pixelsWide:n,pixelsHigh:n,bitsPerSample:8,samplesPerPixel:4,hasAlpha:true,isPlanar:false,colorSpaceName:.deviceRGB,bytesPerRow:0,bitsPerPixel:0)!
 NSGraphicsContext.current=NSGraphicsContext(bitmapImageRep:image)
 let g=NSGraphicsContext.current!.cgContext
 g.scaleBy(x:CGFloat(n)/1024,y:CGFloat(n)/1024)
 let box=NSBezierPath(roundedRect:NSRect(x:100,y:100,width:824,height:824),xRadius:192,yRadius:192)
 g.saveGState()
 g.setShadow(offset:CGSize(width:0,height:-10),blur:20,color:NSColor.black.withAlphaComponent(0.35).cgColor)
 NSColor.black.setFill();box.fill();g.restoreGState()
 NSGradient(starting:NSColor(white:0.22,alpha:1), ending:NSColor(white:0.035,alpha:1))!.draw(in:box,angle:-75)
 let b=NSBezierPath()
 b.move(to:.init(x:292,y:730)); b.line(to:.init(x:591,y:730))
 b.curve(to:.init(x:680,y:549),controlPoint1:.init(x:782,y:730),controlPoint2:.init(x:767,y:642))
 b.line(to:.init(x:449,y:517));b.line(to:.init(x:680,y:491))
 b.curve(to:.init(x:568,y:294),controlPoint1:.init(x:774,y:383),controlPoint2:.init(x:769,y:294))
 b.line(to:.init(x:292,y:294));b.line(to:.init(x:397,y:512));b.close()
 NSColor.white.setFill();b.fill()
 let name="icon_\(s)x\(s)"+(factor==2 ? "@2x":"")+".png"
 try image.representation(using:.png,properties:[:])!.write(to:dir.appendingPathComponent(name))
 }
}
