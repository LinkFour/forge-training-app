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
