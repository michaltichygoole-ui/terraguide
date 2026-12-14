export type Coord = [number,number]
export type View = {lon:number;lat:number;radius:number}
export const rad = Math.PI/180
export const world=40075016.686
export function clamp(n:number,min:number,max:number){return Math.max(min,Math.min(max,n))}
export function wrap(lon:number){return ((lon+180)%360+360)%360-180}
export function merc(lon:number,lat:number):Coord{
 return [lon/360+.5,.5-Math.asinh(Math.tan(clamp(lat,-85.051128,85.051128)*rad))/(2*Math.PI)]
}
export function inv(x:number,y:number):Coord{
 return [wrap(x*360-180),Math.atan(Math.sinh(Math.PI*(1-2*clamp(y,0,1))))/rad]
}
export function distance(a:Omit<View,'radius'>,b:Omit<View,'radius'>){
 const h=Math.sin((a.lat-b.lat)*rad/2)**2+Math.cos(a.lat*rad)*Math.cos(b.lat*rad)*Math.sin((a.lon-b.lon)*rad/2)**2
 return 12742017.6*Math.asin(Math.sqrt(Math.min(1,h)))
}
export function boundsView([w,s,e,n]:number[]):View{
 let lon=wrap(w+((e-w+360)%360)/2)
 let lat=(s+n)/2
 return {lon,lat,radius:clamp(distance({lon,lat},{lon:w,lat:n})*1.1,150,100000)}
}
// The viewport span is controlled by one ground radius. px and scale are CSS pixels.
export function projection(v:View,width:number,height:number,pad=0,bottom=0,printing=false){
 const center=merc(v.lon,v.lat)
 const cx=(width+pad)/2,cy=(height-bottom)/2
 const span=printing?Math.min(width,height):Math.min(width-pad,(height-bottom)*1.25)
 const mpp=v.radius*2/span
 const scale=world*Math.cos(v.lat*rad)/mpp
 const x0=center[0]-cx/scale,y0=center[1]-cy/scale
 function project(lon:number,lat:number):Coord{
  let [x,y]=merc(lon,lat)
  return [cx+scale*(x-center[0]-Math.round(x-center[0])),cy+scale*(y-center[1])]
 }
 const unproject=(x:number,y:number)=>inv(x0+x/scale,y0+y/scale)
 return {width,height,pad,bottom,cx,cy,scale,x0,y0,mpp,project,unproject}
}
export type Projection=ReturnType<typeof projection>
export function niceUnit(mpp:number){
 let k=10**Math.floor(Math.log10(110*mpp))
 return [5,2,1].find(n=>n*k<=110*mpp)!*k
}
export class Grid{
 boxes:number[][]=[]
 fits(x:number,y:number,w:number,h:number,put=true){
  if(this.boxes.some(([a,b,c,d])=>a<x+w&&x<c&&b<y+h&&y<d))return false
  if(put)this.boxes.push([x,y,x+w,y+h])
  return true
 }
}
