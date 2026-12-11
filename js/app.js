// Canteen Restock Advisor: prescriptive analytics engine and screen logic.
// Pipeline: collect -> clean -> describe -> predict -> prescribe -> test options -> act (purchase order)
//   sampleData / CSV / form  = collect
//   clean()                  = clean (fill missing days, fix wrong entries)
//   fit() + project()        = predict (damped-trend exponential smoothing)
//   solve()                  = prescribe (best order within budget and storage)
//   sim()                    = test each option on 2,000 pretend weeks
//   render*()                = show the results on the page

// Label table cells for the phone layout
new MutationObserver(()=>{for(const c of document.querySelectorAll('.stack td:not([data-l])')){let i=0,p=c;while(p=p.previousElementSibling)i+=p.colSpan;c.dataset.l=c.closest('table').rows[0].cells[i]?.textContent||''}}).observe(document,{childList:true,subtree:true})

{
const $=s=>document.querySelector(s);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num=n=>Math.round(n).toLocaleString('en-PH');
const peso=n=>(n<0?'−₱':'₱')+num(Math.abs(n));
const pct=n=>Math.round(n*100)+'%';
const ymd=d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
const pd=s=>{const [y,m,d]=s.split('-').map(Number);return new Date(y,m-1,d)};
const add=(d,n)=>{const x=new Date(d);x.setDate(x.getDate()+n);return x};
const short=d=>d.toLocaleDateString('en-PH',{month:'short',day:'numeric'});
const DEF_ITEMS=[
 {id:'WTR',name:'Bottled water 500 ml',price:20,cost:11,space:1,perish:false,base:70,trend:1,exam:1.3},
 {id:'SOD',name:'Soft drink 290 ml',price:25,cost:15,space:1,perish:false,base:52,trend:.5,exam:1.2},
 {id:'TEA',name:'Iced tea bottle',price:30,cost:18,space:1,perish:false,base:34,trend:1.5,exam:1.2},
 {id:'PAN',name:'Pandesal pack of 10',price:35,cost:22,space:2,perish:true,base:38,trend:0,exam:1.1},
 {id:'ENS',name:'Ensaymada',price:25,cost:14,space:1,perish:true,base:30,trend:-.5,exam:1.15},
 {id:'BAN',name:'Banana, per piece',price:10,cost:5,space:1,perish:true,base:42,trend:.5,exam:1},
 {id:'NDL',name:'Instant noodle cup',price:30,cost:19,space:2,perish:false,base:44,trend:1,exam:1.45},
 {id:'CRK',name:'Crackers pack',price:12,cost:7,space:1,perish:false,base:50,trend:0,exam:1.25}];
const DOW=[.25,1.1,1.05,1.05,1,1.15,.6];
let seed=1;const rnd=()=>(seed=seed*16807%2147483647)/2147483647;
const gauss=()=>Math.sqrt(-2*Math.log(rnd()||1e-9))*Math.cos(2*Math.PI*rnd());
const erf=x=>{const s=Math.sign(x);x=Math.abs(x);const t=1/(1+.3275911*x);return s*(1-((((1.061405429*t-1.453152027)*t+1.421413741)*t-.284496736)*t+.254829592)*t*Math.exp(-x*x))};
const Phi=x=>.5*(1+erf(x/Math.SQRT2));
const invN=p=>{const a=[-39.6968302866538,220.946098424521,-275.928510446969,138.357751867269,-30.6647980661472,2.50662827745924],b=[-54.4760987982241,161.585836858041,-155.698979859887,66.8013118877197,-13.2806815528857],c=[-.00778489400243029,-.322396458041136,-2.40075827716184,-2.54973253934373,4.37466414146497,2.93816398269878],d=[.00778469570904146,.32246712907004,2.445134137143,3.75440866190742];
 if(p<.02425){const q=Math.sqrt(-2*Math.log(p));return(((((c[0]*q+c[1])*q+c[2])*q+c[3])*q+c[4])*q+c[5])/((((d[0]*q+d[1])*q+d[2])*q+d[3])*q+1)}
 if(p>.97575)return -invN(1-p);const q=p-.5,r=q*q;return(((((a[0]*r+a[1])*r+a[2])*r+a[3])*r+a[4])*r+a[5])*q/(((((b[0]*r+b[1])*r+b[2])*r+b[3])*r+b[4])*r+1)};

function sampleData(){seed=7;const today=new Date();today.setHours(0,0,0,0);const start=add(today,-84),rows=[];
 for(let t=0;t<84;t++){const d=add(start,t),exam=t>=56&&t<63;
  for(const it of DEF_ITEMS){const mu=it.base*DOW[d.getDay()]*(1+.004*t*it.trend)*(exam?it.exam:1);rows.push({date:ymd(d),item:it.id,units:Math.max(0,Math.round(mu*Math.exp(.13*gauss())))})}}
 for(let i=0;i<7;i++)rows[Math.floor(rnd()*rows.length)].units=null;
 for(let i=0;i<2;i++){const r=rows[Math.floor(rnd()*rows.length)];if(r.units)r.units*=5}
 return rows}

const store={get(k){try{return JSON.parse(localStorage.getItem(k))}catch(e){return null}},set(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}}};
let ITEMS=store.get('restock.items.v1')||DEF_ITEMS.map(i=>({...i}));
let RAW=store.get('restock.data.v1');let isSample=!RAW;if(!RAW)RAW=sampleData();
let LOG=store.get('restock.log.v1')||[];
let rules=null,plan='rec',C,F,P,prevRec=null;

function clean(raw){
 const ds=[...new Set(raw.map(r=>r.date))].sort();const first=pd(ds[0]),last=pd(ds[ds.length-1]);
 const dates=[];for(let d=first;d<=last;d=add(d,1))dates.push(d);
 const pos=new Map(dates.map((d,i)=>[ymd(d),i]));const series={};let missing=0,outl=0;
 for(const it of ITEMS){const y=dates.map(()=>null);for(const r of raw)if(r.item===it.id&&pos.has(r.date)&&r.units!=null&&isFinite(r.units))y[pos.get(r.date)]=Math.max(0,+r.units);
  const med=[],mad=[];for(let k=0;k<7;k++){const v=y.filter((x,i)=>x!=null&&dates[i].getDay()===k).sort((a,b)=>a-b);const m=v.length?v[v.length>>1]:0;med[k]=m;const dv=v.map(x=>Math.abs(x-m)).sort((a,b)=>a-b);mad[k]=Math.max(1,dv.length?dv[dv.length>>1]:1)}
  series[it.id]=y.map((x,i)=>{const k=dates[i].getDay();if(x==null){missing++;return med[k]}if(x>med[k]+5*mad[k]*1.4826){outl++;return med[k]}return x})}
 return{dates,series,missing,outl,records:raw.length}}

function fit(y,dw){const n=y.length,mean=y.reduce((a,b)=>a+b,0)/n||1,idx=Array(7).fill(0),cnt=Array(7).fill(0);
 y.forEach((v,i)=>{idx[dw[i]]+=v;cnt[dw[i]]++});for(let k=0;k<7;k++)idx[k]=Math.max(.05,cnt[k]?idx[k]/cnt[k]/mean:1);
 const a=.3,b=.05,phi=.9;let L=0,m=Math.min(7,n);for(let i=0;i<m;i++)L+=y[i]/idx[dw[i]];L/=m;let T=0;const err=[];
 for(let i=0;i<n;i++){const f=(L+phi*T)*idx[dw[i]];err.push(y[i]-f);const Ln=a*y[i]/idx[dw[i]]+(1-a)*(L+phi*T);T=b*(Ln-L)+(1-b)*phi*T;L=Ln}
 const e=err.slice(-28);return{L,T,idx,phi,sd:Math.sqrt(e.reduce((s,x)=>s+x*x,0)/e.length)}}
function project(m,dws){let ph=0;const daily=dws.map((k,h)=>{ph+=m.phi**(h+1);return Math.max(0,(m.L+ph*m.T)*m.idx[k])});return{daily,mu:daily.reduce((a,b)=>a+b,0),sd:Math.max(1,m.sd*Math.sqrt(7)*1.15)}}

function forecast(){const dw=C.dates.map(d=>d.getDay()),lastD=C.dates[C.dates.length-1],h=[1,2,3,4,5,6,7].map(k=>add(lastD,k));
 return ITEMS.map(it=>{const y=C.series[it.id],m=fit(y,dw),p=project(m,h.map(d=>d.getDay()));
  let bt=null;if(y.length>=35){const mb=fit(y.slice(0,-7),dw.slice(0,-7)),pb=project(mb,dw.slice(-7));bt={f:pb.mu,a:y.slice(-7).reduce((s,x)=>s+x,0)}}
  return{it,...p,last:y.slice(-7).reduce((s,x)=>s+x,0),bt,h}})}

function solve(r){const q=F.map(()=>0);let flag=null;
 const v=f=>f.it.perish?0:f.it.cost*.97,wp=f=>f.it.perish?r.waste*f.it.cost:0;
 if(r.service>0){const z=invN(r.service);F.forEach((f,i)=>q[i]=Math.max(0,Math.ceil(f.mu+z*f.sd)));
  const sp=F.reduce((s,f,i)=>s+f.it.cost*q[i],0),sl=F.reduce((s,f,i)=>s+f.it.space*q[i],0),k=Math.min(1,r.budget/sp,r.space/sl);
  if(k<1){F.forEach((f,i)=>q[i]=Math.floor(q[i]*k));flag='Your minimum stock rule needs more than your '+(r.budget/sp<r.space/sl?'budget':'storage space')+' allows, so every item was cut back by the same share.'}}
 let B=r.budget-F.reduce((s,f,i)=>s+f.it.cost*q[i],0),S=r.space-F.reduce((s,f,i)=>s+f.it.space*q[i],0);
 const mg=(f,x)=>{const sx=1-Phi((x+.5-f.mu)/f.sd);return(f.it.price+r.goodwill)*sx-f.it.cost+(v(f)-wp(f))*(1-sx)};
 for(let g=0;g<30000;g++){let best=-1,bs=0;
  for(let i=0;i<F.length;i++){const f=F[i];if(f.it.cost>B||f.it.space>S)continue;const m=mg(f,q[i]);if(m<=0)continue;const sc=m/(f.it.cost/r.budget+f.it.space/r.space);if(sc>bs){bs=sc;best=i}}
  if(best<0)break;q[best]++;B-=F[best].it.cost;S-=F[best].it.space}
 const want=F.some((f,i)=>mg(f,q[i])>0);const by=want?(F.some((f,i)=>mg(f,q[i])>0&&f.it.cost>B)&&B<Math.max(...F.map(f=>f.it.cost))?'budget':'space'):null;
 return{q,flag,by}}

let DRAWS=[];
function makeDraws(){seed=99;DRAWS=[];for(let n=0;n<2000;n++)DRAWS.push(F.map(f=>Math.max(0,Math.round(f.mu+f.sd*gauss()))))}
function sim(q){const pr=[];let dem=0,sold=0,lost=0,wv=0,wu=0;
 for(const D of DRAWS){let p=0;F.forEach((f,i)=>{const s=Math.min(D[i],q[i]),left=q[i]-s;p+=f.it.price*s-f.it.cost*q[i]+(f.it.perish?0:f.it.cost*.97*left);dem+=D[i];sold+=s;lost+=D[i]-s;if(f.it.perish){wu+=left;wv+=left*f.it.cost}});pr.push(p)}
 pr.sort((a,b)=>a-b);const N=DRAWS.length;
 return{mean:pr.reduce((a,b)=>a+b,0)/N,p10:pr[Math.floor(N*.1)],p90:pr[Math.floor(N*.9)],fill:sold/dem,lost:lost/N,wv:wv/N,wu:wu/N,spend:F.reduce((s,f,i)=>s+f.it.cost*q[i],0),space:F.reduce((s,f,i)=>s+f.it.space*q[i],0)}}

function defaults(){const u=solve({budget:1e9,space:1e9,goodwill:5,waste:1,service:0}),sp=u.q.reduce((s,x,i)=>s+x*F[i].it.cost,0),sl=u.q.reduce((s,x,i)=>s+x*F[i].it.space,0);
 const R=(x,s)=>Math.round(x/s)*s;
 $('#rBudget').min=R(sp*.4,500);$('#rBudget').max=R(sp*1.4,500);$('#rBudget').step=500;
 $('#rSpace').min=R(sl*.4,50);$('#rSpace').max=R(sl*1.5,50);$('#rSpace').step=50;
 return{budget:R(sp*.88,500),space:R(sl*1.15,50),goodwill:5,waste:1,service:0}}

function pipeline(reset){C=clean(RAW);F=forecast();makeDraws();if(!rules||reset)rules=defaults();else{const d=defaults();rules.budget=Math.min(Math.max(rules.budget,+$('#rBudget').min),+$('#rBudget').max);rules.space=Math.min(Math.max(rules.space,+$('#rSpace').min),+$('#rSpace').max);void d}
 syncControls();run();renderRecords()}

function run(){
 const rec=solve(rules),unc=solve({...rules,budget:1e9,space:1e9}),
  lean=solve({...rules,waste:Math.max(2.5,rules.waste),goodwill:0,service:0}),
  full=solve({...rules,service:Math.max(.95,rules.service),goodwill:Math.max(15,rules.goodwill)}),
  base={q:F.map(f=>Math.round(f.last))};
 {const sp=F.reduce((s,f,i)=>s+f.it.cost*base.q[i],0),sl=F.reduce((s,f,i)=>s+f.it.space*base.q[i],0),k=Math.min(1,rules.budget/sp,rules.space/sl);if(k<1)base.q=base.q.map(x=>Math.floor(x*k))}
 P={rec:{n:'Recommended',d:'Highest expected profit',...rec},lean:{n:'Less waste',d:'Fewer perishables',...lean},full:{n:'Never run out',d:'95% stock coverage',...full},base:{n:'Copy last week',d:'Baseline',...base}};
 for(const k in P)P[k].m=sim(P[k].q);
 renderHead();renderRows(rec,unc);renderOpts();renderPO();renderHist();renderAcc();renderPipe();renderFlags(rec);renderReport();
 const now=rec.q.join(',');if(prevRec&&prevRec.reason){addLog(prevRec.reason,prevRec.q,rec.q)}prevRec={key:now,q:rec.q.slice(),reason:null}}

function renderHead(){const r=P.rec.m,b=P.base.m,lastD=C.dates[C.dates.length-1],units=P.rec.q.reduce((a,c)=>a+c,0),dp=r.mean-b.mean;
 $('#weekline').textContent=`${short(add(lastD,1))} – ${short(add(lastD,7))}`;
 $('#headline').innerHTML=`<span class="n">${num(units)}</span> items <span class="dim">·</span> <span class="n">${peso(r.spend)}</span>`;
 const lim=P.rec.flag||(P.rec.by?`Limited by ${P.rec.by==='space'?'storage space':'budget'}`:'');
 $('#summary').innerHTML=`<span class="chip ${dp>=0?'good':'warn'}">${dp>=0?'+':'−'}${peso(Math.abs(dp))} vs copying last week</span>`+(lim?`<span class="chip">${esc(lim)}</span>`:'');
 const k=(lab,val,sub,cls='')=>`<div class="kpi ${cls}"><span>${lab}</span><b class="n">${val}</b><small>${sub}</small></div>`;
 $('#kpis').innerHTML=k('Expected profit',peso(r.mean),`${peso(r.p10)} – ${peso(r.p90)} range`)+k('Demand met',pct(r.fill),`${num(r.lost)} missed sales`)+k('Food waste',peso(r.wv),`baseline ${peso(b.wv)}`)+k('Budget used',pct(r.spend/rules.budget),`of ${peso(rules.budget)}`)+k('Storage used',pct(r.space/rules.space),`of ${num(rules.space)} slots`);
 $('#sampleNote').hidden=!isSample}

function renderRows(rec,unc){
 $('#rows').innerHTML=F.map((f,i)=>{const q=rec.q[i],lo=Math.max(0,f.mu-1.2816*f.sd),hi=f.mu+1.2816*f.sd,mn=Math.max(0,Math.min(lo,q,f.last)*.85),mx=Math.max(hi,q,f.last)*1.15+1,x=v=>((v-mn)/(mx-mn)*100).toFixed(2)+'%';
  const cov=Phi((q+.5-f.mu)/f.sd),cut=unc.q[i]-q;let why;
  if(cut>0&&!rules.service)why=`${P.rec.by==='space'?'Storage':'Budget'}-limited · ideal ${num(unc.q[i])}`;
  else if(f.it.perish)why=`Perishable · covers ${pct(cov)} of weeks`;
  else why=`Covers ${pct(cov)} of weeks`;
  return`<div class="row"><div class="nm"><b>${esc(f.it.name)}</b><small class="n">forecast ${num(f.mu)}</small></div>
  <div class="scale" aria-hidden="true"><span class="tk l">${num(mn)}</span><span class="tk r">${num(mx)}</span><div class="bd" style="left:${x(lo)};width:${((hi-lo)/(mx-mn)*100).toFixed(2)}%"></div><div class="mu" style="left:${x(f.mu)}"></div><div class="ls" style="left:${x(f.last)}"></div><div class="pt" style="left:${x(q)}"></div></div>
  <div class="ord"><b class="n">${num(q)}</b><small class="n">${peso(q*f.it.cost)}</small></div><p class="why">${esc(why)}</p></div>`}).join('')}

function renderOpts(){const all=Object.values(P).map(p=>p.m),lo0=Math.min(...all.map(m=>m.p10)),hi0=Math.max(...all.map(m=>m.p90)),pd=(hi0-lo0)*.08||1,lo=lo0-pd,hi=hi0+pd,x=v=>((v-lo)/(hi-lo)*100).toFixed(1);
 $('#optRows').innerHTML=Object.entries(P).map(([k,p])=>{const m=p.m,over=m.spend>rules.budget;
  return`<tr class="${k===plan?'sel':''}"><td><label class="radio"><input type="radio" name="plan" value="${k}" ${k===plan?'checked':''}><span><b>${p.n}</b><br><small>${p.d}</small></span></label></td>
  <td class="r n">${peso(m.spend)}${over?'<br><small class="dn">over budget</small>':''}</td><td class="r n"><b>${peso(m.mean)}</b></td>
  <td><div class="pbar" title="${peso(m.p10)} to ${peso(m.p90)}"><span style="left:${x(m.p10)}%;width:${(x(m.p90)-x(m.p10)).toFixed(1)}%"></span><i style="left:${x(m.mean)}%"></i></div><small class="n">${peso(m.p10)} – ${peso(m.p90)}</small></td>
  <td class="r n">${pct(m.fill)}</td><td class="r n">${num(m.lost)}</td><td class="r n">${peso(m.wv)}</td></tr>`}).join('')}

function renderPO(){const p=P[plan];let tot=0;
 $('#poRows').innerHTML=F.map((f,i)=>{const q=p.q[i];tot+=q*f.it.cost;return`<tr><td>${esc(f.it.name)}</td><td class="r n">${num(q)}</td><td class="r n">${peso(f.it.cost)}</td><td class="r n">${peso(q*f.it.cost)}</td></tr>`}).join('')+`<tr><td><b>Total</b></td><td class="r n"><b>${num(p.q.reduce((a,b)=>a+b,0))}</b></td><td></td><td class="r n"><b>${peso(tot)}</b></td></tr>`;
 $('#poNote').textContent=`${p.n} · delivery ${short(add(C.dates[C.dates.length-1],1))} · expected profit ${peso(p.m.mean)}`}

function renderFlags(rec){const f=[];if(rec.flag)f.push(rec.flag);else if(rec.by)f.push(`${rec.by==='space'?'Storage':'Budget'} is the binding limit.`);
 $('#flags').innerHTML=f.map(t=>`<p class="flag">${esc(t)}</p>`).join('')}

function renderAcc(){let sa=0,se=0;const rows=F.filter(f=>f.bt).map(f=>{const e=(f.bt.f-f.bt.a)/Math.max(1,f.bt.a);sa+=f.bt.a;se+=Math.abs(f.bt.f-f.bt.a);return`<tr><td>${esc(f.it.name)}</td><td class="r n">${num(f.bt.f)}</td><td class="r n">${num(f.bt.a)}</td><td class="r n">${e>=0?'+':''}${Math.round(e*100)}%</td></tr>`});
 $('#accRows').innerHTML=rows.join('')||'<tr><td colspan="4">Needs at least 5 weeks of sales.</td></tr>';
 $('#accH').textContent=sa?`Forecast accuracy · ${Math.round(se/sa*100)}% error`:'Forecast accuracy'}

function renderPipe(){const tot=F.reduce((s,f)=>s+f.mu,0),avg=C.dates.length?ITEMS.reduce((s,it)=>s+C.series[it.id].reduce((a,b)=>a+b,0),0)/C.dates.length:0;
 $('#pipe').innerHTML=[['Records',num(C.records),`${C.dates.length} days`],['Cleaned',num(C.missing+C.outl),`${C.missing} missing · ${C.outl} errors`],['Daily average',num(avg),'items sold'],['Forecast',num(tot),'items next week'],['Order',num(P.rec.q.reduce((a,b)=>a+b,0)),'items recommended']].map(([a,b,c])=>`<div><span>${a}</span><b class="n">${b}</b><small>${c}</small></div>`).join('')}

function renderHist(){const s=$('#hist'),W=s.clientWidth,H=s.clientHeight;if(!W||!C)return;const sel=$('#histItem').value||'all';
 const pick=sel==='all'?F:F.filter(f=>f.it.id===sel);const start=Math.max(0,C.dates.length-56);
 const full=C.dates.map((_,t)=>pick.reduce((a,f)=>a+C.series[f.it.id][t],0)),y=full.slice(start),n0=y.length;
 const fc=[0,1,2,3,4,5,6].map(h=>pick.reduce((a,f)=>a+f.daily[h],0)),dsd=Math.sqrt(pick.reduce((a,f)=>a+f.sd*f.sd,0))/Math.sqrt(7)*1.2816;
 const ma=y.map((_,i)=>{const t=i+start;return t<6?null:full.slice(t-6,t+1).reduce((a,b)=>a+b,0)/7});
 const m={l:44,r:12,t:14,b:26},n=n0+7,X=i=>m.l+(W-m.l-m.r)*i/(n-1),top=Math.max(...y,...fc.map(v=>v+dsd))*1.08||1;
 const st=[1,2,5,10,20,50,100,200,500,1000].find(v=>top/v<=5)||1000,Y=v=>H-m.b-(H-m.t-m.b)*v/top;
 let g='';for(let v=0;v<=top;v+=st)g+=`<line x1="${m.l}" x2="${W-m.r}" y1="${Y(v)}" y2="${Y(v)}" stroke="var(--line)"/><text x="${m.l-6}" y="${Y(v)+4}" text-anchor="end">${num(v)}</text>`;
 const every=W<520?14:7;for(let i=0;i<n;i+=every){const d=add(C.dates[start],i);g+=`<text x="${X(i)}" y="${H-6}" text-anchor="middle">${short(d)}</text>`}
 const line=(arr,o)=>arr.map((v,i)=>v==null?'':`${X(i+o)},${Y(v)}`).filter(Boolean).join(' ');
 const band=fc.map((v,h)=>`${X(n0+h)},${Y(v+dsd)}`).join(' ')+' '+fc.map((v,h)=>`${X(n0+h)},${Y(Math.max(0,v-dsd))}`).reverse().join(' ');
 s.innerHTML=g+`<line x1="${X(n0-.5)}" x2="${X(n0-.5)}" y1="${m.t}" y2="${H-m.b}" stroke="var(--mute)" stroke-dasharray="3 3"/>
 <polyline points="${line(y,0)}" fill="none" stroke="var(--band)" stroke-width="1.5"/><polyline points="${line(ma,0)}" fill="none" stroke="var(--ink)" stroke-width="2.5"/>
 <polygon points="${band}" fill="var(--acc)" opacity=".18"/><polyline points="${X(n0-1)},${Y(y[n0-1])} ${line(fc,n0)}" fill="none" stroke="var(--acc)" stroke-width="2.5"/>
 <text x="${Math.min(X(n0)+4,W-80)}" y="${m.t+12}" style="fill:var(--acc)">forecast</text>`;
 $('#histH').textContent=`Sales and forecast · ${num(fc.reduce((a,b)=>a+b,0))} next week`}

function addLog(reason,a,b){const ch=F.map((f,i)=>b[i]!==a[i]?`${f.it.name}: ${a[i]} → ${b[i]}`:null).filter(Boolean);
 LOG.unshift({t:new Date().toLocaleString('en-PH',{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'}),r:reason,c:ch.join('; ')||'No change'});LOG=LOG.slice(0,20);store.set('restock.log.v1',LOG);renderLog()}
function renderLog(){$('#log').innerHTML=LOG.length?LOG.map(l=>`<li><b>${esc(l.t)}</b> · ${esc(l.r)}<br><small>${esc(l.c)}</small></li>`).join(''):'<li class="mute">No changes yet.</li>'}

function syncControls(){$('#rBudget').value=rules.budget;$('#rSpace').value=rules.space;$('#rGood').value=rules.goodwill;$('#rWaste').value=rules.waste;$('#rServ').value=String(rules.service);showVals()}
function showVals(){$('#vBudget').textContent=peso(rules.budget);$('#vSpace').textContent=num(rules.space)+' slots';$('#vGood').textContent=peso(rules.goodwill)+' a miss';$('#vWaste').textContent=rules.waste+'×'}
function renderItems(){$('#itemRows').innerHTML=ITEMS.map((it,i)=>`<tr><td>${esc(it.id)}</td><td>${esc(it.name)}</td><td class="r"><input type="number" min="0" step="0.5" data-i="${i}" data-k="price" value="${it.price}" aria-label="${esc(it.name)} price"></td><td class="r"><input type="number" min="0" step="0.5" data-i="${i}" data-k="cost" value="${it.cost}" aria-label="${esc(it.name)} cost"></td><td class="r"><input type="number" min="1" step="1" data-i="${i}" data-k="space" value="${it.space}" aria-label="${esc(it.name)} slots"></td><td><input type="checkbox" data-i="${i}" data-k="perish" ${it.perish?'checked':''} aria-label="${esc(it.name)} perishable"></td></tr>`).join('');
 $('#logInputs').innerHTML=ITEMS.map(it=>`<label>${esc(it.name)}<input type="number" min="0" step="1" id="log-${esc(it.id)}" inputmode="numeric"></label>`).join('');
 $('#histItem').innerHTML='<option value="all">All products</option>'+ITEMS.map(it=>`<option value="${esc(it.id)}">${esc(it.name)}</option>`).join('')}

const save=()=>{store.set('restock.data.v1',isSample?null:RAW);store.set('restock.items.v1',ITEMS)};
const ruleIn=(id,k,f)=>$(id).addEventListener('input',e=>{rules[k]=f(e.target.value);showVals();run()});
ruleIn('#rBudget','budget',Number);ruleIn('#rSpace','space',Number);ruleIn('#rGood','goodwill',Number);ruleIn('#rWaste','waste',Number);
$('#rServ').addEventListener('change',e=>{rules.service=+e.target.value;run()});
$('#resetRules').addEventListener('click',()=>{rules=defaults();syncControls();run()});
$('#optRows').addEventListener('change',e=>{if(e.target.name==='plan'){plan=e.target.value;renderOpts();renderPO();renderPipe()}});
$('#histItem').addEventListener('change',renderHist);
$('#itemRows').addEventListener('change',e=>{const t=e.target,i=+t.dataset.i,k=t.dataset.k;if(isNaN(i))return;ITEMS[i][k]=k==='perish'?t.checked:Math.max(0,+t.value||0);if(k==='space')ITEMS[i].space=Math.max(1,ITEMS[i].space);store.set('restock.items.v1',ITEMS);prevRec&&(prevRec.reason=`${ITEMS[i].name} details changed`);run()});
$('#logDate').value=ymd(new Date());
$('#logForm').addEventListener('submit',e=>{e.preventDefault();const d=$('#logDate').value;if(!d)return;const vals=ITEMS.map(it=>$('#log-'+it.id).value);
 if(vals.every(v=>v===''))return $('#logMsg').textContent='Type the number sold for at least one product.';
 if(isSample){isSample=false}RAW=RAW.filter(r=>!(r.date===d&&vals[ITEMS.findIndex(it=>it.id===r.item)]!==''));
 ITEMS.forEach((it,i)=>{if(vals[i]!=='')RAW.push({date:d,item:it.id,units:Math.max(0,Math.round(+vals[i]))})});save();
 prevRec&&(prevRec.reason=`Sales for ${short(pd(d))} added`);pipeline(false);$('#logMsg').textContent=`Saved ${short(pd(d))}. The forecast and the order have been updated.`;ITEMS.forEach(it=>$('#log-'+it.id).value='')});
$('#csvFile').addEventListener('change',e=>{const file=e.target.files[0];if(!file)return;file.text().then(txt=>{
 const lines=txt.split(/\r?\n/).map(l=>l.trim()).filter(Boolean),out=[],bad=[];const look=s=>{s=s.toLowerCase();const it=ITEMS.find(i=>i.id.toLowerCase()===s||i.name.toLowerCase()===s);return it&&it.id};
 lines.forEach((l,n)=>{const c=l.split(',').map(x=>x.replace(/^"|"$/g,'').trim());if(n===0&&/date/i.test(c[0]))return;const id=look(c[1]||''),u=c[2]===''?null:Number(c[2]);
  if(!/^\d{4}-\d{2}-\d{2}$/.test(c[0]||'')||!id||(u!=null&&!isFinite(u)))bad.push(n+1);else out.push({date:c[0],item:id,units:u})});
 if(out.length<ITEMS.length*14){$('#csvMsg').textContent=`Only ${out.length} usable rows; need at least two weeks for every item. ${bad.length?`Rows skipped: ${bad.slice(0,8).join(', ')}${bad.length>8?'…':''}.`:''}`;return}
 RAW=out;isSample=false;save();prevRec&&(prevRec.reason=`File ${file.name} loaded`);pipeline(true);$('#csvMsg').textContent=`Loaded ${out.length} rows from ${file.name}.${bad.length?` ${bad.length} rows skipped.`:''}`}).catch(()=>$('#csvMsg').textContent='Could not read that file.');e.target.value=''});
$('#resetData').addEventListener('click',()=>{if(!isMgr())return;RAW=sampleData();isSample=true;ITEMS=DEF_ITEMS.map(i=>({...i}));save();renderItems();fillRecItem();applyRole();prevRec=null;pipeline(true);$('#csvMsg').textContent='Sample data restored.'});
const copy=(txt,msg)=>{const box=$('#copyBox');const show=()=>{box.style.display='block';box.value=txt;box.select();$('#copyMsg').textContent='Select the text below and copy it.'};
 try{navigator.clipboard.writeText(txt).then(()=>{$('#copyMsg').textContent=msg},show)}catch(e){show()}};
$('#copyPO').addEventListener('click',()=>{const p=P[plan];copy('item_code,item,quantity,unit_cost,line_total\n'+F.map((f,i)=>`${f.it.id},"${f.it.name}",${p.q[i]},${f.it.cost},${p.q[i]*f.it.cost}`).join('\n'),'Order copied.')});
$('#copyData').addEventListener('click',()=>{copy('date,item,units\n'+RAW.map(r=>`${r.date},${r.item},${r.units??''}`).join('\n'),'Data copied. Paste it into a spreadsheet or .csv file.');$('#csvMsg').textContent='Data copied to the clipboard.'});
const ro=new ResizeObserver(()=>renderHist());ro.observe($('#hist'));

// ---------------- Login and user management (demo: accounts kept in this browser)
const hash=(u,p)=>{let h=2166136261;for(const ch of u.toLowerCase()+':'+p){h^=ch.charCodeAt(0);h=Math.imul(h,16777619)>>>0}return h.toString(16)};
const sess={get(){try{return sessionStorage.getItem('restock.session')}catch(e){return window._rsess||null}},set(v){try{v?sessionStorage.setItem('restock.session',v):sessionStorage.removeItem('restock.session')}catch(e){}window._rsess=v}};
let USERS=store.get('restock.users.v1')||[{u:'manager',h:hash('manager','manager123'),r:'Manager'},{u:'staff',h:hash('staff','staff123'),r:'Staff'}];
let ME=null;const isMgr=()=>!!ME&&ME.r==='Manager';
function signIn(u){ME=USERS.find(x=>x.u===u)||null;document.body.classList.toggle('locked',!ME);$('#login').hidden=!!ME;if(!ME)return;
 $('#who').textContent=ME.u;$('#role').textContent=ME.r;$('#avatar').textContent=ME.u.slice(0,1);applyRole();renderUsers();renderReport();route()}
function applyRole(){const m=isMgr();document.querySelectorAll('[data-mgr]').forEach(e=>e.disabled=!m);document.querySelectorAll('.side .mgr-only').forEach(e=>e.hidden=!m);document.querySelectorAll('.mgr-note').forEach(e=>e.hidden=m);document.querySelectorAll('#itemRows input').forEach(e=>e.disabled=!m);renderRecords()}
function renderUsers(){$('#userRows').innerHTML=USERS.map((x,i)=>`<tr><td>${esc(x.u)}</td><td>${esc(x.r)}</td><td class="r">${ME&&x.u===ME.u?'<small class="mute">signed in</small>':`<button class="ghost sm" data-deluser="${i}">Remove</button>`}</td></tr>`).join('')}
$('#loginForm').addEventListener('submit',e=>{e.preventDefault();const u=$('#lu').value.trim().toLowerCase(),p=$('#lp').value,x=USERS.find(y=>y.u===u);
 if(!x||x.h!==hash(u,p)){$('#lmsg').textContent='Wrong username or password.';return}
 sess.set(u);$('#lp').value='';$('#lmsg').textContent='';signIn(u);scrollTo(0,0)});
$('#signOut').addEventListener('click',()=>{sess.set(null);ME=null;document.body.classList.add('locked');$('#login').hidden=false;drawLoginArt();$('#lu').value='';$('#lu').focus()});
$('#userRows').addEventListener('click',e=>{const i=e.target.dataset.deluser;if(i==null||!isMgr())return;const x=USERS[+i];
 if(x.r==='Manager'&&USERS.filter(y=>y.r==='Manager').length<2){$('#umsg').textContent='Keep at least one Manager.';return}
 USERS.splice(+i,1);store.set('restock.users.v1',USERS);renderUsers();$('#umsg').textContent=`Removed ${x.u}.`});
$('#userForm').addEventListener('submit',e=>{e.preventDefault();if(!isMgr())return;const u=$('#nu').value.trim().toLowerCase(),p=$('#np').value,r=$('#nr').value,msg=t=>$('#umsg').textContent=t;
 if(!/^[a-z0-9_.-]{3,20}$/.test(u))return msg('Username: 3 to 20 letters, numbers, dots, dashes or underscores.');
 if(p.length<6)return msg('Password: at least 6 characters.');
 if(USERS.some(x=>x.u===u))return msg('That username already exists.');
 USERS.push({u,h:hash(u,p),r});store.set('restock.users.v1',USERS);renderUsers();e.target.reset();msg(`Added ${u} as ${r}.`)});

// ---------------- Sales records: view, filter, edit, delete
let recPage=0,lastDel=null;const PER=15;
const nameOf=id=>(ITEMS.find(x=>x.id===id)||{name:id}).name;
function fillRecItem(){$('#recItem').innerHTML='<option value="">All products</option>'+ITEMS.map(it=>`<option value="${esc(it.id)}">${esc(it.name)}</option>`).join('')}
function recList(){const f=$('#recItem').value,d=$('#recDate').value,ord=id=>ITEMS.findIndex(x=>x.id===id);
 return RAW.map((_,i)=>i).filter(i=>(!f||RAW[i].item===f)&&(!d||RAW[i].date===d)).sort((a,b)=>RAW[b].date.localeCompare(RAW[a].date)||ord(RAW[a].item)-ord(RAW[b].item))}
function renderRecords(){const L=recList(),pages=Math.max(1,Math.ceil(L.length/PER));recPage=Math.max(0,Math.min(recPage,pages-1));const m=isMgr();
 $('#recRows').innerHTML=L.slice(recPage*PER,recPage*PER+PER).map(i=>{const r=RAW[i];return`<tr><td class="n">${esc(r.date)}</td><td>${esc(nameOf(r.item))}</td><td class="r"><input type="number" min="0" step="1" value="${r.units==null?'':esc(r.units)}" placeholder="missing" data-rec="${i}" aria-label="Units sold"></td><td class="r"><button class="ghost sm" data-delrec="${i}" ${m?'':'disabled'}>Delete</button></td></tr>`}).join('')||'<tr><td colspan="4">No records match.</td></tr>';
 $('#recInfo').textContent=L.length?`Showing ${recPage*PER+1}–${Math.min(L.length,recPage*PER+PER)} of ${num(L.length)} records`:'0 records';
 $('#recPrev').disabled=recPage===0;$('#recNext').disabled=recPage>=pages-1}
const dataChanged=reason=>{isSample=false;save();prevRec&&(prevRec.reason=reason);pipeline(false)};
$('#recRows').addEventListener('change',e=>{const i=e.target.dataset.rec;if(i==null)return;const r=RAW[+i],v=e.target.value;
 r.units=v===''?null:Math.max(0,Math.round(+v));dataChanged(`Record ${r.date}, ${nameOf(r.item)} changed`);$('#recMsg').textContent=`Saved: ${nameOf(r.item)} on ${r.date} is now ${r.units??'missing'}.`});
$('#recRows').addEventListener('click',e=>{const i=e.target.dataset.delrec;if(i==null||!isMgr())return;const r=RAW.splice(+i,1)[0];lastDel={r,i:+i};
 dataChanged(`Record ${r.date}, ${nameOf(r.item)} deleted`);$('#recMsg').innerHTML=`Deleted ${esc(nameOf(r.item))} on ${esc(r.date)}. <button class="ghost sm" id="undoDel">Undo</button>`});
$('#recMsg').addEventListener('click',e=>{if(e.target.id!=='undoDel'||!lastDel)return;RAW.splice(lastDel.i,0,lastDel.r);const r=lastDel.r;lastDel=null;dataChanged(`Record ${r.date}, ${nameOf(r.item)} restored`);$('#recMsg').textContent='Restored.'});
$('#recItem').addEventListener('change',()=>{recPage=0;renderRecords()});$('#recDate').addEventListener('change',()=>{recPage=0;renderRecords()});
$('#recClear').addEventListener('click',()=>{$('#recItem').value='';$('#recDate').value='';recPage=0;renderRecords()});
$('#recPrev').addEventListener('click',()=>{recPage--;renderRecords()});$('#recNext').addEventListener('click',()=>{recPage++;renderRecords()});

// ---------------- Reports
const DAYS=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
function reportData(){const r=P.rec.m,b=P.base.m,lastD=C.dates[C.dates.length-1],units=P.rec.q.reduce((a,c)=>a+c,0);
 const gm=F.map((f,i)=>({f,q:P.rec.q[i],g:(f.it.price-f.it.cost)*Math.min(P.rec.q[i],f.mu)})).sort((a,c)=>c.g-a.g),gt=gm.reduce((a,x)=>a+x.g,0);
 let sa=0,se=0;F.forEach(f=>{if(f.bt){sa+=f.bt.a;se+=Math.abs(f.bt.f-f.bt.a)}});
 const dow=Array(7).fill(0),dc=Array(7).fill(0);C.dates.forEach((d,t)=>{dow[d.getDay()]+=ITEMS.reduce((a,it)=>a+C.series[it.id][t],0);dc[d.getDay()]++});
 const avg=dow.map((v,k)=>dc[k]?v/dc[k]:0),seen=avg.filter((v,k)=>dc[k]),busy=avg.indexOf(Math.max(...seen)),quiet=avg.indexOf(Math.min(...seen));
 const per=F.map((f,i)=>({f,i})).filter(x=>x.f.it.perish),pc=per.length?per.reduce((a,x)=>a+Phi((P.rec.q[x.i]+.5-x.f.mu)/x.f.sd),0)/per.length:0;
 const dp=r.mean-b.mean,lim=P.rec.flag||(P.rec.by?`The ${P.rec.by==='space'?'storage space':'budget'} is the binding limit: raising it would add profit.`:'');
 const find=[`Order ${num(units)} items for ${peso(r.spend)}. Likely profit is ${peso(r.mean)}, ${peso(Math.abs(dp))} ${dp>=0?'more':'less'} than copying last week's sales.`];
 if(lim)find.push(lim);
 find.push(`${gm.slice(0,3).map(x=>x.f.it.name).join(', ')} bring ${gt?Math.round(gm.slice(0,3).reduce((a,x)=>a+x.g,0)/gt*100):0}% of the expected gross margin.`);
 if(per.length)find.push(`Perishables (${per.map(x=>x.f.it.name).join(', ')}) are ordered ${pc<.5?'a little below':'around'} their forecast (enough in about ${pct(pc)} of weeks), because unsold units are thrown away${P.rec.by?' and money is limited':''}. This keeps food thrown away near ${peso(r.wv)}, compared with ${peso(b.wv)} when copying last week.`);
 if(sa)find.push(`Forecast check: predicting last week, the model was off by about ${Math.round(se/sa*100)}% overall.`);
 find.push(`Busiest day is ${DAYS[busy]} (about ${num(avg[busy])} items); quietest is ${DAYS[quiet]} (about ${num(avg[quiet])}).`);
 find.push(`Data quality: ${C.missing} missing and ${C.outl} wrong entries were fixed before analysis.`);
 return{r,b,lastD,units,find}}
function renderReport(){if(!P||!C||!ME)return;const d=reportData(),now=new Date();
 const ord=F.map((f,i)=>{const q=P.rec.q[i];return`<tr><td>${esc(f.it.name)}</td><td class="r n">${num(f.mu)}</td><td class="r n">${num(Math.max(0,f.mu-1.2816*f.sd))}–${num(f.mu+1.2816*f.sd)}</td><td class="r n"><b>${num(q)}</b></td><td class="r n">${peso(q*f.it.cost)}</td><td class="r n">${pct(Phi((q+.5-f.mu)/f.sd))}</td></tr>`}).join('');
 const opt=Object.values(P).map(p=>`<tr><td>${esc(p.n)}</td><td class="r n">${peso(p.m.spend)}</td><td class="r n">${peso(p.m.mean)}</td><td class="r n">${pct(p.m.fill)}</td><td class="r n">${num(p.m.lost)}</td><td class="r n">${peso(p.m.wv)}</td></tr>`).join('');
 $('#report').innerHTML=`<div class="repmeta"><span>Period: ${short(add(d.lastD,1))} to ${short(add(d.lastD,7))}</span><span>Based on ${C.dates.length} days, ${num(C.records)} records</span><span>Prepared by ${esc(ME.u)} (${esc(ME.r)})</span><span>Generated ${esc(now.toLocaleString('en-PH',{month:'short',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit'}))}</span></div>
 <h3>Key findings and recommendation</h3><ul>${d.find.map(t=>`<li>${esc(t)}</li>`).join('')}</ul>
 <h3>Recommended order</h3><div class="scroll"><table class="stack"><thead><tr><th>Product</th><th class="r">Forecast</th><th class="r">Likely range</th><th class="r">Order</th><th class="r">Cost</th><th class="r">Enough in</th></tr></thead><tbody>${ord}<tr><td><b>Total</b></td><td></td><td></td><td class="r n"><b>${num(d.units)}</b></td><td class="r n"><b>${peso(d.r.spend)}</b></td><td></td></tr></tbody></table></div>
 <h3>Options compared (2,000 simulated weeks)</h3><div class="scroll"><table class="stack"><thead><tr><th>Option</th><th class="r">Costs</th><th class="r">Likely profit</th><th class="r">Customers served</th><th class="r">Missed sales</th><th class="r">Food thrown away</th></tr></thead><tbody>${opt}</tbody></table></div>
 <h3>Settings used</h3><p class="mute" style="margin:0">Money ${peso(rules.budget)} · storage ${num(rules.space)} slots · sold-out cost ${peso(rules.goodwill)} a miss · waste aversion ${rules.waste}× · minimum stock rule ${rules.service?pct(rules.service)+' of weeks':'none'}</p>`}
$('#printRep').addEventListener('click',()=>{try{window.print()}catch(e){$('#repMsg').textContent='Printing is blocked here. Open the live site in Chrome, or use the Download button.'}});
$('#dlRep').addEventListener('click',()=>{if(!P)return;const d=reportData(),q=s=>`"${String(s).replace(/"/g,'""')}"`;
 const lines=['Canteen Restock Advisor - weekly restock report',`Period,${short(add(d.lastD,1))} to ${short(add(d.lastD,7))}`,'','Key findings',...d.find.map(q),'','Product,Forecast,Order,Unit cost,Cost',...F.map((f,i)=>[q(f.it.name),Math.round(f.mu),P.rec.q[i],f.it.cost,P.rec.q[i]*f.it.cost].join(',')),'','Option,Costs,Likely profit,Customers served,Missed sales,Food thrown away',...Object.values(P).map(p=>[q(p.n),Math.round(p.m.spend),Math.round(p.m.mean),Math.round(p.m.fill*100)+'%',Math.round(p.m.lost),Math.round(p.m.wv)].join(','))];
 const txt=lines.join('\n');
 try{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([txt],{type:'text/csv'}));a.download=`restock_report_${ymd(add(d.lastD,1))}.csv`;document.body.appendChild(a);a.click();a.remove();$('#repMsg').textContent='Report downloaded. If nothing appeared, open the live site in Chrome.'}
 catch(e){copy(txt,'Report copied as CSV.')}});


// ---------------- Page navigation (one view per section)
const VIEWS={dashboard:'Dashboard',order:'Order plan',options:'Options',reports:'Reports',sales:'Sales records',products:'Products',users:'Users'};
function route(){let v=(location.hash||'#dashboard').slice(1);if(!VIEWS[v]||(v==='users'&&!isMgr()))v='dashboard';
 document.querySelectorAll('.view').forEach(e=>e.hidden=e.id!=='v-'+v);
 document.querySelectorAll('.side nav a').forEach(a=>a.classList.toggle('on',a.getAttribute('href')==='#'+v));
 $('#pageTitle').textContent=VIEWS[v];document.body.classList.remove('menu');scrollTo(0,0);requestAnimationFrame(renderHist)}
addEventListener('hashchange',route);
$('#menuBtn').addEventListener('click',()=>document.body.classList.toggle('menu'));
$('#scrim').addEventListener('click',()=>document.body.classList.remove('menu'));

// ---------------- Sign-in illustration: a canteen shelf with a forecast line
function drawLoginArt(){const s=$('#loginArt');if(!s||s.childElementCount)return;let sd=11;const rr=()=>(sd=sd*16807%2147483647)/2147483647;
 let g='<defs><linearGradient id="laBg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1e2126"/><stop offset="1" stop-color="#111215"/></linearGradient><linearGradient id="laGl" x1="0" x2="1"><stop offset="0" stop-color="#cfe8f1"/><stop offset="1" stop-color="#86bccf"/></linearGradient><linearGradient id="laFc" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ff4f00" stop-opacity=".35"/><stop offset="1" stop-color="#ff4f00" stop-opacity="0"/></linearGradient></defs><rect width="600" height="800" fill="url(#laBg)"/>';
 for(let x=0;x<=600;x+=40)g+=`<line x1="${x}" y1="0" x2="${x}" y2="800" stroke="#fff" stroke-opacity=".035"/>`;
 for(let y=0;y<=800;y+=40)g+=`<line x1="0" y1="${y}" x2="600" y2="${y}" stroke="#fff" stroke-opacity=".035"/>`;
 // forecast line
 const pts=[];let v=150;for(let i=0;i<14;i++){v+= -6+rr()*8-(i%7===5?18:0)+(i%7===6?20:0);pts.push([40+i*36,v])}
 const hist=pts.slice(0,10),fc=pts.slice(9);
 g+=`<polygon points="${fc.map((p,i)=>`${p[0]},${p[1]-4-i*3}`).join(' ')} ${fc.slice().reverse().map((p,i,A)=>`${p[0]},${p[1]+4+(A.length-1-i)*3}`).join(' ')}" fill="#ff4f00" opacity=".14"/>`;
 g+=`<polyline points="${hist.map(p=>p.join(',')).join(' ')}" fill="none" stroke="#9a9ea6" stroke-width="2.5" stroke-linejoin="round"/>`;
 g+=`<polyline points="${fc.map(p=>p.join(',')).join(' ')}" fill="none" stroke="#ff4f00" stroke-width="3" stroke-dasharray="7 5" stroke-linejoin="round"/>`;
 hist.forEach(p=>g+=`<circle cx="${p[0]}" cy="${p[1]}" r="3.5" fill="#1e2126" stroke="#9a9ea6" stroke-width="2"/>`);
 g+=`<circle cx="${fc[fc.length-1][0]}" cy="${fc[fc.length-1][1]}" r="6" fill="#ff4f00"/>`;
 // shelves
 [250,430,610].forEach(y=>{g+=`<rect x="24" y="${y}" width="552" height="12" rx="2" fill="#30343a"/><rect x="24" y="${y+12}" width="552" height="14" fill="#000" opacity=".28"/>`});
 // shelf 1: water and iced tea bottles
 for(let i=0;i<9;i++){const x=46+i*58,tea=i%3===2,h=112+(i%2)*8,col=tea?'#d79a3a':'url(#laGl)';
  g+=`<g transform="translate(${x},${250-h})"><rect x="7" y="0" width="14" height="11" rx="2" fill="${tea?'#7a3210':'#e9eaec'}"/><path d="M5 11h18l5 16v${h-33}a6 6 0 0 1-6 6H6a6 6 0 0 1-6-6V27z" fill="${col}"/><rect x="0" y="${Math.round(h*.5)}" width="28" height="20" fill="${tea?'#f4dcae':'#fff'}" opacity=".9"/><rect x="4" y="30" width="4" height="${h-62}" rx="2" fill="#fff" opacity=".35"/></g>`}
 // shelf 2: noodle cups and cracker boxes
 for(let i=0;i<5;i++){const x=42+i*62;g+=`<g transform="translate(${x},${430-76})"><path d="M0 0h52l-6 76H6z" fill="#ff4f00"/><rect x="-2" y="-6" width="56" height="8" rx="2" fill="#e9eaec"/><rect x="5" y="24" width="42" height="17" fill="#fff" opacity=".92"/><rect x="10" y="30" width="24" height="5" fill="#ff4f00" opacity=".75"/></g>`}
 for(let i=0;i<3;i++){const x=368+i*66;g+=`<g transform="translate(${x},${430-98})"><rect width="58" height="98" rx="3" fill="#e8c547"/><rect y="16" width="58" height="28" fill="#2f5f9e"/><rect x="9" y="60" width="40" height="5" rx="2" fill="#8a6d10" opacity=".5"/><rect x="9" y="72" width="26" height="5" rx="2" fill="#8a6d10" opacity=".35"/></g>`}
 // shelf 3: pandesal loaves and bananas
 for(let i=0;i<4;i++){const x=80+i*72;g+=`<g transform="translate(${x},610)"><ellipse cy="-24" rx="32" ry="24" fill="#b87a35"/><ellipse cy="-28" rx="27" ry="17" fill="#dca35e"/><path d="M-14 -38q4 6 0 13M0 -42q4 7 0 15M14 -38q4 6 0 13" stroke="#a5682a" stroke-width="3" fill="none" stroke-linecap="round"/></g>`}
 g+='<rect x="452" y="538" width="8" height="16" rx="3" fill="#6b4a1e"/>';
 for(let k=0;k<4;k++){const d=`M456 552 C ${424-k*10} ${560+k*6}, ${430-k*6} ${596}, ${478+k*22} ${604-k*2}`;g+=`<path d="${d}" stroke="#b8921c" stroke-width="15" fill="none" stroke-linecap="round"/><path d="${d}" stroke="${k%2?'#eec93a':'#f6d84a'}" stroke-width="11" fill="none" stroke-linecap="round"/>`}
 s.innerHTML=g}

$('#jsWarn')?.remove();renderItems();fillRecItem();renderLog();pipeline(true);
{const su=sess.get();if(su&&USERS.some(x=>x.u===su))signIn(su);else{document.body.classList.add('locked');$('#login').hidden=false;drawLoginArt()}}
}
