const box=document.querySelector('.experiment')
const plot=document.getElementById('plot')
const val=document.getElementById('value')
const bar=(name,n,max,details)=>'<div class="barline"><div>'+name+'<b>'+details+'</b></div><div class="track"><div style="width:'+100*n/max+'%"></div></div></div>'
function calculate(){
 const [a,b]=Array.from(box.querySelectorAll('input[type=range]'),(el,i)=>{
   document.getElementById('v'+i).value=el.value
   return Number(el.value)
 })
 switch(Number(box.dataset.index)){
 case 0:{
   const p=b/100,tokens=(1-p**(a+1))/(1-p), cost=1.18+.12*a
   const next=(tokens+p**(a+1))/(cost+.12)
   plot.innerHTML=bar('Expected output',tokens,a+1,tokens.toFixed(2)+' tokens')+bar('Round cost',cost,a+1,cost.toFixed(2)+' steps')
   val.textContent='Estimated speedup of '+(tokens/cost).toFixed(2)+'×. One more proposal would '+(next>tokens/cost?'raise':'lower')+' it to '+next.toFixed(2)+'×.'
   break
 }
 case 1:{
   const hot=Math.round(a*b/100), cold=a-hot,total=a/4,staged=(a+cold)/4
   plot.innerHTML=bar('Stage then forward',staged,2*total,staged+' KiB')+bar('Direct delivery',total,2*total,total+' KiB')
   val.textContent=hot+' hot rows use D2D. Delivering '+cold+' cold rows over H2RD saves '+cold/4+' KiB of logical transfers.'
   break
 }
 case 2:{
   let cache=[],hits=0
   const keys='ABACBDACAB'
   plot.innerHTML='<div class="trace">'+Array.from(keys,k=>{
     const hit=cache.includes(k); if(hit)hits++
     cache=[k,...cache.filter(x=>x!==k)].slice(0,a)
     return '<span class="'+(hit?'hit':'')+'">'+k+'<small>'+(hit?'hit':'miss')+'</small></span>'
   }).join('')+'</div>'
   val.textContent=hits+' cache hits. '+(keys.length-hits)+' index reads and 10 data reads make '+(20-hits)+' block reads.'
   break
 }
 case 3:{
   const docs=['Allocating HBM','Local staging','Table layout','Transfer batching','H2RD destination','Host buffers']
   const order=document.getElementById('rerank').checked?[4,1,5,0,3,2]:[0,1,2,3,4,5]
   const picked=order.filter(i=>i<a).slice(0,2)
   plot.innerHTML='<small>Final context</small>'+picked.map((n,i)=>'<div class="passage '+(n===4?'hit':'')+'">'+(i+1)+' · '+docs[n]+'</div>').join('')
   val.textContent=a<5?'Retrieval missed the supporting passage. Try at least five candidates.':picked.includes(4)?'The evidence is now in the agent’s context.':'The retriever found the evidence, but the context cutoff dropped it.'
 }
 }
}
box.addEventListener('input',calculate);calculate()

