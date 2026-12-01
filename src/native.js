/* ===== warstwa natywna: timer przerwy jako powiadomienie systemowe (działa przy zablokowanym ekranie) ===== */
(function(){
  const C=window.Capacitor; if(!C||!C.isNativePlatform||!C.isNativePlatform())return;
  const LN=C.Plugins&&C.Plugins.LocalNotifications; if(!LN)return;
  const ID=4242; let sched=0, asked=false;
  async function ensure(){
    try{
      if(!asked){asked=true;const p=await LN.checkPermissions();if(p.display!=='granted')await LN.requestPermissions();
        try{await LN.createChannel({id:'rest',name:'Koniec przerwy',description:'Powiadomienie, gdy przerwa między seriami się kończy',importance:5,visibility:1,vibration:true,sound:'default'})}catch(e){}
        try{const x=await LN.checkExactNotificationSetting();if(x.exact_alarm!=='granted'){toast('<b>Włącz dokładne alarmy</b><br>Bez tego powiadomienie o końcu przerwy może się spóźnić.');await LN.changeExactNotificationSetting()}}catch(e){}}
      return true}catch(e){return false}
  }
  async function schedule(){
    if(!timer||timer.done||timer.end<=Date.now()+500){if(sched){sched=0;try{await LN.cancel({notifications:[{id:ID}]})}catch(e){}}return}
    if(sched===timer.end)return; sched=timer.end;
    if(!(await ensure()))return;
    try{await LN.cancel({notifications:[{id:ID}]});
      await LN.schedule({notifications:[{id:ID,title:'Przerwa skończona',body:timer.label?'Następna seria: '+timer.label:'Czas na następną serię',schedule:{at:new Date(timer.end),allowWhileIdle:true},channelId:'rest'}]})}catch(e){}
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
