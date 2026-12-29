import * as T from 'three'

type Piece='jacket'|'arm'|'leg'|'boot'|'glove'
const ink='#14151a',graphite='#24262e',ivory='#eee8dc',red='#c60e23'

// The UV seam is down the back. The chest faces u=.5, outside limbs u=.75.
// Draw each pattern once and share it between left and right via mirrored UVs.
function pattern(piece:Piece){
  const canvas=document.createElement('canvas')
  canvas.width=piece==='jacket'?1024:512
  canvas.height=piece==='boot'||piece==='glove'?256:768
  const c=canvas.getContext('2d')!
  c.scale(canvas.width/1024,canvas.height/768)
  function paint(color:string,path:string){
    c.fillStyle=color
    c.fill(new Path2D(path))
  }
  function line(color:string,width:number,path:string){
    c.strokeStyle=color
    c.lineWidth=width
    c.stroke(new Path2D(path))
  }
  function seam(path:string){
    line('#090a0d88',7,path)
    c.setLineDash([5,3])
    line('#e2ded580',1.6,path)
    c.setLineDash([])
  }
  function badge(x:number,y:number,size:number){
    c.save()
    c.translate(x,y)
    c.scale(size,size)
    const edge='M-66 -32H66L58 32H-74Z'
    paint(ink,edge)
    line('#d5cfc3',5,edge)
    seam(edge)
    paint(ivory,'M-49 -18H-27L-21 5L-5 -18H19L-12 18H-37Z')
    paint(red,'M13 -18H34L39 -10L51 -18H65L46 0L55 18H32L28 10L17 18H-3L19 0Z')
    for(let i=-28;i<32;i+=3)line('#ffffff25',1.2,'M-62 '+i+'h118')
    c.restore()
  }
  c.fillStyle=ink
  c.fillRect(0,0,1024,768)
  if(piece==='jacket'){
    for(const flip of [false,true]){
      c.save()
      if(flip){c.translate(1024,0);c.scale(-1,1)}
      paint(graphite,'M0 0H512V364Q387 354 341 267L282 182L170 236L120 298L0 340Z')
      paint('#303239','M275 159L314 381L289 661H224L204 412Z')
      paint(ivory,'M151 72H442L389 151L308 250L214 210Z')
      paint(red,'M154 95L210 143L310 194L359 159L321 256L283 308L297 233L206 193Z')
      paint(red,'M353 248L321 349L309 489L276 594L289 439L300 333Z')
      paint(red,'M164 255L195 314L204 502L241 588L172 510Z')
      seam('M0 284Q164 276 209 176M0 301Q173 289 215 182M286 665L310 402L334 311Q392 366 512 371M374 45L415 103L322 252')
      for(let i=0;i<7;i++)line('#66697466',2,'M199 '+(390+i*14)+'l79 -12')
      c.restore()
    }
    paint('#101115','M494 0H530V768H494Z')
    seam('M493 55V728M531 55V728M0 576H1024M0 623H1024')
    c.setLineDash([2,2]);line('#8a8985',5,'M512 83V727');c.setLineDash([])
    paint(graphite,'M0 581H1024V616H0Z')
    paint(red,'M730 582L769 582L751 616H710Z')
    badge(613,253,.83)
    badge(504,600,.63)
    // A small stitched back yoke centered across the UV seam.
    badge(0,195,1.18);badge(1024,195,1.18)
  }else if(piece==='arm'){
    paint(graphite,'M118 0H573L459 479L535 720H291Z')
    paint(ivory,'M445 0H1090V359L926 457L987 666L672 694L534 543L615 365L536 248Z')
    paint(red,'M385 31L862 5L1100 76V137L722 79L468 120ZM583 336L792 432L858 493L781 483L921 613L678 517L713 467L569 407Z')
    paint(ink,'M0 667L1024 640V768H0Z')
    seam('M455 116Q644 283 601 364L531 525L650 669M0 112L420 118L718 82L1024 136M0 675L1024 648M0 709L1024 682')
    for(let i=0;i<11;i++)line('#06070b4d',3,'M316 '+(352+i*11)+'l238 -11')
    badge(757,224,1.39)
    line(ink,6,'M674 288L831 288')
    line(red,6,'M678 299L760 299')
  }else if(piece==='leg'){
    paint(graphite,'M310 0H783L756 327L854 586L766 768H314L373 542Z')
    paint(ink,'M381 0H719L648 287L705 330L665 574L424 727Z')
    paint(red,'M730 4H797L744 135L681 203L725 94ZM788 141L755 238L795 300L727 371L688 366L731 305L696 238ZM684 409L795 488L758 679L729 509L677 468Z')
    paint('#24252b','M367 352L492 302L632 326L673 438L589 516L425 489L350 434Z')
    seam('M361 351L493 299L635 324L676 440L589 516L423 490L347 435ZM654 0L602 233L629 319M800 30L808 274L845 343L792 654M293 0L278 263L346 506L297 714')
    for(let i=0;i<10;i++)line('#090a0d80',4,'M0 '+(335+i*13)+'h224M878 '+(335+i*13)+'h146')
    paint(ink,'M0 702H1024V768H0Z')
    seam('M0 711H1024')
  }else if(piece==='boot'){
    c.fillStyle=ivory;c.fillRect(0,0,1024,768)
    paint(red,'M0 81H1024V162H0ZM490 746L863 259L929 287L708 635L593 746ZM0 459L209 584L176 609L0 534ZM921 564H1024V722H904Z')
    paint(graphite,'M0 0H1024V71H0ZM422 40H602L562 451L447 480Z')
    seam('M0 197H1024M600 202Q668 370 654 479L829 573M0 650H1024')
    badge(766,202,1.3)
    for(let i=0;i<7;i++){
      line('#827d73',13,'M424 '+(141+i*46)+'l183 19')
      line(ivory,9,'M424 '+(139+i*46)+'l183 19')
    }
  }else if(piece==='glove'){
    paint(graphite,'M0 0H1024V768H0Z')
    paint(ivory,'M550 0H946V531L640 677Z')
    paint(red,'M556 73H990L971 159L613 217ZM659 606L888 438L965 513L763 673Z')
    seam('M0 193H1024M650 616L915 412')
    badge(763,323,1.62)
  }

  // A low-contrast twill visible at the cuffs and an irregular, fine nap.
  const texels=c.getImageData(0,0,canvas.width,canvas.height)
  let seed=713
  for(let i=0;i<texels.data.length;i+=4){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0
    const weave=((i/4+Math.floor(i/4/canvas.width)*2)%5)<2
    const grain=(seed/4294967296-.5)*10+(weave?3:-2)
    for(let j=0;j<3;j++)texels.data[i+j]+=grain
  }
  c.putImageData(texels,0,0)
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  map.wrapS=T.RepeatWrapping
  map.anisotropy=4
  return map
}

export function racingFabric(){
  const maps=new Map<Piece,T.Texture>()
  function material(piece:Piece){
    // Geometry and animation can also run without DOM canvas support.
    const map=typeof Path2D==='undefined'?null:pattern(piece)
    if(map)maps.set(piece,map)
    const leather=piece==='boot'||piece==='glove'
    return new T.MeshPhysicalMaterial({
      map,vertexColors:true,roughness:leather ? .55 : .86,sheen:leather ? .08 : .23,
      sheenColor:0x878893,sheenRoughness:.83,bumpMap:map,bumpScale:.00065
    })
  }
  return {
    jacket:material('jacket'),arm:material('arm'),leg:material('leg'),
    boot:material('boot'),glove:material('glove'),
    dispose(){for(const map of maps.values())map.dispose()}
  }
}
