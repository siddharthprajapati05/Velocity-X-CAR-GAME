import { bridge, forkAt, forks, manhattan, span, tunnels } from './route.ts'
import { box, drum, lit, metal, pi, pos, solid, type District, type Sign } from './kit.ts'

const iron=0x32414b,cement=0xa1998e,white=0xf9ead5
export const waterfront=(m:number)=>m>=2280 && m<3500 || m>=4530 && m<4960
export const underground=(m:number)=>tunnels.some(([a,z])=>m>=a && m<z)
export const crossing=(m:number)=>m%120===60 && !underground(m) && forkAt(m)===undefined && !waterfront(m)
export function streets(b:District,start:number,end:number,sign:Sign){
  const {put,beam,lod}=b
  for(let m=start;m<end;m+=4){
    const c=m+2,a=forkAt(c),tunnel=underground(c)
    lod(410)
    for(const s of [-1,1]){
      const quay=s===1 && waterfront(c)
      // Continuous kerbs, an expansion joint between slabs and an open cross street.
      const block=c%120
      const open=([54,58,62,66].includes(block)&&crossing(c-block+60))
      if(!open)put(c,s*16.4,0,9.6,.32,4.95,0x918d86)
      if(!tunnel && !open && !quay){
        put(c,s*11.72,.11,.31,.25,4.72,0xbdb4a4)
        lod(140)
        put(c,s*16.5,.161,9,.006,.034,0x615f5c)
      }
      lod(385)
      if(quay || (!tunnel && !open && a===undefined && (m%120>=84 || m%120<20))){
        put(c,11.57*s,.39,.46,.79,4.62,cement)
        put(c,11.57*s,.82,.27,.13,4.62,iron)
        put(c,11.32*s,.6,.045,.11,.23,0xffb036,lit)
      }
      if(tunnel) {
        put(c,s*11.95,3.9,1.1,8,4.04,0x726f68)
        put(c,s*11.35,1.35,.14,.44,4.03,0xff913e,lit)
        put(c,s*11.31,3,.13,.067,4.02,0x88cbfd,lit)
        put(c,s*10.82,6.7,2.1,.32,4.05,iron,solid,box,0,0,s*.78)
        if(m%12===0){
          put(c,s*6,7.26,.53,.15,3.65,0xffebbd,lit)
          put(c,s*11.29,2.6,.16,4.9,.22,iron)
        }
      }
      if(quay){
        put(c,s*19.5,.75,.1,1.2,.1,iron,metal)
        put(c,s*19.5,1.33,.1,.1,4.94,iron,metal)
        put(c,s*19.5,.75,.08,.08,4.94,iron)
      }
    }
    if(tunnel)put(c,0,7.9,24,.94,4.05,0x34343a)
    if(m%120===60 && crossing(m)){
      lod(200)
      for(let i=-10;i<=10;i++)put(m,i,.011,.58,.014,4.5,0xbab9b2)
      for(const s of [-1,1]){
        put(m+4*s,0,.01,22,.014,.28,white)
        put(m+10,s*12.5,3.5,.19,7,.19,iron,metal,drum)
        put(m+10,s*8.5,6.77,8.1,.14,.15,iron)
        for(const x of [5,9]){
          put(m+10,s*x,6.15,.49,1.28,.48,0xec9f29)
          put(m+9.75,s*x,6.15,.41,1.19,.05,iron)
          for(let j=-1;j<=1;j++)put(m+9.7,s*x,6.15+.37*j,.28,.08,.28,j===-1?0x18ff9b:0x272321,lit,drum,0,pi/2)
        }
        sign(b,s===1?6:7,m+9.84,s*12.5,4.7,3.1,.58)
      }
    }
    if(m%40===12 && !tunnel && (a===undefined || m%80!==12)){
      lod(235)
      const s=m%80===12?1:-1
      put(m,13*s,4.61,.16,9,.16,iron,metal,drum)
      beam(pos(m,13*s,9),pos(m,10*s,9.8),.13,.13,iron)
      put(m,9.8*s,9.83,1.24,.18,.42,iron)
      put(m,9.8*s,9.72,1.1,.06,.36,0xffe1a6,lit)
    }
    if(m%80===16 && !a){
      lod(120)
      const x=m%160===16?-4.8:2.6
      put(m,x,.008,.84,.019,.84,0x393532,metal,drum)
      put(m,x,.018,.76,.009,.76,0x5d584f,metal,drum)
      for(let j=-2;j<=2;j++)put(m,x+j*.115,.024,.04,.005,.53,iron)
      for(let j=0;j<7;j++)beam(pos(m+j*.47,-8+Math.sin(j*4+m)*.32,.015),pos(m+(j+1)*.47,-8+Math.sin((j+1)*4+m)*.32,.015),.034,.02,0x191816)
    }
    for(const bend of manhattan.bends)if(m>=bend.start-16 && m<bend.start+bend.size && m%16===0){
      const x=-bend.turn*12
      lod(235)
      put(m,x,1.08,.11,2,.11,iron)
      put(m,x,2.1,2.5,1,.11,iron)
      sign(b,bend.turn>0?9:10,m-.065,x,2.1,2.4,.94)
    }
  }
  if(!start){
    lod(320)
    for(let i=-11;i<11;i++)for(let j=0;j<2;j++)put(j-.5,i+.5,.012,1,.01,1,(i+j)%2?white:0x171820)
    for(const s of [-1,1])put(0,s*12.35,4.35,.65,8.7,.65,iron,metal)
    put(0,0,7.65,25.6,2.25,.68,iron)
    sign(b,8,-.36,0,7.65,23,2.02)
  }
  tunnels.forEach(([a,z],i)=>{
    for(const m of [a,z])if(m>=start && m<end){
      lod(420)
      put(m,0,9.6,33,4.35,4,cement)
      for(const s of [-1,1]){
        put(m,s*14,3.8,5,7.6,4,cement)
        put(m-2.1,s*6,8.36,2,.13,.2,0x42ffa9,lit)
      }
      if(m===a)sign(b,12+i,m-2.06,0,10,16,2.1)
    }
  })
  forks.forEach((a,i)=>{
    const color=[0x627986,0xad7053,0x53746e][i]
    if(a-68>=start && a-68<end){
      lod(410)
      for(const s of [-1,1]){
        put(a-68,12.5*s,4.6,.32,9.2,.32,iron,metal)
        sign(b,s>0?0:1,a-68.28,5.65*s,7.3,10.9,2)
      }
      put(a-68,0,7.38,25,.32,.44,iron)
      put(a-68,0,8.23,25,.19,.44,iron)
    }
    const station=(d:number,x:number,h=0)=>pos(a+d,x+bridge(d).shift,bridge(d).base+h)
    for(let d=Math.max(0,start-a);d<Math.min(end-a,span);d+=2){
      const c=d+1,m=a+c
      const p=bridge(d),q=bridge(d+2),mid=bridge(c)
      const yaw=Math.atan2(q.shift-p.shift,2)
      const grade=-Math.atan2(q.base-p.base,2)
      lod(490)
      put(m,mid.shift+5.8,mid.base-.57,11.61,1.08,2.12,color,solid,box,0,grade)
      for(const side of [-1,1]){
        const x=5.8+side*5.62
        const rail=mid.base+.49
        if(c>10 && c<590){
          put(m,x+mid.shift,rail,.36,1,2.13,cement,solid,box,yaw,grade)
          put(m,x+mid.shift,rail+.54,.3,.1,2.14,color,metal,box,yaw,grade)
          put(m,side===1?-.15:-11.43,.44,.3,.89,2.02,cement)
        }
        if(c%8===1) {
          put(m,x+mid.shift,rail+.63,.26,.12,.63,0xffba59,lit)
          if(c>130 && c<470)put(m,-5.8+side*5.62,.92,.15,.09,6.6,0xfbba79,lit)
        }
      }
      if(d>=298 && d<330){
        const h=mid.ramp
        put(m,-5.8,12+h/2-.055,11.55,h,2.01,iron)
      }
      if(d===286){
        sign(b,14,a+285.8,-5.8,17.9,8,1.2)
        put(a+286,-5.8,18,11.5,.25,.29,iron)
        for(const s of [-1,1])put(a+286,-5.8+s*5.55,15,.16,6,.16,iron)
      }
      if(d%44===0 && p.base>1.5 && (d<=174 || d>=430)){
        put(a+d,5.8,(p.base-1.1)/2,2.2,p.base-1.1,2.5,cement)
        put(a+d,5.8,p.base-1.4,10,.97,2.7,cement)
      }
      if(d===220 || d===380){
        for(const s of [-1,1]){
          const x=-5.8+s*7.55
          put(a+d,x,25,2.25,50,4,color)
          put(a+d,x,4.6,2.8,9.2,5,cement)
          put(a+d,x,50.33,1.1,.68,1.1,0xff7052,lit)
          for(const y of [14,34,46])put(a+d,x,y,2.6,1,4.45,cement)
        }
        for(const y of [10.3,31,45])put(a+d,-5.8,y,17,2.1,3.8,color)
        for(const s of [-1,1])beam(pos(a+d,-5.8+s*7.5,32),pos(a+d,-5.8-s*7.5,44),.87,.87,color)
      }
      if(d>=108 && d<492 && d%4===0){
        const cable=(t:number,s:number)=>{
          const u=Math.abs(t-300)
          const y=u<=80?21+28*(u/80)**2:49-38*((u-80)/112)
          return pos(a+t,-5.8+s*7.55+(s>0?11.6*Math.max(0,(u-80)/112):0),y)
        }
        for(const s of [-1,1]){
          beam(cable(d,s),cable(d+4,s),.4,.4,color,metal,drum)
          if(d%8===0 && d>=188 && d<=412)beam(cable(d,s),station(d,5.8+s*5.75),.1,.1,iron,metal,drum)
          if(d===108 || d===488)put(a+(d===108?108:492),s*13.35,5.5,2,11,3,cement)
        }
      }
    }
  })
}
