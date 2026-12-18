/* Tarde de Juegos · Salas: cada jugador en su dispositivo.

   Los navegadores se conectan directamente entre sí (WebRTC) con la biblioteca PeerJS (vendor/peerjs.min.js).
   El servicio público de PeerJS solo sirve para que los dispositivos se encuentren; las jugadas van de uno a otro.

   Cómo funciona:
   - Quien crea la sala manda: guarda la partida y reenvía las jugadas a los demás.
   - Todos los dispositivos ejecutan el mismo juego. Solo viajan las decisiones (el dado que sale, la ficha elegida),
     numeradas y en orden, así que todos ven lo mismo.
   - Si alguien se cae, sus jugadores pasan al dispositivo de la sala hasta que vuelva con el mismo enlace.

   Uso desde un juego:  const NET = Sala({game, title, seats(S), begin(S), halt(), leave(), joining(), note(txt)});
*/
(function(){
'use strict';
const BASE=((document.currentScript&&document.currentScript.src)||'').replace(/sala\.js.*$/,'');
const ABC='ABCDEFGHJKLMNPQRSTUVWXYZ', PRE='tardedejuegos-', LOCAL={local:true}, MAXG=8;
const GRACE=12000, SILENCE=20000;      // espera antes de quitarle los jugadores a quien se cae · silencio que se da por caída
const rnd=n=>{const a=new Uint32Array(n);crypto.getRandomValues(a);return a;};
const newCode=()=>{const r=rnd(4);let s='';for(let i=0;i<4;i++) s+=ABC[r[i]%ABC.length];return s;};
const clean=s=>String(s||'').toUpperCase().replace(/[^A-Z]/g,'').slice(0,4);
// Identificador de este dispositivo (de esta pestaña): sirve para devolverle sus jugadores si se cae y vuelve
function devId(){
  let v='';
  try{v=sessionStorage.getItem('tdj-disp')||'';}catch(e){}
  if(!/^d[a-z0-9]{8,24}$/.test(v)){
    const r=rnd(3); v=('d'+r[0].toString(36)+r[1].toString(36)+r[2].toString(36)).slice(0,24);
    try{sessionStorage.setItem('tdj-disp',v);}catch(e){}
  }
  return v;
}
let lib=null;
function loadLib(){
  if(window.Peer) return Promise.resolve();
  if(!lib) lib=new Promise((ok,ko)=>{
    const s=document.createElement('script'); s.src=BASE+'vendor/peerjs.min.js';
    s.onload=()=>window.Peer?ok():ko(new Error('peerjs'));
    s.onerror=()=>{lib=null;ko(new Error('peerjs'));};
    document.head.appendChild(s);
  });
  return lib;
}
// Servidor de emparejamiento: el público de PeerJS, salvo que la página indique otro (se usa en las pruebas)
function srv(){
  // Sin repetidor: PeerJS ya no ofrece el suyo, así que solo hay conexión si la red deja el camino directo
  const o={debug:0,config:{iceServers:[{urls:['stun:stun.l.google.com:19302','stun:stun1.l.google.com:19302','stun:stun.cloudflare.com:3478']}]}}, s=window.__SALA_SRV;
  if(s&&typeof s==='object'){o.host=String(s.host);o.port=+s.port;o.path=String(s.path||'/');o.secure=!!s.secure;}
  return o;
}
let cssDone=false;
function css(){
  if(cssDone) return; cssDone=true;
  const st=document.createElement('style');
  st.textContent=
   '#sala .sala-code{display:inline-block;letter-spacing:.16em;padding:0 .3em 0 .46em;border-radius:12px;background:#fff;border:2px dashed currentColor}'
  +'#sala .sala-status{min-height:1.3em;font-weight:700;margin:6px 0}'
  +'#sala .sala-row{display:flex;align-items:center;gap:8px;margin:6px 0}'
  +'#sala .sala-ico{width:40px;height:40px;border-radius:50%;border:4px solid #888;display:grid;place-items:center;font-size:20px;background:#fff;flex:none}'
  +'#sala .sala-nm{flex:1;min-width:0;font-weight:700;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}'
  +'#sala .sala-st{padding:8px 6px;border-radius:11px;font-weight:700;font-size:14px;background:#fff;color:inherit;border:2px solid rgba(0,0,0,.18);width:150px;flex:none}'
  +'#sala .sala-st.mine{background:#17a673;color:#fff;border-color:#0f7a54}'
  +'#sala .sala-st:disabled{opacity:.6}'
  +'#sala .sala-sec{width:100%;margin-top:8px;padding:9px;border-radius:12px;background:#fff;color:inherit;border:2px solid rgba(0,0,0,.18);font-weight:700;font-size:16px}'
  +'#sala .sala-link{font-size:13px;word-break:break-all;-webkit-user-select:all;user-select:all;background:#fff;border-radius:10px;padding:6px 8px;margin-top:6px}'
  +'#sala .big:disabled{opacity:.5}'
  +'.sala-join{margin-top:10px;text-align:center}'
  +'.sala-join .lnk{background:none;border:0;text-decoration:underline;font:inherit;font-weight:700;font-size:15px;color:inherit;padding:6px}'
  +'.sala-join .row{display:flex;gap:8px;margin-top:6px}'
  +'.sala-join .row[hidden]{display:none}'
  +'.sala-join input{flex:1;min-width:0;text-transform:uppercase;letter-spacing:.2em;text-align:center;font-weight:800;font-size:20px;padding:8px;border-radius:12px;border:2px solid rgba(0,0,0,.2);background:#fff;color:inherit}'
  +'.sala-join .row button{padding:8px 16px;border-radius:12px;font-weight:800;font-size:16px;background:#17a673;color:#fff;border:0}';
  document.head.appendChild(st);
}

window.Sala=function(o){
  const me=devId(), game=String(o.game);
  let peer=null, isHost=false, on=false, phase='', code='', closed=true, ready=false, resuming=false, tries=0;
  let conns={}, hc=null, lastRx=0;                       // anfitrión: dispositivos conectados · invitado: conexión con la sala
  let seats=[], owners=[], back={}, giveBack={}, pend=null, waitMsg='';
  let seq=0, queue=[], waiter=null, hist=[], snapS='', snapSeq=0, arrN=0;
  let retryT=0, beatT=0, statusTxt='', el=null, wasOpen=false, gone={}, tick=0;
  const my=()=>isHost?'H':me;
  const q=s=>el.querySelector(s);
  const note=t=>{try{o.note&&o.note(t);}catch(e){}};

  // ---------------------------------------------------------------- pantalla de la sala
  function ui(){
    if(el) return el;
    css();
    el=document.createElement('div'); el.className='overlay'; el.id='sala'; el.hidden=true;
    el.innerHTML='<div class="sheet"><h2>Sala <span class="sala-code" id="salaCode"></span></h2><p id="salaMsg"></p>'
      +'<div class="sala-status" id="salaStatus" role="status"></div><div id="salaSeats"></div>'
      +'<button class="big" id="salaGo" type="button">Empezar la partida</button>'
      +'<button class="sala-sec" id="salaShare" type="button">Compartir el enlace</button><div class="sala-link" id="salaLink"></div>'
      +'<button class="sala-sec" id="salaOut" type="button"></button></div>';
    document.body.appendChild(el);
    q('#salaGo').onclick=startGame;
    q('#salaShare').onclick=share;
    q('#salaOut').onclick=()=>{leave(true);o.leave&&o.leave();};
    return el;
  }
  const link=()=>location.origin+location.pathname+'?sala='+code;
  function paint(){
    if(!el) return;
    const n=Object.keys(conns).length, lobby=phase==='lobby';
    q('#salaCode').textContent=code||'····';
    q('#salaMsg').textContent=isHost
      ?'Los demás abren el enlace o, dentro del juego, tocan «Unirme a una sala» y escriben el código. Cada uno elige su jugador en su dispositivo; los que nadie elija se juegan en este.'
      :(lobby&&seats.length?'Elige tu jugador. La partida empieza cuando lo diga quien creó la sala.':(waitMsg||''));
    q('#salaStatus').textContent=statusTxt||(isHost&&ready?(n?'Además de este, hay '+n+' dispositivo'+(n>1?'s':'')+' en la sala.':'Todavía no ha entrado nadie.'):'');
    const box=q('#salaSeats'); box.textContent='';
    if(lobby) seats.forEach((s,k)=>{
      const row=document.createElement('div'); row.className='sala-row';
      const ic=document.createElement('span'); ic.className='sala-ico'; ic.textContent=s.ico; ic.style.borderColor=s.col;
      const nm=document.createElement('span'); nm.className='sala-nm'; nm.textContent=s.name;
      const b=document.createElement('button'); b.type='button'; b.className='sala-st';
      const ow=owners[k];
      if(s.cpu){b.textContent='Máquina';b.disabled=true;}
      else if(ow===my()){b.textContent='En este ✓';b.classList.add('mine');b.setAttribute('aria-label',s.name+': se juega en este dispositivo. Tocar para soltarlo.');b.onclick=()=>pick(k,false);}
      else if(ow==null){b.textContent='Elegir';b.setAttribute('aria-label','Jugar con '+s.name+' en este dispositivo');b.onclick=()=>pick(k,true);}
      else{b.textContent='En otro dispositivo';b.disabled=true;}
      row.appendChild(ic); row.appendChild(nm); row.appendChild(b); box.appendChild(row);
    });
    q('#salaGo').hidden=!(isHost&&lobby&&pend); q('#salaGo').disabled=!ready;
    q('#salaShare').hidden=q('#salaLink').hidden=!(isHost&&ready);
    q('#salaLink').textContent=code?link():'';
    q('#salaOut').textContent=isHost?'Cerrar la sala':'Salir de la sala';
  }
  function show(){ui();paint();el.hidden=false;}
  function hide(){if(el) el.hidden=true;}
  function setStatus(t){statusTxt=t||'';paint();}
  function share(){
    const url=link(), manual=()=>setStatus('Copia el enlace de abajo y envíalo.');
    const copy=()=>{
      if(navigator.clipboard&&navigator.clipboard.writeText) navigator.clipboard.writeText(url).then(()=>setStatus('Enlace copiado. Pégalo en un mensaje.'),manual);
      else manual();
    };
    if(navigator.share){
      try{navigator.share({title:o.title,text:'Entra a jugar a '+o.title+'. Código de la sala: '+code,url}).catch(e=>{if(!e||e.name!=='AbortError') copy();});}
      catch(e){copy();}
    }else copy();
  }
  function pick(k,want){
    if(phase!=='lobby') return;
    if(isHost) claim('H',k,want);
    else if(hc&&hc.open) hc.send({t:'seat',k,on:want});
  }
  function setUrl(c){
    try{history.replaceState(null,'',location.pathname+(c?'?sala='+c:'')+location.hash);}catch(e){}
  }

  // ---------------------------------------------------------------- el hilo de jugadas
  function resetFlow(){seq=0;queue=[];hist=[];snapSeq=0;arrN=0;cancel();}
  function cancel(){if(waiter){const w=waiter;waiter=null;w.res(null);}}
  function deliver(d){
    if(waiter){const w=waiter;waiter=null;seq++;w.res(d);}
    else queue.push(d);
  }
  // Siguiente decisión del jugador pi: la que llegue por la red, o LOCAL si le toca decidir a este dispositivo.
  function next(pi){
    if(queue.length){seq++;return Promise.resolve(queue.shift());}
    if(owners[pi]===my()) return Promise.resolve(LOCAL);
    cancel();
    return new Promise(res=>{waiter={pi,res};});
  }
  // Este dispositivo ha decidido algo: se numera y se reparte
  function put(d){
    const n=seq++;
    if(isHost){hist.push({n,d});arrN=n+1;bcast({t:'in',n,d});}
    else if(hc&&hc.open){try{hc.send({t:'in',n,d});}catch(e){}}
  }

  // ---------------------------------------------------------------- anfitrión
  function sendTo(id,m){const x=conns[id]; if(x&&x.c.open){try{x.c.send(m);}catch(e){}}}
  function bcast(m,except){Object.keys(conns).forEach(id=>{if(id!==except) sendTo(id,m);});}
  const lobbyMsg=()=>({t:'lobby',seats:phase==='lobby'?seats:[],owners:phase==='lobby'?owners:[],wait:phase==='lobby'?'':'Quien creó la sala está preparando otra partida.'});
  function create(S){
    isHost=true; on=true; phase='lobby'; pend=S; waitMsg='';
    const prev=owners; seats=o.seats(S);
    owners=seats.map((s,k)=>s.cpu?'H':(prev[k]&&prev[k]!=='H'&&conns[prev[k]]?prev[k]:null));
    if(!owners.some((x,k)=>x==='H'&&!seats[k].cpu)){const k=owners.indexOf(null); if(k>=0) owners[k]='H';}
    back={}; giveBack={}; resetFlow();
    if(!peer||peer.destroyed){closed=false;ready=false;wasOpen=false;resuming=false;tries=0;code=newCode();conns={};openHost();}
    else bcast(lobbyMsg());
    show();
  }
  function openHost(){
    setStatus(resuming?'Recuperando la sala…':'Abriendo la sala…');
    loadLib().then(()=>{
      if(closed||!isHost) return;
      const p=peer=new window.Peer(PRE+game+'-'+code,srv());
      p.on('open',()=>{
        if(peer!==p) return;
        const again=wasOpen;
        ready=true; wasOpen=true; tries=0; setStatus(''); beat();
        if(phase==='game'&&!again) note('Sala '+code+' abierta. Los demás pueden volver con el mismo enlace.');
      });
      p.on('connection',c=>{if(peer===p) hostConn(c);});
      p.on('disconnected',()=>{setTimeout(()=>{if(peer===p&&!closed&&!p.destroyed){try{p.reconnect();}catch(e){}}},2000);});
      p.on('error',e=>{
        if(peer!==p||closed) return;
        const t=e&&e.type;
        // Con la sala ya abierta, un fallo del servicio que presenta a los dispositivos no afecta a los que ya están
        // conectados entre sí: se conserva todo y el latido vuelve a intentar el contacto con el servicio.
        if(wasOpen) return;
        if(t==='unavailable-id'){                 // el código está en uso (o es nuestra sala anterior, que aún no ha caducado)
          try{p.destroy();}catch(_){}
          peer=null; ready=false;
          if(resuming&&tries++<15){retryT=setTimeout(openHost,3000);return;}
          if(resuming){resuming=false;note('No se ha podido recuperar la sala anterior. Se abre otra con un código nuevo.');}
          code=newCode(); openHost();
        }else if(!ready){
          try{p.destroy();}catch(_){}
          peer=null;
          setStatus('No hay conexión con el servicio que pone en contacto los dispositivos. Reintentando…');
          retryT=setTimeout(openHost,4000);
        }
      });
    },()=>setStatus('No se ha podido cargar lo necesario para abrir la sala. Comprueba la conexión.'));
  }
  function hostConn(c){
    let id='';
    c.on('data',m=>{
      if(!m||typeof m!=='object') return;
      if(m.t==='hi'){
        const v=String(m.id||'');
        if(!/^d[a-z0-9]{8,24}$/.test(v)) return;
        if(!conns[v]&&Object.keys(conns).length>=MAXG){try{c.send({t:'full'});}catch(e){} return;}
        const old=conns[v]; id=v; conns[id]={c,last:Date.now()};
        if(old&&old.c!==c){try{old.c.close();}catch(e){}}
        welcome(id); return;
      }
      if(!id||!conns[id]||conns[id].c!==c) return;
      conns[id].last=Date.now();
      if(m.t==='seat') claim(id,m.k|0,!!m.on);
      else if(m.t==='in') hostIn(id,m);
      else if(m.t==='sync'){if(phase==='game') sendStart(id); else sendTo(id,lobbyMsg());}
      else if(m.t==='bye') drop(id,c);
    });
    c.on('close',()=>{if(id) drop(id,c);});
    c.on('error',()=>{if(id&&!c.open) drop(id,c);});
  }
  function welcome(id){
    if(gone[id]){clearTimeout(gone[id]);delete gone[id];}
    if(phase==='game'){
      if(Object.keys(back).some(k=>back[k]===id)) giveBack[id]=1;      // recuperará sus jugadores al empezar el siguiente turno
      sendStart(id); note('Ha entrado un dispositivo en la sala.');
    }else sendTo(id,lobbyMsg());
    paint();
  }
  function claim(id,k,want){
    if(phase!=='lobby'||!seats[k]||seats[k].cpu) return;
    if(want&&owners[k]==null) owners[k]=id;
    else if(!want&&owners[k]===id) owners[k]=null;
    else return;
    bcast(lobbyMsg()); paint();
  }
  function drop(id,c){
    if(!conns[id]||conns[id].c!==c) return;
    delete conns[id]; delete giveBack[id];
    try{c.close();}catch(e){}
    if(phase==='lobby'){
      owners=owners.map(x=>x===id?null:x); bcast(lobbyMsg());
    }else if(phase==='game'&&owners.indexOf(id)>=0){
      note('Un dispositivo ha perdido la conexión. Se le espera unos segundos…');
      clearTimeout(gone[id]); gone[id]=setTimeout(()=>takeOver(id),GRACE);
    }
    paint();
  }
  // No ha vuelto a tiempo: sus jugadores se llevan desde este dispositivo hasta que vuelva
  function takeOver(id){
    delete gone[id];
    if(closed||!isHost||phase!=='game'||conns[id]) return;
    let took=false;
    owners.forEach((x,k)=>{if(x===id){back[k]=id;owners[k]='H';took=true;}});
    if(!took) return;
    bcast({t:'own',owners:owners.slice()});
    note('No ha vuelto: sus jugadores se llevan desde este dispositivo hasta que vuelva.');
    if(waiter&&owners[waiter.pi]==='H'){const w=waiter;waiter=null;w.res(LOCAL);}
  }
  function startGame(){
    if(!isHost||!ready||!pend||phase!=='lobby') return;
    owners=owners.map(x=>x==null?'H':x);
    const S=pend; pend=null;
    S.net={code,owners:owners.slice()};
    phase='game'; resetFlow(); snapS=JSON.stringify(S);
    Object.keys(conns).forEach(sendStart);
    hide(); o.begin(S);
  }
  function sendStart(id){
    if(!snapS) return;
    sendTo(id,{t:'start',S:JSON.parse(snapS),seq:snapSeq,inputs:hist.slice(),owners:owners.slice()});
  }
  function hostIn(id,m){
    // Solo vale la jugada que toca, y solo de un dispositivo que lleve algún jugador; si no, se le reenvía la partida
    if(phase!=='game'||m.n!==arrN||!m.d||typeof m.d!=='object'||owners.indexOf(id)<0){if(phase==='game') sendStart(id);return;}
    hist.push({n:m.n,d:m.d}); arrN++;
    bcast({t:'in',n:m.n,d:m.d},id);
    deliver(m.d);
  }
  // Al empezar cada turno: se guarda la partida tal cual está y se devuelven los jugadores a quien haya vuelto
  function snap(S){
    if(!isHost||phase!=='game') return;
    const returned=[];
    Object.keys(giveBack).forEach(id=>{
      if(!conns[id]) return;
      let any=false;
      owners.forEach((x,k)=>{if(back[k]===id){owners[k]=id;delete back[k];any=true;}});
      if(any) returned.push(id);
    });
    giveBack={};
    S.net={code,owners:owners.map((x,k)=>back[k]||x)};
    snapS=JSON.stringify(S); snapSeq=seq; hist=hist.filter(e=>e.n>=seq);
    if(returned.length){
      bcast({t:'own',owners:owners.slice()});
      returned.forEach(sendStart);
      note('Ha vuelto un dispositivo y recupera sus jugadores.');
    }
  }
  // La página de quien creó la sala se ha recargado con la partida guardada: se reabre la misma sala
  function resume(S){
    if(!S||!S.net||typeof S.net!=='object') return false;
    isHost=true; on=true; phase='game'; closed=false; ready=false; wasOpen=false; resuming=true; tries=0; conns={};
    code=clean(S.net.code); if(code.length!==4){code=newCode();resuming=false;}
    seats=o.seats(S); back={}; giveBack={}; pend=null;
    const ow=Array.isArray(S.net.owners)?S.net.owners:[];
    owners=seats.map((s,k)=>{if(!s.cpu&&typeof ow[k]==='string'&&ow[k]!=='H') back[k]=ow[k]; return 'H';});
    resetFlow(); snapS=JSON.stringify(S);
    ui(); openHost();
    return true;
  }
  // Quien creó la sala vuelve a la preparación: los demás esperan sin salir de la sala
  function pause(){
    if(!isHost||!on) return;
    phase='idle'; pend=null; snapS=''; resetFlow(); hide();
    bcast(lobbyMsg());
  }

  // ---------------------------------------------------------------- invitado
  function join(c){
    c=clean(c); if(c.length!==4) return false;
    if(on) leave(true);
    isHost=false; on=true; phase='join'; code=c; closed=false; seats=[]; owners=[]; waitMsg=''; resetFlow();
    try{o.joining&&o.joining();}catch(e){}
    show(); setStatus('Conectando con la sala '+code+'…');
    connect();
    return true;
  }
  function connect(){
    clearTimeout(retryT);
    loadLib().then(()=>{
      if(closed||isHost) return;
      if(peer&&!peer.destroyed){
        if(peer.open){dial();return;}
        if(!peer.disconnected){retryT=setTimeout(connect,3000);return;}       // aún está haciendo el primer contacto
        try{peer.destroy();}catch(e){}                                         // sin contacto con el servicio: se empieza de cero
        peer=null;
      }
      const p=peer=new window.Peer(srv());
      p.on('open',()=>{if(peer===p&&!closed){beat();dial();}});
      p.on('disconnected',()=>{setTimeout(()=>{if(peer===p&&!closed&&!p.destroyed){try{p.reconnect();}catch(e){}}},2000);});
      p.on('error',e=>{
        if(peer!==p||closed) return;
        const t=e&&e.type;
        if(t==='peer-unavailable'){
          if(hc&&!hc.open) hc=null;
          down(phase==='join'?'No encuentro la sala '+code+'. Comprueba el código y que quien la creó siga con el juego abierto. Sigo intentándolo…':'');
          retryT=setTimeout(connect,4000);
        }else if(hc&&hc.open){
          /* la partida va de dispositivo a dispositivo: sigue aunque falle ese servicio; el latido lo reintenta */
        }else if(!p.open){
          try{p.destroy();}catch(_){}
          peer=null;
          down('No hay conexión con el servicio que pone en contacto los dispositivos. Reintentando…');
          retryT=setTimeout(connect,4000);
        }
      });
    },()=>setStatus('No se ha podido cargar lo necesario para entrar en la sala. Comprueba la conexión.'));
  }
  function dial(){
    if(closed||isHost||!peer||!peer.open||(hc&&hc.open)) return;
    const c=hc=peer.connect(PRE+game+'-'+code,{reliable:true,serialization:'json'});
    let ok=false;
    c.on('open',()=>{if(hc!==c) return; ok=true; lastRx=Date.now(); try{c.send({t:'hi',id:me});}catch(e){}});
    c.on('data',m=>{if(hc===c) guestMsg(m);});
    c.on('close',()=>lost(c));
    c.on('error',()=>{if(!c.open) lost(c);});
    setTimeout(()=>{if(!ok) lost(c,true);},12000);
  }
  function down(txt){
    const t=txt||'Se ha perdido la conexión con la sala. Reintentando…';
    if(phase==='game') note(t);
    setStatus(t);
  }
  // stuck: la sala existe, pero los dos dispositivos no han conseguido un camino directo entre ellos
  function lost(c,stuck){
    if(hc!==c||closed) return;
    hc=null; try{c.close();}catch(e){}
    down(stuck?'La sala '+code+' existe, pero la red no deja conectar directamente con ese dispositivo. Suele pasar con datos móviles o wifi de empresa: probad los dos en la misma wifi de casa. Sigo intentándolo…':'');
    clearTimeout(retryT); retryT=setTimeout(connect,3000);
  }
  function guestMsg(m){
    if(!m||typeof m!=='object') return;
    lastRx=Date.now();
    if(m.t==='lobby'){
      const was=phase;
      phase='lobby'; statusTxt='';
      seats=(Array.isArray(m.seats)?m.seats:[]).slice(0,6).map(s=>({name:String((s&&s.name)||'').slice(0,16),ico:String((s&&s.ico)||'').slice(0,4),col:/^#[0-9a-f]{3,8}$/i.test(s&&s.col)?s.col:'#888',cpu:!!(s&&s.cpu)}));
      owners=(Array.isArray(m.owners)?m.owners:[]).slice(0,6).map(x=>typeof x==='string'?x:null);
      waitMsg=typeof m.wait==='string'?m.wait.slice(0,120):'';
      resetFlow(); setUrl(code);
      if(was==='game'){try{o.halt&&o.halt();}catch(e){}}
      show();
    }else if(m.t==='start'){
      if(!m.S||typeof m.S!=='object'||!Array.isArray(m.owners)||!Array.isArray(m.inputs)) return;
      const first=phase!=='game';
      phase='game'; statusTxt=''; owners=m.owners.slice(0,6); cancel();
      seq=m.seq|0;
      queue=m.inputs.filter(e=>e&&e.n>=seq&&e.d&&typeof e.d==='object').sort((a,b)=>a.n-b.n).map(e=>e.d);
      setUrl(code); hide();
      try{o.begin(m.S);}catch(e){}
      if(!first) note('Partida puesta al día con la sala.');
    }else if(m.t==='in'){
      if(phase!=='game'||!m.d||typeof m.d!=='object') return;
      const want=seq+queue.length;
      if(m.n===want) deliver(m.d);
      else if(m.n>want&&hc&&hc.open){try{hc.send({t:'sync'});}catch(e){}}      // falta alguna jugada: se pide la partida entera
    }else if(m.t==='own'){
      if(Array.isArray(m.owners)) owners=m.owners.slice(0,6);
    }else if(m.t==='bye'){
      leave(false); note('Quien creó la sala la ha cerrado.'); o.leave&&o.leave();
    }else if(m.t==='full'){
      setStatus('La sala está llena.');
    }
  }

  // ---------------------------------------------------------------- común
  // Latido: cada pocos segundos se avisa de que se sigue ahí; quien calla demasiado se da por caído
  function beat(){
    clearInterval(beatT);
    beatT=setInterval(()=>{
      if(closed) return;
      const now=Date.now();
      if(isHost) Object.keys(conns).forEach(id=>{const x=conns[id]; if(now-x.last>SILENCE) drop(id,x.c); else sendTo(id,{t:'ping'});});
      else if(hc&&hc.open){ if(now-lastRx>SILENCE) lost(hc); else{try{hc.send({t:'ping'});}catch(e){}} }
      if(++tick%3===0&&peer&&peer.disconnected&&!peer.destroyed&&(isHost||(hc&&hc.open))){try{peer.reconnect();}catch(e){}}
    },4000);
  }
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden||closed) return;
    if(isHost){if(peer&&peer.disconnected&&!peer.destroyed){try{peer.reconnect();}catch(e){}}}
    else if(!hc) connect();
  });
  function leave(tell){
    if(!on) return;
    if(tell){ if(isHost) bcast({t:'bye'}); else if(hc&&hc.open){try{hc.send({t:'bye'});}catch(e){}} }
    closed=true; on=false; phase=''; clearTimeout(retryT); clearInterval(beatT);
    Object.keys(gone).forEach(id=>clearTimeout(gone[id])); gone={}; wasOpen=false;
    const p=peer; peer=null; hc=null; conns={}; ready=false;
    if(p) setTimeout(()=>{try{p.destroy();}catch(e){}},400);              // un momento para que salga el aviso
    owners=[]; seats=[]; back={}; giveBack={}; pend=null; snapS=''; statusTxt=''; resetFlow();
    if(!isHost) setUrl('');
    isHost=false; hide();
  }
  function auto(){
    let c='';
    try{c=clean(new URLSearchParams(location.search).get('sala'));}catch(e){}
    return c.length===4&&join(c);
  }
  function joinBox(box){
    if(!box) return;
    css(); box.className='sala-join'; box.textContent='';
    const b=document.createElement('button'); b.type='button'; b.className='lnk'; b.textContent='¿Te han pasado un código? Unirme a una sala';
    const row=document.createElement('div'); row.className='row'; row.hidden=true;
    const inp=document.createElement('input'); inp.maxLength=4; inp.placeholder='ABCD'; inp.autocomplete='off'; inp.spellcheck=false;
    inp.setAttribute('autocapitalize','characters'); inp.setAttribute('aria-label','Código de la sala, cuatro letras');
    const go=document.createElement('button'); go.type='button'; go.textContent='Entrar';
    const enter=()=>{if(!join(inp.value)) inp.focus();};
    b.onclick=()=>{row.hidden=!row.hidden; if(!row.hidden) inp.focus();};
    go.onclick=enter; inp.onkeydown=e=>{if(e.key==='Enter') enter();};
    row.appendChild(inp); row.appendChild(go); box.appendChild(b); box.appendChild(row);
  }

  return {LOCAL, on:()=>on, host:()=>isHost, playing:()=>on&&phase==='game', code:()=>code, mine:pi=>owners[pi]===my(),
          next, put, snap, create, resume, pause, join, auto, leave, show, joinBox};
};
})();
