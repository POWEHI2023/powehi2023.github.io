import {renderer} from './sky.js'
const $=s=>document.querySelector(s)
const hero=$('.hero'), sky=$('#sky'), stars=$('#stars'), surface=$('#surface'), controls=$('.controls')
const quiet=matchMedia('(prefers-reduced-motion: reduce)')
let engine, focused=false, active=true, playing=!quiet.matches, phase=0, last=0, id=0, mobile=false
let x,y,r,dpr,w,h
const init={angle:.26,tilt:.10,scale:1}
const camera={...init}
const pointers=new Map()
let pinch
function skyfield(){
  const c=stars.getContext('2d')
  const dpi=Math.min(2,devicePixelRatio)
  stars.width=w*dpi;stars.height=h*dpi
  c.scale(dpi,dpi)
  let seed=218
  function rand(){seed=(seed*16807)%2147483647;return seed/2147483647}
  function point(u,v,size,intensity){
    const light=rand()>.74?'255,215,174':'218,227,255'
    c.beginPath(); c.arc(u,v,size,0,Math.PI*2)
    c.fillStyle='rgba('+light+','+intensity+')'; c.fill()
    if(size>1.13){
      const z=8*size,t=c.createRadialGradient(u,v,0,u,v,z)
      t.addColorStop(0,'rgba('+light+',.34)');t.addColorStop(1,'rgba('+light+',0)')
      c.fillStyle=t;c.fillRect(u-z,v-z,z*2,z*2)
      c.fillStyle='rgba('+light+',.34)';c.fillRect(u-.36,v-z*.65,.72,z*1.3);c.fillRect(u-z*.56,v-.34,z*1.12,.68)
    }
  }
  for(let i=0;i<w*h/660;i++)point(rand()*w,rand()*h,.24+Math.pow(rand(),6)*.96,.22+rand()*.67)
  for(let i=0;i<w*h/84;i++){
    const u=rand()*w, v=h*.72-u*.28+(rand()+rand()+rand()-1.5)*h*.4
    point(u,v,.22+rand()*.36,.12+rand()*.31)
  }
}
function size(){
 w=hero.clientWidth;h=hero.clientHeight;mobile=w<780
 x=w*(focused?.5:mobile?.51:.722); y=h*(focused?.50:mobile?.295:.494)
 r=focused?Math.min(w*.205,h*.248):mobile?Math.min(w*.216,h*.124):Math.min(w*.129,h*.208)
 dpr=engine?.gpu?Math.min(1.85,devicePixelRatio,Math.sqrt(2200000/(w*h))):Math.min(1,Math.sqrt(220000/(w*h)))
 sky.width=Math.round(w*dpr);sky.height=Math.round(h*dpr)
 skyfield();paint()
}
function paint(){
 if(!engine || !active)return
 const view={x:x*dpr,y:y*dpr,r:r*dpr*camera.scale,angle:camera.angle,tilt:camera.tilt,phase, full:focused||mobile?1:0}
 engine.draw(view)
 hero.classList.add('ready')
}
function animate(t){
 id=0
 if(!active||!playing||document.hidden||!engine)return
 if(t-last>=(engine.gpu?1000/47:1000/23)){
  phase+=Math.min(80,t-last)*.000067;last=t;paint()
 }
 start()
}
function start(){
 if(active && playing && !document.hidden && !id && engine)id=requestAnimationFrame(animate)
}
function label(btn,s){btn.title=s;btn.setAttribute('aria-label',s)}
function motion(on){
 playing=on;hero.classList.toggle('paused',!playing)
 label($('#motion'),playing?'Pause animation':'Play animation')
 if(playing)start()
}
function sync(){
 $('#degrees').textContent=Math.round(camera.tilt*180/Math.PI)+'°'
 $('#tilt').value=camera.tilt;$('#zoom').value=camera.scale
 $('#factor').textContent=camera.scale.toFixed(2)+'×'
 stars.style.transform='scale(1.06) rotate('+((camera.angle-.26)*.046)+'rad) translateY('+((camera.tilt-.1)*-7)+'px)'
 paint()
}
function reset(){Object.assign(camera,init);sync()}
function focusMode(open){
 focused=open
 document.body.classList.toggle('focus-mode',open)
 for(let item of document.querySelectorAll('header,.intro,.scrollcue,main > section:not(.hero),footer'))item.inert=open
 $('#settings').hidden=!open
 label($('#expand'),open?'Exit full view':'Expand black hole')
 $('#expand').setAttribute('aria-pressed',String(open))
 if(open)window.scrollTo({top:0,behavior:'instant'})
 size();sync()
 $('#expand').focus({preventScroll:true})
}
$('#motion').onclick=()=>motion(!playing)
$('#reset').onclick=reset
$('#expand').onclick=()=>focusMode(!focused)
$('#tilt').oninput=e=>{camera.tilt=+e.target.value;sync()}
$('#zoom').oninput=e=>{camera.scale=+e.target.value;sync()}
const distance=()=>{let [a,b]=[...pointers.values()];return Math.hypot(a.x-b.x,a.y-b.y)}
function zoom(f){camera.scale=clamp(camera.scale*f,.62,1.58);sync()}
function clamp(v,a,b){return Math.max(a,Math.min(v,b))}
function turn(dx,dy){
 camera.angle=clamp(camera.angle+dx,-1.24,1.24)
 camera.tilt=clamp(camera.tilt+dy,.026,1.39)
 sync()
}
surface.onpointerdown=e=>{
 if(e.button!==0)return
 surface.setPointerCapture(e.pointerId)
 pointers.set(e.pointerId,{x:e.clientX,y:e.clientY})
 if(pointers.size===2)pinch=distance()
 surface.classList.add('grabbing')
}
surface.onpointermove=e=>{
 const old=pointers.get(e.pointerId)
 if(!old)return
 pointers.set(e.pointerId,{x:e.clientX,y:e.clientY})
 if(pointers.size===2){const next=distance();if(pinch)zoom(next/pinch);pinch=next}
 else turn((e.clientX-old.x)*.004,(e.clientY-old.y)*.004)
}
surface.onlostpointercapture=e=>{pointers.delete(e.pointerId);if(!pointers.size)surface.classList.remove('grabbing')}
surface.addEventListener('wheel',e=>{if(focused&&!e.ctrlKey){e.preventDefault();zoom(Math.exp(-e.deltaY*.001))}},{passive:false})
surface.onkeydown=e=>{
 const key=e.key
 const actions={ArrowRight:()=>turn(.07,0),ArrowLeft:()=>turn(-.07,0),ArrowDown:()=>turn(0,.06),ArrowUp:()=>turn(0,-.06),'+':()=>zoom(1.1),'-':()=>zoom(.91),Home:reset,' ':()=>motion(!playing),Enter:()=>focusMode(!focused)}
 if(Object.hasOwn(actions,key)){e.preventDefault();actions[key]()}
}
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&focused)focusMode(false)})
new ResizeObserver(size).observe(hero)
new IntersectionObserver(([e])=>{active=e.isIntersecting;if(active){paint();start()}}).observe(hero)
document.addEventListener('visibilitychange',start)
quiet.addEventListener('change',e=>motion(!e.matches))
motion(playing);size()
async function initialize(){
 const grain=new Image()
 grain.src=new URL('plasma.webp',import.meta.url)
 await grain.decode()
 engine=renderer(sky,grain)
 size();sync();start()
}
sky.addEventListener('webglcontextlost',e=>{e.preventDefault();engine=null;hero.classList.remove('ready')})
sky.addEventListener('webglcontextrestored',initialize)
initialize().catch(e=>{console.warn(e);controls.hidden=true})

const links=[...document.querySelectorAll('.nav a')]
function scroll(){
 if(focused)return
 let selected=links[0]
 for(const link of links){
  if($(link.hash)?.getBoundingClientRect().top<innerHeight*.4)selected=link
 }
 links.forEach(link=>link.classList.toggle('selected',link===selected))
 if(!quiet.matches)$('#scene').style.transform='translateY('+Math.min(scrollY*.19,160)+'px)'
}
document.addEventListener('scroll',scroll,{passive:true});scroll()
const reveal=new IntersectionObserver(entries=>{for(let el of entries)if(el.isIntersecting){el.target.classList.add('seen');reveal.unobserve(el.target)}},{threshold:.04})
if(!quiet.matches)document.querySelectorAll('.row,.project').forEach(el=>{el.classList.add('reveal');reveal.observe(el)})

