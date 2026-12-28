/* ===== warstwa natywna: timer przerwy jako powiadomienie systemowe (działa przy zablokowanym ekranie) ===== */
(function(){
  const C=window.Capacitor; if(!C||!C.isNativePlatform||!C.isNativePlatform())return;
  const LN=C.Plugins&&C.Plugins.LocalNotifications; if(!LN)return;
  const ID=4242; let sched=0, asked=false;
  async function ensure(){
    try{
      if(!asked){asked=true;const p=await LN.checkPermissions();if(p.display!=='granted')await LN.requestPermissions();
        try{await LN.createChannel({id:'rest',name:'Koniec przerwy',description:'Powiadomienie, gdy przerwa między seriami się kończy',importance:5,visibility:1,vibration:true,sound:'default'});await LN.createChannel({id:'rest_low',name:'Koniec przerwy bez dźwięku',importance:2,visibility:1})}catch(e){}
        try{const x=await LN.checkExactNotificationSetting();if(x.exact_alarm!=='granted'){toast('<b>Włącz dokładne alarmy</b><br>Bez tego powiadomienie o końcu przerwy może się spóźnić.');await LN.changeExactNotificationSetting()}}catch(e){}}
      return true}catch(e){return false}
  }
  const RT=C.Plugins&&C.Plugins.RestTimer;
  if(RT){
    // minutnik na ekranie blokady: odliczanie, +15 s i Pomiń działają bez otwierania aplikacji
    let sent=0,sentQ=false,skipSeen=0;
    setInterval(async()=>{
      if(!timer){if(sent){sent=0;try{await RT.stop()}catch(e){}}return}
      // koniec przerwy: przy otwartej aplikacji alarm gra w aplikacji, przy schowanej zostaje powiadomienie systemowe
      if(timer.done||timer.end<=Date.now()+500){if(sent&&!document.hidden&&timer.end<=Date.now()){sent=0;setTimeout(()=>{RT.stop().catch(()=>{})},1500)}return}
      const quiet=S.set.snd===0;if(sent===timer.end&&sentQ===quiet)return;sent=timer.end;sentQ=quiet;if(!(await ensure()))return;
      try{await RT.start({end:timer.end,label:timer.label||'',quiet})}catch(e){}
    },800);
    // po powrocie do aplikacji przejmij zmiany z ekranu blokady
    document.addEventListener('visibilitychange',async()=>{if(document.hidden||!timer)return;try{const r=await RT.get();
      if(r.skipped&&r.skipped>skipSeen&&r.skipped>timer.end-timer.total*1000){skipSeen=r.skipped;timer=null;sent=0;tick();return}
      if(r.end>0&&Math.abs(r.end-timer.end)>900){const d=Math.round((r.end-timer.end)/1000);timer.end=r.end;timer.total+=d;sent=r.end;tick()}}catch(e){}});
    return;
  }
  async function schedule(){
    if(!timer||timer.done||timer.end<=Date.now()+500){if(sched){sched=0;try{await LN.cancel({notifications:[{id:ID}]})}catch(e){}}return}
    if(sched===timer.end)return; sched=timer.end;
    if(!(await ensure()))return;
    try{await LN.cancel({notifications:[{id:ID}]});
      await LN.schedule({notifications:[{id:ID,title:'Przerwa skończona',body:timer.label?'Następna seria: '+timer.label:'Czas na następną serię',schedule:{at:new Date(timer.end),allowWhileIdle:true},channelId:S.set.snd===0?'rest_low':'rest'}]})}catch(e){}
  }
  setInterval(schedule,800);
})();

/* ===== kopia danych w pamięci aplikacji (Preferences): dane przetrwają aktualizację i ewentualne wyczyszczenie WebView ===== */
(function(){
  const C=window.Capacitor; if(!C||!C.isNativePlatform||!C.isNativePlatform())return;
  const P=C.Plugins&&C.Plugins.Preferences; if(!P)return;
  const K='forge_v1', V='__VERSION__';
  const n=j=>{try{const o=JSON.parse(j);return (o.user||[]).length+(o.body||[]).length}catch(e){return 0}};
  // przywrócenie tylko przy faktycznej utracie: w WebView nie ma danych albo są puste, a kopia je ma
  P.get({key:K}).then(r=>{const saved=r&&r.value,cur=localStorage.getItem(K);
    if(saved&&n(saved)>0&&(!cur||n(cur)===0)&&sessionStorage.getItem('forge_restored')!=='1'){localStorage.setItem(K,saved);sessionStorage.setItem('forge_restored','1');location.reload();return}
    if(cur&&!saved)P.set({key:K,value:cur});
    try{if(S.set.ver&&S.set.ver!==V&&typeof toast==='function')toast('<b>Forge '+V+'</b><br>Aplikacja zaktualizowana, dane są na miejscu.');if(S.set.ver!==V){S.set.ver=V;save()}}catch(e){}
  }).catch(()=>{});
  // zapis: każda zmiana danych trafia też do kopii (z opóźnieniem, żeby nie pisać przy każdym znaku)
  let t=0; const orig=Storage.prototype.setItem;
  Storage.prototype.setItem=function(k,v){orig.call(this,k,v);if(this===localStorage&&k===K){clearTimeout(t);t=setTimeout(()=>{P.set({key:K,value:v}).catch(()=>{})},800)}};
  document.addEventListener('visibilitychange',()=>{if(document.hidden){const v=localStorage.getItem(K);if(v)P.set({key:K,value:v}).catch(()=>{})}});
})();

/* ===== aktualizacje APK: pytamy tylko o wydania oznaczone w update.json (nie o każdą drobną wersję) ===== */
(function(){
  const C=window.Capacitor; if(!C||!C.isNativePlatform||!C.isNativePlatform())return;
  const V='__VERSION__', URL='https://linkfour.github.io/forge-training-app/update.json';
  const num=v=>String(v||'0').split('.').map(x=>parseInt(x,10)||0);
  const newer=(a,b)=>{const x=num(a),y=num(b);for(let i=0;i<3;i++){if((x[i]||0)!==(y[i]||0))return (x[i]||0)>(y[i]||0)}return false};
  const esc2=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  function show(u){
    const must=u.min&&newer(u.min,V), apk=/^https:\/\/github\.com\/LinkFour\/forge-training-app\/releases\//.test(u.apk||'')?u.apk:'https://github.com/LinkFour/forge-training-app/releases/latest';
    sheet(`<h2>Nowa wersja ${esc2(u.v)}</h2><div class="sub" style="margin-bottom:10px">Masz ${esc2(V)}. ${must?'Ta aktualizacja jest wymagana, żeby konto i Znajomi działały poprawnie.':'Twoje dane zostaną na miejscu.'}</div>
      ${(u.notes||[]).length?`<div class="list" style="margin-bottom:14px">${u.notes.slice(0,6).map(n=>`<div class="li" style="padding:8px 2px">${esc2(n)}</div>`).join('')}</div>`:''}
      <button class="btn" style="width:100%" id="upd_go">Pobierz aktualizację</button>
      <div class="row" style="gap:8px;margin-top:8px"><button class="btn ghost" style="flex:1" id="upd_later">Później</button>${must?'':'<button class="btn ghost" style="flex:1" id="upd_skip">Pomiń tę wersję</button>'}</div>
      <div class="sub" id="upd_hint" style="margin-top:10px">Aktualizacja pobierze się w aplikacji, a potem Android zapyta o instalację.</div>`);
    const UP=C.Plugins&&C.Plugins.Updater,go=document.getElementById('upd_go'),hint=document.getElementById('upd_hint');
    let ready=false,busy=false,wait=false;
    document.addEventListener('visibilitychange',()=>{if(!document.hidden&&wait&&document.getElementById('upd_go')){wait=false;inst()}});
    const inst=async()=>{try{const r=await UP.install();if(r&&r.perm){wait=true;go.textContent='Zainstaluj';hint.textContent='Pozwól Forge instalować aplikacje, wróć tutaj i dotknij „Zainstaluj”.'}}catch(e){location.href=apk}};
    go.onclick=async()=>{
      if(!UP){location.href=apk;return}
      if(ready){inst();return}
      if(busy)return;busy=true;go.textContent='Pobieranie… 0%';hint.textContent='Nie zamykaj aplikacji, to potrwa chwilę.';
      let h=null;try{h=await UP.addListener('progress',x=>{go.textContent='Pobieranie… '+Math.round(x.p*100)+'%'})}catch(e){}
      try{await UP.download({url:apk});ready=true;go.textContent='Zainstaluj';hint.textContent='Dane zostaną na miejscu.';inst()}
      catch(e){go.textContent='Spróbuj ponownie';hint.textContent='Nie udało się pobrać. Sprawdź internet.'}
      finally{busy=false;try{h&&h.remove()}catch(e){}}};
    document.getElementById('upd_later').onclick=()=>closeSheet();
    const sk=document.getElementById('upd_skip');if(sk)sk.onclick=()=>{try{S.set.updSkip=u.v;save()}catch(e){}closeSheet()};
  }
  setTimeout(()=>{fetch(URL,{cache:'no-store'}).then(r=>r.ok?r.json():null).then(u=>{
    if(!u||!u.v||!newer(u.v,V))return;
    if(!(u.min&&newer(u.min,V))&&S.set.updSkip===u.v)return;
    if(document.querySelector('#sheet.on'))return;
    show(u)}).catch(()=>{})},2500);
})();

/* ===== przypomnienie o celu tygodnia (4.9): lokalne powiadomienie, bez serwera ===== */
(function(){
  const C=window.Capacitor; if(!C||!C.isNativePlatform||!C.isNativePlatform())return;
  const LN=C.Plugins&&C.Plugins.LocalNotifications; if(!LN)return;
  const ID=4300;let last='';
  async function run(ask){
    try{
      if(!S.set.rem){if(last!=='off'){last='off';await LN.cancel({notifications:[{id:ID}]})}return}
      if(ask){const p=await LN.checkPermissions();if(p.display!=='granted'){const r=await LN.requestPermissions();if(r.display!=='granted'){S.set.rem=0;save();if(typeof renderWiecej==='function')renderWiecej();toast('Bez zgody na powiadomienia przypomnienie nie zadziała.');return}}
        try{await LN.createChannel({id:'remind',name:'Przypomnienia',description:'Przypomnienie, gdy pod koniec tygodnia brakuje treningów do celu',importance:3})}catch(e){}}
      const p=remindPlan(),key=p?p.at+'|'+p.body:'none';if(key===last)return;last=key;
      await LN.cancel({notifications:[{id:ID}]});
      if(p)await LN.schedule({notifications:[{id:ID,title:'Forge',body:p.body,schedule:{at:new Date(p.at),allowWhileIdle:true},channelId:'remind'}]});
    }catch(e){}
  }
  window.forgeRemind=run;
  setTimeout(()=>run(false),3000);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)run(false)});
})();

/* ===== widżety na ekranie głównym (4.15): aplikacja rysuje je w rozmiarze z telefonu (wgDraw) i oddaje jako obrazki.
   Dwie wersje: na teraz i od najbliższego poniedziałku. Odświeżane po zmianach, przy wyjściu z aplikacji i co minutę, gdy coś się zmieniło. ===== */
(function(){
  const C=window.Capacitor; if(!C||!C.isNativePlatform||!C.isNativePlatform())return;
  const W=C.Plugins&&C.Plugins.Widget; if(!W||!W.sizes)return;
  let last='',busy=false;
  const push=async()=>{if(busy||typeof wgDraw!=='function')return;busy=true;try{
    const z=await W.sizes();const its=(z&&z.items)||[];if(!its.length){last='';return}
    const a=wgData(),b=wgData(true),k=Math.min(3,Math.max(1.5,+z.density||2.5));
    const key=JSON.stringify([a,b,its,k,new Date().toDateString()]);if(key===last)return;
    const items=[];
    for(const it of its){const kind=it.h<100?'c':it.kind,img=async d=>(await wgDraw(kind,it.w,it.h,k,d)).toDataURL('image/webp',.92).split(',')[1];
      items.push({id:it.id,a:await img(a),b:await img(b)})}
    const sw=new Date(mondayKey(Date.now())+'T00:00:00').getTime()+7*864e5;
    await W.render({items,sw});last=key;
  }catch(e){}finally{busy=false}};
  window.forgeWidgets=()=>{last='';push()};
  setTimeout(push,2500);setInterval(push,60000);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)push();else setTimeout(push,800)});
  // przycisk w widżecie: Start (następny trening z planu), Wróć (trwający) albo zakładka Trening
  const act=x=>{if(x!=='start')return;try{if(!S.active&&progState())progStart();location.hash='#trening';route()}catch(e){location.hash='#trening'}};
  W.addListener('action',e=>act(e&&e.a));
  setTimeout(()=>W.take().then(r=>act(r&&r.a)).catch(()=>{}),1200);
})();

/* ===== 4.13: powiadomienia push od znajomych (Firebase). Tylko gdy APK zbudowano z google-services.json ===== */
(function(){
  const C=window.Capacitor; if(!C||!C.isNativePlatform||!C.isNativePlatform())return;
  const PN=C.Plugins&&C.Plugins.PushNotifications; if(!PN||!'__PUSH__')return;
  const TK='forge_push_tok';let tok=localStorage.getItem(TK)||'',ready=false,want=null;
  const send=async()=>{if(!tok||!want||typeof sbRest!=='function'||!sbS)return;try{await sbRest('POST','rpc/push_reg',{p_token:tok,p_kinds:want})}catch(e){}};
  PN.addListener('registration',t=>{tok=t.value;localStorage.setItem(TK,tok);send()});
  PN.addListener('registrationError',()=>{});
  // aplikacja otwarta: pokazujemy dymek w aplikacji i odświeżamy Znajomych
  PN.addListener('pushNotificationReceived',n=>{try{if(typeof FR!=='undefined')FR.t=0;toast('<b>'+esc(n.title||'Forge')+'</b>'+(n.body?'<br>'+esc(n.body):''));if(location.hash==='#znajomi')route()}catch(e){}});
  // dotknięcie powiadomienia: otwieramy właściwą zakładkę
  PN.addListener('pushNotificationActionPerformed',a=>{try{const u=a.notification&&a.notification.data&&a.notification.data.url;if(typeof FR!=='undefined')FR.t=0;location.hash=/^#[a-z]+$/.test(u||'')?u:'#znajomi';route()}catch(e){}});
  window.forgePush={
    async on(kinds){want=kinds;
      try{let p=await PN.checkPermissions();if(p.receive==='prompt'||p.receive==='prompt-with-rationale')p=await PN.requestPermissions();if(p.receive!=='granted')return false;
        if(!ready){ready=true;try{await PN.createChannel({id:'social',name:'Znajomi',description:'Zaproszenia, komentarze, reakcje i doping',importance:4,visibility:1})}catch(e){}await PN.register()}
        else await send();return true}catch(e){return false}},
    async off(){want=null;if(tok&&typeof sbRest==='function'&&sbS){try{await sbRest('POST','rpc/push_unreg',{p_token:tok})}catch(e){}}},
    async perm(){try{return (await PN.checkPermissions()).receive}catch(e){return 'denied'}}
  };
  setTimeout(()=>{try{pushSync()}catch(e){}},1500);
})();
