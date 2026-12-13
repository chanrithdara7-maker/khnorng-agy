/* The flight model is independent from rendering. All clocks use seconds.
   The gate route follows a local right / up frame along the sculpted ridge.
   Free flight integrates the player's heading, pitch, speed and altitude. */
import {V,PI,clamp,mix,max,min,cos,sin,abs,ease,band,pos,height,travel,heading,route} from '../src/path.js';
const up=V(0,1,0);
const damp=(x,goal,k,dt)=>mix(x,goal,1-Math.exp(-k*dt));
export const GOAL=12;
export const layout=[
 // parameter, cross-track position, altitude, radius (metres)
 [2.98, 0,0,3.6], [4.07,-3.6,1.25,3.35], [5.13,-3.3,-2.55,3.1],
 [6.16, 2.54,-1.45,2.99], [7.34, 2.7,1.72,2.8], [8.47,-2.58,.74,2.86],
 [9.66, -.77,2.84,2.85], [10.78,3.68,1.22,2.79], [11.97,3.75,-2.23,2.79],
 [13.1,-1.4,-2.22,2.7], [14.28,-4.26,1.63,2.7], [15.41,.3,3.06,2.65],
 [16.56, 3.12,-.68,2.64], [17.77,-2.45,.82,2.59], [18.94,-1.9,3.03,2.6],
 [20.13,2.3,.36,2.57], [21.29,1.82,2.79,2.56], [22.46,-3.68,.08,2.56],
 [23.61,-1.97,-2.77,2.51], [24.72,3.79,-.14,2.52], [25.87,1.62,2.94,2.46],
 [26.96,-2.73,-.62,2.7],
];
export const TOTAL=layout.length;
export const LIMITX=6.4,LIMITY=4.8;
const offset=t=>band(1.63,2.55,27.02,28.12,t);
function guide(t){
 let p=pos(t);
 // Extra clearance accounts for the radius of the gates on the valley passes.
 p.y+=offset(t)*(1+3.05*band(5.33,6.85,9.75,11.26,t)+3.03*band(15.92,17,21.12,22.42,t));
 return p;
}
export function basis(t){
 const center=guide(t);
 const dir=guide(min(28.24,t+.20)).sub(guide(max(1.46,t-.20)));
 if(dir.lengthSq()<.0001||t<1.67||t>28.12){
   let h=heading(travel(t));dir.set(sin(h),0,-cos(h))
 }
 dir.normalize();
 const r=dir.clone().cross(up).normalize();
 const u=r.clone().cross(dir).normalize();
 return {center,dir,r,u}
}
function shifted(b,x,y,t){
 let p=b.center.clone().addScaledVector(b.r,x).addScaledVector(b.u,y);
 if(t>1.93&&t<27.95)p.y=max(p.y,height(p.x,-p.z)+1.26);
 return p
}
export function makeGates(){
 return layout.map(([t,x,y,radius],index)=>{
   const b=basis(t);
   let center=shifted(b,x,y,t);
   return {t,x,y,radius,index,center,dir:b.dir,r:b.r,u:b.u,state:0,hitAt:-Infinity}
 })
}
export function stars(count){
 return count>=TOTAL?3:count>=17?2:count>=GOAL?1:0
}
export class Flight{
 constructor(free=false){
   this.free=free;
   this.gates=makeGates();
   this.n=0;this.collected=0;this.chain=0;this.longest=0;this.perfect=0;this.tricks=0;this.score=0;
   this.x=this.y=this.vx=this.vy=0;
   this.elapsed=0;this.t=.98;this.airtime=0;
   this.rollTime=9;this.rollSide=1;this.rollAngle=0;this.rollCount=0;
   this.flash=0;this.boost=0;
   this.complete=false;this.world=pos(this.t);this.track=basis(this.t);
   this.speed=0;this.distance=0;this.events=[];
   this.azimuth=heading(0);this.pitch=0;this.turn=0;
   this.edge=false;this.bestHeight=0;this.steerL=0;this.steerV=0;
   this.freeSpeed=26;
 }
 get next(){return this.gates[this.n]}
 get combo(){return min(5,1+Math.floor(max(0,this.chain-1)/3))}
 get recharge(){return clamp(this.rollTime/1.25)}
 get flying(){return this.t>1.875&&(this.t<27.19||this.free)&&!this.complete}
 spin(side){
  if(!this.flying||this.recharge<1)return false;
  this.rollTime=0;this.rollSide=side===0?-this.rollSide:Math.sign(side);
  this.boost=1;this.rollCount++;
  this.events.push({type:'spin'});
  return true
 }
 advance(dt,input){
  // Substep so that one slow display refresh can never skip the scoring plane.
  let remaining=dt;
  while(remaining>1e-7&&!this.complete){
   const h=min(remaining,1/100);this.step(h,input);remaining-=h
  }
 }
 step(dt,input){
   let last=this.world;
   this.elapsed+=dt;
   this.rollTime+=dt;
   this.rollAngle=this.rollSide*ease(.02,.77,this.rollTime)*PI*2;
   this.boost=1-ease(.16,.96,this.rollTime);
   this.flash=max(0,this.flash-dt*1.85);
   const kx=clamp(input.x||0,-1,1),ky=clamp(input.y||0,-1,1);
   let pre=this.t;
   if(this.free&&this.t>=2.46)this.roam(dt,kx,ky,!!input.slow);
   else {
    let rate=mix(1.09,.58,ease(1.52,2.36,this.t))+.43*ease(27,28.27,this.t);
    if(!this.free)rate*=1+.265*this.boost+.027*(this.combo-1);
    this.t=min(this.free?2.46:30,this.t+dt*rate);
    const t=this.t;
    let weight=offset(t);
    const horizontal=typeof input.targetX==='number'?clamp((input.targetX-this.x)*.66,-1,1):kx;
    const vertical=typeof input.targetY==='number'?clamp((input.targetY-this.y)*.68,-1,1):ky;
    this.vx=damp(this.vx,horizontal*7.88,abs(horizontal)>.03?10:16,dt);
    this.vy=damp(this.vy,vertical*6.49,abs(vertical)>.03?10:16,dt);
    this.x=clamp(this.x+this.vx*dt*weight,-LIMITX,LIMITX);
    this.y=clamp(this.y+this.vy*dt*weight,-LIMITY,LIMITY);
    this.steerL=damp(this.steerL,this.vx/7.88*weight,9,dt);
    this.steerV=damp(this.steerV,this.vy/6.49*weight,8,dt);
    this.track=basis(t);
    this.world=shifted(this.track,this.x*weight,this.y*weight,t);
    if(this.free&&t===2.46){
       this.azimuth=Math.atan2(this.track.dir.x,-this.track.dir.z);
       this.pitch=Math.asin(this.track.dir.y);this.freeSpeed=24;
    }
    if(!this.free&&this.next&&t>=this.next.t){
     const gate=this.next;
     const f=clamp((gate.t-pre)/(t-pre));
     // Compare the player's interpolated centre with the actual 3D gate.
     const delta=last.clone().lerp(this.world,f).sub(gate.center);
     const error=Math.hypot(delta.dot(gate.r),delta.dot(gate.u));
     this.resolve(gate,error);
    }
    if(!this.free&&t>=28.35){
     this.courseDone=true;
     this.events.push({type:'course_complete',won:this.collected>=GOAL});
     this.enterFreeExplore();
     return
    }
   }
   const d=last.distanceTo(this.world);
   this.distance+=d;this.speed=damp(this.speed,d/dt,5,dt);
   if(this.t>1.59)this.airtime+=dt;
   if(pre<1.55&&this.t>=1.55)this.events.push({type:'launch'});
   if(!this.free&&pre<28.265&&this.t>=28.265)this.events.push({type:'land'})
 }
 enterFreeExplore(){
   // Seamlessly switch into endless 360° open-world flight with zero end-game stop!
   this.free=true;
   this.complete=false;
   this.t=max(this.t,2.5);
   const dir=this.track.dir.clone().normalize();
   this.azimuth=Math.atan2(dir.x,-dir.z);
   this.pitch=max(0.18,Math.asin(clamp(dir.y,-0.6,0.6)));
   this.freeSpeed=max(24,this.speed);
   this.world=this.world.clone();
   this.world.y=max(this.world.y,height(this.world.x,-this.world.z)+6.5);
 }
 teleport(x,s,alt,azimuth=0){
   this.free=true;
   this.complete=false;
   this.t=max(this.t,2.6);
   const y=height(x,s)+alt;
   this.world=V(x,y,-s);
   this.azimuth=azimuth;
   this.pitch=0;
   this.turn=0;
   this.freeSpeed=24;
   const f=V(sin(azimuth),0,-cos(azimuth));
   const r=f.clone().cross(up).normalize();
   const u=r.clone().cross(f).normalize();
   this.track={center:this.world,dir:f,r,u};
 }
 resolve(gate,error){
   gate.hitAt=this.elapsed;
   this.n++;
   if(error>gate.radius){
    this.chain=0;gate.state=-1;
    this.events.push({type:'miss',gate,error});
    return
   }
   gate.state=1;this.chain++;this.longest=max(this.chain,this.longest);this.collected++;
   const center=error<gate.radius*.44;
   const trick=this.rollTime<.85;
   if(trick)this.tricks++;
   if(center)this.perfect++;
   this.flash=1;
   const points=(100+(center?75:0)+(trick?100:0))*this.combo;
   this.score+=points;
   this.events.push({type:'pass',gate,center,trick,points,combo:this.combo,error});
 }
 roam(dt,kx,ky,slow=false){
   // Endless open-world 360° flight across a 3.3-kilometre painted mountain world!
   this.t+=dt*.78;
   this.turn=damp(this.turn,kx*(slow?1.08:1.36),4.8,dt);
   this.azimuth+=this.turn*dt;
   this.pitch=damp(this.pitch,ky*0.86,4.2,dt);
   const p=this.world.clone();
   const radius=Math.hypot(p.x,p.z+412);
   this.edge=radius>1620;
   let inward=0;
   if(this.edge){
    let toCenter=Math.atan2(-p.x,p.z+412);
    let diff=toCenter-this.azimuth;
    let delta=Math.atan2(sin(diff),cos(diff));
    inward=clamp(delta*2.4,-2.6,2.6)*ease(1620,1780,radius);
    this.azimuth+=inward*dt
   }
   const baseSpeed=slow?12:27;
   let desired=baseSpeed+this.boost*(slow?14:21)-(slow?4:10)*sin(this.pitch);
   this.freeSpeed=damp(this.freeSpeed,desired,2.8,dt);
   let f=V(sin(this.azimuth)*cos(this.pitch),sin(this.pitch),-cos(this.azimuth)*cos(this.pitch));
   p.addScaledVector(f,this.freeSpeed*dt);
   const ground=height(p.x,-p.z);
   const ahead=height(p.x+f.x*8,-p.z-f.z*8);
   let alt=p.y-ground;
   const canopy=ease(14,72,abs(p.x-route(-p.z)))*6.5;
   const floor=max(ground+2.1,ahead+.18)+canopy;
   if(p.y<floor+4.2)p.y+=dt*max(0,floor+4.2-p.y)*2.4;
   p.y=clamp(p.y,floor,max(480,floor+28));
   if(alt<3.5&&this.pitch<0)this.pitch*=Math.exp(-dt*5);
   this.bestHeight=max(this.bestHeight,p.y-ground);
   this.steerL=damp(this.steerL,clamp((this.turn+inward)/1.6,-1,1),6.2,dt);
   this.steerV=damp(this.steerV,ky,6.2,dt);
   this.world=p;
   this.track={center:p,dir:f,r:f.clone().cross(up).normalize(),u:V()};
   this.track.u.crossVectors(this.track.r,f).normalize();
 }
}
