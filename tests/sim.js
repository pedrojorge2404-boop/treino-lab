// Run: node tests/sim.js   Synthetic accounts: how often the models are wrong, and how often the 95% range holds the true value.
const TL=require('../js/model.js');
let s=1;const rnd=()=>{s=(s+0x6D2B79F5)>>>0;let t=s;t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return((t^(t>>>14))>>>0)/4294967296};
const g=()=>Math.sqrt(-2*Math.log(rnd()||1e-9))*Math.cos(2*Math.PI*rnd());
const now=Date.UTC(2026,11,20,12),DAY=864e5;
function acct({n=6,sess=10,every=7,rate=0,noise=.04,shared=.015,start=100}){const W=[];for(let i=0;i<sess;i++){const d=(sess-1-i)*every+1,m=(i*every)/30,day=1+shared*g();
 W.push({id:'w'+i,title:'A',start_time:new Date(now-d*DAY).toISOString(),end_time:new Date(now-d*DAY+36e5).toISOString(),exercises:Array.from({length:n},(_,k)=>{const st=start*Math.pow(1+rate,m)*day*(1+noise*g());const w=Math.round(st/(1+8/30)/2.5)*2.5;return{index:k,title:'Lift '+k,exercise_template_id:'e'+k,sets:[0,1,2].map(j=>({index:j,type:'normal',weight_kg:w,reps:Math.max(1,Math.round(30*(st/w-1)-(j*0.5)-rnd()*0.6)),rpe:null}))}})})}
 return W}
const cnt=(o,k)=>o[k]=(o[k]||0)+1;
function run(TL,opt,N=600){s=12345;const L={},O={};let cov=0,cn=0;for(let i=0;i<N;i++){const M=TL.build(TL.normalise(acct(opt),{},now));M.exercises.forEach(e=>cnt(L,e.A.status));const o=TL.overall(M);cnt(O,o.verdict);if(o.lo!=null){cn++;const tr=(Math.pow(1+opt.rate,1)-1)*100;if(o.lo<=tr&&o.hi>=tr)cov++}}
 const p=(x,t)=>Object.fromEntries(Object.entries(x).map(([k,v])=>[k,+(v/t*100).toFixed(1)]));return{lift:p(L,N*(opt.n||6)),overall:p(O,N),cover:+(cov/cn*100).toFixed(1)}}
for(const opt of [{rate:0},{rate:0,sess:20,every:3.5},{rate:.01},{rate:.01,sess:20,every:3.5},{rate:.02},{rate:.04},{rate:-.03},{rate:0,noise:.06,shared:.03},{rate:0,shared:.04,noise:.03},{rate:.02,sess:20,every:3.5},{rate:0,sess:5,every:7}]){opt.n=6;console.log(JSON.stringify(opt));console.log(' ',JSON.stringify(run(TL,opt)))}
