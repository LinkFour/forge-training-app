/* ================= ruch: tokeny z src/motion.css, wszystko da się przerwać ================= */
const RMQ=window.matchMedia?matchMedia('(prefers-reduced-motion: reduce)'):null,rmOn=()=>!!(RMQ&&RMQ.matches);
const mo=k=>getComputedStyle(document.documentElement).getPropertyValue(k).trim(),moMs=k=>{const v=mo(k);return /ms$/.test(v)?parseFloat(v):parseFloat(v)*1000||200};
const play=(el,kf,d,e,o)=>el&&el.animate&&!rmOn()?el.animate(kf,Object.assign({duration:moMs(d),easing:e?mo(e):'linear'},o)):null;
const buzz=p=>{try{navigator.vibrate&&navigator.vibrate(p)}catch(e){}};
const ix=(a,b,on)=>`<span class="ix${on?' on':''}">${a}${b}</span>`;
const IC_PLUS='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',IC_OK='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.6 4.6L19.5 7"/></svg>',
 IC_PLAY='<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8.5 6v12l9-6z"/></svg>',IC_PAUSE='<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7.5 6.5h3v11h-3zM13.5 6.5h3v11h-3z"/></svg>';

/* sprężysty opór za krawędzią: im dalej, tym ciężej */
const rubber=(d,dim)=>{const a=Math.abs(d);return Math.sign(d)*(1-1/(a*.55/dim+1))*dim};
/* iPhone ma to wbudowane, na Androidzie dokładamy własne: tylko gdy dotyk zaczyna się na krawędzi */
function rubberOn(box,parts,both){let y0=0,x0=0,dir=0,top=false,bot=false,cur=0;
  const put=v=>{cur=v;parts().forEach(p=>{p.style.transform=v?`translate3d(0,${v}px,0)`:''})};
  const mv=e=>{const t=e.touches[0],d=t.clientY-y0;if(!dir){if(Math.abs(d)<6)return;if(Math.abs(t.clientX-x0)>Math.abs(d)||!((d>0&&top)||(d<0&&bot))){off();return}dir=Math.sign(d)}
    if(d*dir<=0){put(0);return}if(e.cancelable)e.preventDefault();put(rubber(d,box.clientHeight))};
  const off=()=>{box.removeEventListener('touchmove',mv);box.removeEventListener('touchend',end);box.removeEventListener('touchcancel',end)};
  const end=()=>{off();const v=cur;if(!v)return;put(0);parts().forEach(p=>play(p,[{transform:`translate3d(0,${v}px,0)`},{transform:'none'}],'--d-spring','--e-spring'))};
  box.addEventListener('touchstart',e=>{if(e.touches.length>1)return;top=both&&box.scrollTop<=0;bot=box.scrollTop+box.clientHeight>=box.scrollHeight-1;if(!top&&!bot)return;y0=e.touches[0].clientY;x0=e.touches[0].clientX;dir=0;cur=0;
    box.addEventListener('touchmove',mv,{passive:false});box.addEventListener('touchend',end);box.addEventListener('touchcancel',end)},{passive:true})}
if(/Android/i.test(navigator.userAgent)){document.body.classList.add('rbjs');rubberOn($('main'),()=>rmOn()?[]:$$('main>.view.on'),true);rubberOn($('#sheet'),()=>rmOn()?[]:[...$('#sheet').children],false)}

/* ================= karta rośnie w szczegóły jako ten sam element ================= */
let SX=null,SXS=null;
document.addEventListener('click',ev=>{const t=ev.target.closest&&ev.target.closest('.rrow[data-open],.li[data-lib],[data-a^="exinfo:"]');SXS=t&&!t.closest('#sheet')?(t.closest('.card.ex')||t):null;if(SXS)setTimeout(()=>{SXS=null},0)},true);
const sxPoly=(t,r,b,l,c)=>`polygon(${l+c}px ${t}px,calc(100% - ${r+c}px) ${t}px,calc(100% - ${r}px) ${t+c}px,calc(100% - ${r}px) calc(100% - ${b}px),${l}px calc(100% - ${b}px),${l}px ${t+c}px)`;
function sxKill(){if(!SX)return;const x=SX;SX=null;x.an.forEach(a=>{a.onfinish=null;a.cancel()});x.src.style.visibility='';if(x.cl)x.cl.remove();$('#sheet').style.transition=''}
function sxOpen(src){sxKill();if(!src||rmOn()||!src.animate)return;const sh=$('#sheet'),r=src.getBoundingClientRect(),m=$('main').getBoundingClientRect(),d='--d-shared',e='--e-emph';
  sh.style.transition='none';sh.scrollTop=0;const R=sh.getBoundingClientRect(),t=Math.max(r.top,m.top),b=Math.min(r.bottom,m.bottom),dy=Math.min(0,t-R.top);
  const an=[play(sh,[{transform:`translateY(${dy}px)`,clipPath:sxPoly(t-R.top-dy,R.right-r.right,Math.max(0,R.bottom+dy-b),r.left-R.left,12)},{transform:'translateY(0)',clipPath:sxPoly(0,0,0,0,18)}],d,e)];
  const h=sh.querySelector('h2'),st=src.querySelector('.exn,.rt b,b');let keep=null;
  if(h&&st){const a=st.getBoundingClientRect(),c=h.getBoundingClientRect(),fs=x=>parseFloat(getComputedStyle(x).fontSize),k=fs(st)/fs(h);h.style.transformOrigin='0 0';an.push(play(h,[{transform:`translate(${a.left-c.left}px,${a.top-c.top-dy}px) scale(${k})`},{transform:'none'}],d,e));keep=h}
  [...sh.children].forEach(c=>{if(c===keep)return;const kids=keep&&c.contains(keep)?[...c.children].filter(x=>!x.contains(keep)):[c];kids.forEach(k=>an.push(play(k,[{opacity:0},{opacity:0,offset:.35},{opacity:1}],d)))});
  /* reszta karty (ranga, liczby) przenika w szczegóły zamiast zniknąć od razu */
  let cl=null;if(!src.matches('.card.ex')){cl=src.cloneNode(true);cl.className+=' sxc';cl.setAttribute('aria-hidden','true');['data-open','data-lib'].forEach(k=>cl.removeAttribute(k));cl.style.cssText+=`;left:${r.left-R.left}px;top:${r.top-R.top-dy}px;width:${r.width}px`;const ct=cl.querySelector('.rt b,b');if(ct)ct.style.visibility='hidden';cl.style.opacity='0';sh.appendChild(cl);an.push(play(cl,[{opacity:1},{opacity:0,offset:.45},{opacity:0}],d))}
  src.style.visibility='hidden';SX={src,cl,an:an.filter(Boolean)}}
/* powrót: te same animacje od miejsca, w którym są, w drugą stronę */
function sxClose(){if(!SX)return;const x=SX,sh=$('#sheet');if(!x.src.isConnected||!x.src.offsetParent||sh.scrollTop>40||rmOn()){sxKill();return}
  const m=x.an[0];x.an.forEach(a=>{a.playbackRate=-Math.abs(a.playbackRate);a.play()});m.onfinish=()=>{if(SX===x){SX=null;x.src.style.visibility='';if(x.cl)x.cl.remove();requestAnimationFrame(()=>{sh.style.transition=''})}}}

/* ================= panel serii i przerwy ================= */
const dkOn=()=>location.hash==='#trening';
let DK={},dkT=0,dkLast=0;
/* pauza przerwy: timer znika (więc powiadomienie w telefonie też), a zostały czas czeka w trwającym treningu */
function restPause(){const a=S.active;if(!a)return;if(timer){const l=timer.end-Date.now();if(l<=0)return;a.pt={l,total:timer.total,label:timer.label};timer=null}else if(a.pt){timer={end:Date.now()+a.pt.l,total:a.pt.total,label:a.pt.label};delete a.pt}save();tick()}
function restStop(){timer=null;if(S.active&&S.active.pt){delete S.active.pt;save()}tick()}
function restAdd(s){const p=S.active&&S.active.pt;if(p){p.l=Math.max(1000,p.l+s*1000);if(s>0)p.total+=s;save()}else if(timer){if(timer.end<Date.now()&&s>0){timer.end=Date.now();delete timer.done}timer.end+=s*1000;if(s>0)timer.total+=s}tick()}
const DKH=`<div class="dkt" hidden><button class="dkpp" data-a="rpp"><svg class="rg" viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="21" fill="none" stroke="var(--s3)" stroke-width="4"/><circle class="rrg" cx="24" cy="24" r="21" fill="none" stroke="var(--ac)" stroke-width="4" stroke-linecap="round" stroke-dasharray="132" transform="rotate(-90 24 24)"/></svg>${ix(IC_PAUSE,IC_PLAY)}</button><div class="rtx"><div class="big"></div><div class="sub"></div></div>
 <button class="btn ghost sm m15" data-a="r-30" aria-label="Skróć przerwę o 15 sekund">−15</button><button class="btn ghost sm" data-a="r+30" aria-label="Wydłuż przerwę o 15 sekund">+15</button><button class="btn ghost sm" data-a="r0">Pomiń</button></div>
 <div class="dks" hidden><div class="dkh"><div><b class="dkn"></b><small class="dkc"></small></div><button class="dkp" data-a="dkprev" aria-label="Wpisz wynik z ostatniego treningu"></button></div>
 <div class="dkv">${['kg','r'].map(k=>`<div class="stp" data-dk="${k}"><button class="sb" data-st="-1">−</button><button class="sv"><b></b><small></small></button><button class="sb" data-st="1">+</button></div>`).join('')}</div></div>
 <button class="btn dkgo nxb">${ix(IC_PLUS,IC_OK)}<span></span></button><div class="dksr" role="status" style="position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)"></div>`;
const tx=(e,v)=>{if(e&&e.textContent!==v)e.textContent=v};
/* co proponujemy na start: dzień programu, następny z kafelków albo pusty trening */
function dkStart(){const p=progState();if(p)return {a:'prog',t:'Zacznij: '+p.day.n};const t=tplAll()[0];return t?{a:'tpl:'+t.k,t:'Zacznij: '+t.n}:{a:'empty',t:'Zacznij trening'}}
/* lite: co pół sekundy odświeżamy tylko odliczanie, reszta zmienia się razem z danymi */
function dockDraw(lite){const el=$('#rest');if(!el)return;const a=S.active,on=dkOn();if(lite&&!a)return;el.classList.toggle('on',on);if(!on)return;
  if(!el.firstElementChild)el.innerHTML=DKH;const go=el.querySelector('.dkgo'),gt=go.lastElementChild,iw=go.firstElementChild,T=el.querySelector('.dkt'),P=el.querySelector('.dks');
  const p=a&&a.pt,left=p?Math.ceil(p.l/1000):timer?Math.max(0,Math.ceil((timer.end-Date.now())/1000)):0,tot=p?p.total:timer?timer.total:1,show=!!a&&(!!p||!!timer);
  if(timer&&!left&&Date.now()-timer.end>6000){timer=null;return dockDraw()}
  if(T.hidden===show){T.hidden=!show;if(show)play(T,[{opacity:0,transform:'translateY(8px)'},{opacity:1,transform:'none'}],'--d-list','--e-out')}
  if(show){tx(T.querySelector('.big'),mmss(left));tx(T.querySelector('.sub'),p?'Pauza':left?'Przerwa':'Czas na serię');const g=T.querySelector('.rrg');g.setAttribute('stroke-dashoffset',(132*(1-Math.min(1,left/tot))).toFixed(1));g.style.stroke=left?'var(--ac)':'var(--ok)';const b=T.querySelector('.dkpp');b.querySelector('.ix').classList.toggle('on',!!p);b.disabled=!left;b.setAttribute('aria-label',p?'Wznów przerwę':'Zatrzymaj przerwę')}
  if(lite&&DK.key)return;
  const nx=nextSet(),key=a?nx?'s'+nx.xi+'.'+nx.si:a.ex.length?'end':'pick':'start';
  if(!nx){P.hidden=true;const st=a?key==='end'?{a:'finish',t:'Zakończ trening'}:{a:'pick',t:'Dodaj ćwiczenie'}:dkStart();go.dataset.a=st.a;tx(gt,st.t);const f=key==='start'&&st.a!=='empty'?IC_PLAY:key==='end'?IC_OK:IC_PLUS;if(DK.f!==f){DK.f=f;iw.innerHTML=f+IC_OK}DK.key=key;return}
  if(DK.f!==IC_PLUS){DK.f=IC_PLUS;iw.innerHTML=IC_PLUS+IC_OK}
  const {s,e,xi,si}=nx,x=a.ex[xi],w=x.s.filter(q=>q.k!=='w'),no=s.k==='w'?'Rozgrzewka':'Seria '+(w.indexOf(s)+1)+' z '+w.length,tm=e.cv==='tm',pv=npPrev({x,s,j:si,e}),h=e.cv==='db'?(s.kg?wf(s.kg/2,2)+' '+UK()+' na rękę':''):plateLoaded(e)?plateHint(e,s.kg).replace(/^= /,''):'';
  P.hidden=false;go.dataset.a='ck:'+xi+'.'+si;tx(gt,'Zapisz serię');tx(P.querySelector('.dkn'),e.n);tx(P.querySelector('.dkc'),no+(h?', '+h:''));
  const pb=P.querySelector('.dkp'),pt=pv?'Ostatnio<br><b>'+esc(setTxt(e,pv))+'</b>':'';if(pb.dataset.h!==pt){pb.innerHTML=pt;pb.dataset.h=pt}pb.hidden=!pv;
  P.querySelector('.dkv').classList.toggle('one',tm);const [kb,rb]=P.querySelectorAll('.stp');kb.hidden=tm;kb.style.display=tm?'none':'';
  tx(kb.querySelector('b'),s.kg==null||s.kg===''?(e.cv==='bw'?'MC':'–'):(e.cv==='bw'&&+s.kg>0?'+':'')+setp(s.kg));tx(kb.querySelector('small'),UK());tx(rb.querySelector('b'),s.r==null||s.r===''?'–':String(s.r));tx(rb.querySelector('small'),tm?(e.u==='min'?'min':'sek.'):'powt.');
  const st=wf(incU(e),2);kb.children[0].setAttribute('aria-label','Mniej o '+st);kb.children[2].setAttribute('aria-label','Więcej o '+st);rb.children[0].setAttribute('aria-label','Mniej powtórzeń');rb.children[2].setAttribute('aria-label','Więcej powtórzeń');
  DK.key=key}
/* zmiana wartości: od razu na ekranie, zapis w telefonie chwilę po ostatnim dotknięciu */
const dkFlush=()=>{if(dkT){clearTimeout(dkT);dkT=0;save()}};window.addEventListener('pagehide',dkFlush);document.addEventListener('visibilitychange',()=>{if(document.hidden)dkFlush()});
function dkLim(e,k){return k==='kg'?[0,500]:[1,e.cv==='tm'?3600:100]}
function dkSet(nx,k,v){const {s,e,xi,si}=nx;s[k]=k==='kg'&&v===0&&e.cv==='bw'?null:v;if(k==='kg')s.auto=0;
  const i=document.querySelector(`.sets [data-i="${xi}.${si}.${k}"]`);if(i)i.value=k==='kg'?setp(s.kg):s.r??'';const h=k==='kg'&&document.getElementById('h'+xi+'_'+si);if(h)h.textContent=e.cv==='db'?(s.kg?'= '+wf(s.kg/2)+' '+UK()+' na rękę':''):plateHint(e,s.kg);
  clearTimeout(dkT);dkT=setTimeout(()=>{dkT=0;save()},300);dockDraw()}
/* zwraca, czy trafiliśmy na granicę */
function dkStep(k,n){const nx=nextSet();if(!nx)return true;const {s,e}=nx,[lo,hi]=dkLim(e,k),inc=k==='kg'?incU(e):e.cv==='tm'&&e.u!=='min'?5:1,c=+s[k]||0,v=Math.max(lo,Math.min(hi,+(c+n*inc).toFixed(3)));if(v===c)return true;buzz(5);dkSet(nx,k,v);return false}
const dkBump=(el,n)=>play(el,[{transform:'none'},{transform:`translateX(${n*7}px)`},{transform:'none'}],'--d-pulse','--e-out');
{const el=$('#rest');let h=0,g=null,held=0;const stop=()=>{clearTimeout(h);h=0};
  el.addEventListener('contextmenu',e=>{if(e.target.closest('.stp'))e.preventDefault()});
  el.addEventListener('pointerdown',ev=>{const sb=ev.target.closest('.sb'),sv=ev.target.closest('.sv');held=0;
    if(sb){const k=sb.parentNode.dataset.dk,n=+sb.dataset.st;let d=380;const rep=()=>{held=1;if(dkStep(k,n)){dkBump(sb.parentNode.children[1],n);return}d=Math.max(55,d*.8);h=setTimeout(rep,Math.min(d,130))};h=setTimeout(rep,d)}
    else if(sv)g={x:ev.clientX,y:ev.clientY,k:sv.parentNode.dataset.dk,b:sv.firstElementChild,i:0,on:0,id:ev.pointerId,over:0}});
  /* przeciąganie po liczbie działa jak suwak: krok co 16 px, za granicą rosnący opór */
  el.addEventListener('pointermove',ev=>{if(!g||ev.pointerId!==g.id)return;const d=ev.clientX-g.x;if(!g.on){if(Math.abs(d)<10)return;g.on=1;try{el.setPointerCapture(g.id)}catch(e){}}
    const n=Math.trunc(d/16);while(g.i!==n){const q=Math.sign(n-g.i);if(dkStep(g.k,q)){break}g.i+=q}
    g.over=n===g.i?0:d-g.i*16;g.b.style.transform=g.over&&!rmOn()?`translateX(${rubber(g.over,46)}px)`:''});
  const up=()=>{stop();if(g){const b=g.b,o=g.over;b.style.transform='';if(o)play(b,[{transform:`translateX(${rubber(o,46)}px)`},{transform:'none'}],'--d-spring','--e-spring');if(g.on)held=1;g=null}};
  ['pointerup','pointercancel'].forEach(t=>el.addEventListener(t,up));el.addEventListener('pointerleave',stop);
  el.addEventListener('click',ev=>{const sb=ev.target.closest('.sb'),sv=ev.target.closest('.sv');if(!sb&&!sv)return;if(held){held=0;return}
    if(sb){const n=+sb.dataset.st;if(dkStep(sb.parentNode.dataset.dk,n))dkBump(sb.parentNode.children[1],n);return}
    const nx=nextSet();if(!nx)return;const x=S.active.ex[nx.xi];if(x.fold){x.fold=false;save();renderTrening()}const i=$(`.sets [data-i="${nx.xi}.${nx.si}.${sv.parentNode.dataset.dk}"]`);if(i)i.focus()});
  /* dwa dotknięcia w 300 ms to drżąca ręka, nie dwie serie; zakończenie treningu czeka chwilę dłużej, bo przycisk właśnie zmienił znaczenie */
  el.addEventListener('click',ev=>{const b=ev.target.closest('.dkgo');if(!b)return;if(performance.now()-dkLast<(b.dataset.a==='finish'?900:300)){ev.stopPropagation();return}dkFlush()},true)}
/* po zapisie serii: puls, ptaszek, lekka wibracja; panel od razu pokazuje następną */
function setSaved(xi,si){dkLast=performance.now();buzz(12);const go=$('#rest .dkgo');if(go){play(go,[{transform:'scale(1)'},{transform:'scale(1.04)'},{transform:'scale(1)'}],'--d-pulse','--e-out');const i=go.firstElementChild;i.classList.add('on');clearTimeout(DK.ok);DK.ok=setTimeout(()=>i.classList.remove('on'),620);tx($('#rest .dksr'),'');setTimeout(()=>tx($('#rest .dksr'),'Seria zapisana'),30)}
  const c=$(`#v-trening [data-a="ck:${xi}.${si}"]`);if(c)c.classList.add('jd');
  const n=$('.sets input.cur'),m=$('main');if(n&&m){const r=n.getBoundingClientRect(),q=m.getBoundingClientRect();if(r.bottom>q.bottom-70||r.top<q.top+60)m.scrollTo({top:m.scrollTop+r.top-q.top-q.height*.4,behavior:rmOn()?'instant':'smooth'})}}
/* rzadkie opcje treningu w jednym miejscu */
function wkMore(){const a=S.active;if(!a)return;const it=(k,t,d,c)=>`<button class="li xmi" data-a="${k}"><span><b${c?' style="color:var(--bad)"':''}>${t}</b>${d?`<small>${d}</small>`:''}</span></button>`;
  sheet(`<h2>${esc(a.title)}</h2><div class="list">${a.ex.length?it('musd','Mięśnie w tym treningu','ile serii na partię'):''}${it('ren','Zmień nazwę','')}${a.ex.length?it('savetpl','Zapisz jako mój trening','będzie na ekranie startowym'):''}${a.ex.length&&coachOn()?it('corefin','Dodaj core na koniec','brzuch, 3 ćwiczenia'):''}${it('drop','Odrzuć trening','',1)}</div>`)}
document.addEventListener('click',ev=>{const b=ev.target.closest('[data-a]');if(!b)return;const [a,arg]=b.dataset.a.split(':');
  if(a==='rpp')restPause();else if(a==='wmore')wkMore();
  else if(a==='dkprev'){const nx=nextSet();if(!nx)return;const pv=npPrev({x:S.active.ex[nx.xi],s:nx.s,j:nx.si,e:nx.e});if(!pv)return;if(nx.e.cv!=='tm')dkSet(nx,'kg',+pv[0]||0);dkSet(nx,'r',pv[1])}
  else if(a==='rirs'){S._rir=S._rir===arg?null:arg;renderTrening()}
  else if(a==='syncx'){CL.hush=1;syncBar()}else if(a==='syncgo'){syncRetry(1)}});

/* ================= brak wysyłki do chmury: widać to od razu, dane są w telefonie ================= */
function syncBar(){const el=$('#syncw');if(!el)return;const bad=!!(typeof sbS!=='undefined'&&sbS&&CL.tone==='bad'&&!CL.hush);el.classList.toggle('on',bad);if(bad&&!el.firstElementChild)el.innerHTML='<span role="status">Nie wysłano do chmury. Wszystko jest zapisane w telefonie.</span><button data-a="syncgo">Ponów</button><button data-a="syncx" aria-label="Ukryj">✕</button>'}
let syncN=0;async function syncRetry(man){if(!sbS||CL.busy)return;if(man)tx($('#syncw [data-a="syncgo"]'),'Wysyłam…');try{if(CL.ok)await cloudPush();else await sbStart(false)}catch(e){}tx($('#syncw [data-a="syncgo"]'),'Ponów');syncBar();if(CL.tone!=='bad'){syncN=0;CL.hush=0}}
window.addEventListener('online',()=>{if(CL.tone==='bad')syncRetry()});
setInterval(()=>{if(CL.tone==='bad'&&navigator.onLine!==false&&!document.hidden&&++syncN%Math.min(15,2**Math.min(4,1+(syncN>>2)))===0)syncRetry()},60000);
