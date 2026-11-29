(() => {
'use strict';
const E=window.Evo,P=window.Pixel,$=s=>document.getElementById(s);
const paths={map:'m3 5 6-2 6 2 6-2v16l-6 2-6-2-6 2zM9 3v16m6-14v16',book:'M3 5c4-1 6 0 9 2 3-2 5-3 9-2v14c-4-1-6 0-9 2-3-2-5-3-9-2zM12 7v14',history:'M3 11a9 9 0 1 1 2 7M3 4v6h6m3-3v6l4 2',help:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M9.5 9a2.5 2.5 0 1 1 4 2c-1 .8-1.5 1.3-1.5 2.5m0 3h.01',save:'M4 3h13l3 3v15H4zM8 3v6h8V3M8 21v-8h8v8',plus:'M12 5v14M5 12h14',scan:'M3 9V4h5m8 0h5v5M3 15v5h5m8 0h5v-5M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',pin:'M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 1 1 14 0m-5 0a2 2 0 1 1-4 0 2 2 0 1 1 4 0',sun:'M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2',expand:'M3 9V3h6m6 0h6v6M3 15v6h6m6 0h6v-6',pause:'M8 5v14m8-14v14',play:'m7 4 13 8-13 8z',clock:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 6v6l4 2',cursor:'m4 3 6 17 3-7 7-3z',sliders:'M3 6h4m4 0h10M3 12h10m4 0h4M3 18h6m4 0h8M7 4h4v4H7zm6 6h4v4h-4zm-4 6h4v4H9z',reset:'M4 11a8 8 0 1 1 2 7M4 4v6h6',leaf:'M4 18C1 7 9 5 20 3c0 9-3 18-14 16m-3 3L15 10',dna:'M5 3c0 9 14 9 14 18M19 3c0 9-14 9-14 18M6 5h12M8 8h8M8 16h8M6 19h12',energy:'M4 7h15v10H4zM20 10h2v4h-2M7 10v4m3-4v4m3-4v4',zap:'m14 2-11 12h8l-1 8 11-13h-8z',sprout:'M12 21v-8M12 16C5 16 3 12 3 8c6 0 9 2 9 8zm0-3c0-6 3-9 9-10 0 6-3 10-9 10z',paw:'M6 17c1-3 4-5 6-5s5 2 6 5c1 4-2 4-6 3-4 1-7 1-6-3zM6 8a2 2 0 1 1-1 0m6-4a2 2 0 1 1-1 0m6 1a2 2 0 1 1-1 0m6 4a2 2 0 1 1-1 0',chart:'M3 3v18h18M6 15l4-5 4 2 6-6',close:'m5 5 14 14M19 5 5 19',snow:'M12 2v20M3 7l18 10M3 17 21 7M8 4l4 3 4-3M8 20l4-3 4 3'};
const glyph=n=>'<svg class="line-icon" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="'+(n==='pause'?2.8:1.7)+'" stroke-linecap="round" stroke-linejoin="round"><path d="'+paths[n]+'"/></svg>';
function icons(el=document){el.querySelectorAll('i[data-i]').forEach(i=>i.innerHTML=glyph(i.dataset.i));}icons();
const esc=v=>String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const autoKey='genesis-field-auto-v1',manualKey='genesis-field-save-v1';
function read(key){try{const r=JSON.parse(localStorage.getItem(key)),s=r?.state;if([1,2].includes(s?.version)&&s.settings&&s.records&&s.history?.length&&Array.isArray(s.animals)&&Array.isArray(s.foods)){E.upgrade(s);return r;}}catch{}return null;}
const boot=read(autoKey);let state=boot?.state||E.make(),speed=boot?.speed||1,paused=!!boot?.paused,selected=0,view='sandbox',armed=false,toastTimer,last=0,acc=0,uiTime=0,saveTime=0,w=0,h=0,warned=false;
const dialog=$('dialog'),stage=$('stage'),canvas=$('world'),ctx=canvas.getContext('2d');
function toast(msg){$('toast').textContent=msg;$('toast').hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').hidden=true,2600);}
function save(key,quiet=false){try{localStorage.setItem(key,JSON.stringify({state,speed,paused,saved:Date.now()}));if(!quiet)toast('世界已存档');return true;}catch{if(!quiet||!warned)toast('当前浏览器无法保存进度');warned=true;return false;}}
function modal(kicker,title,body){$('dialogKicker').textContent=kicker;$('dialogTitle').textContent=title;$('dialogBody').innerHTML=body;icons($('dialogBody'));if(!dialog.open)dialog.showModal();acc=0;}
dialog.querySelector('.close').onclick=()=>dialog.close();dialog.addEventListener('click',e=>{const r=dialog.getBoundingClientRect();if(e.target===dialog&&(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom))dialog.close();});dialog.addEventListener('close',()=>{last=0;acc=0;update();});
const metric=[['当前种群','只','paw','#a0e2a5'],['最高世代','代','layers','#e9c379'],['可用食物','份','berries','#f0a6a2'],['基因多样性','%','dna','#ba9bdb']];
metric.forEach(([name,unit,icon,color],i)=>{const card=document.createElement('div');card.className='stat';card.innerHTML='<div><div class="stat-title">'+name+'</div><strong id="stat'+i+'">0</strong><small>'+unit+'</small></div><div class="stat-img"></div>';card.lastChild.style.setProperty('--icon-color',color);card.lastChild.append(P.icon(icon,40));$('stats').append(card);});
for(const n of [1,2,5,10,20]){const b=document.createElement('button');b.dataset.speed=n;b.textContent=n+'×';b.setAttribute('aria-label',n+' 倍速');b.onclick=()=>{speed=n;controls();};$('speeds').append(b);}
function controls(){$('pause').innerHTML=glyph(paused?'play':'pause')+'<span>'+(paused?'继续':'暂停')+'</span>';$('pause').setAttribute('aria-pressed',paused);$('liveTag').innerHTML='<b></b>'+(paused?'已暂停':'模拟运行中');$('liveTag').classList.toggle('paused',paused);document.querySelectorAll('[data-speed]').forEach(b=>{const on=+b.dataset.speed===speed;b.classList.toggle('active',on);b.setAttribute('aria-pressed',on);});}
$('pause').onclick=()=>{paused=!paused;acc=0;controls();};
const params=[['foodRate','foodVal','食物再生率','%'],['mutation','mutationVal','基因变异率','%'],['threshold','thresholdVal','繁殖能量阈值','']];
function ranges(){params.forEach(([id,out,,unit])=>{const el=$(id),v=state.settings[id];el.value=v;$(out).value=v+unit;el.style.setProperty('--pos',100*(v-el.min)/(el.max-el.min)+'%');});}
params.forEach(([id,,label,unit])=>{$(id).oninput=()=>{state.settings[id]=+$(id).value;ranges();};$(id).onchange=()=>E.record(state,label+'调至 '+state.settings[id]+unit+'。');});
$('defaultSettings').onclick=()=>{state.settings={...E.defaults};ranges();E.record(state,'环境参数已恢复默认。');toast('已恢复默认参数');};
function disarm(){armed=false;$('mapPrompt').hidden=true;$('addFood').classList.remove('armed');$('addFood').setAttribute('aria-pressed','false');}
function reset(){disarm();selected=0;last=0;acc=0;$('worldName').textContent=state.name;ranges();controls();update();draw();}
$('archive').onclick=()=>{const r=read(manualKey);
 modal('WORLD ARCHIVE','世界存档','<p>本机自动续接上一次的世界。手动存档可以保留一个实验节点，随时读回。</p><div class="data-row"><span>手动存档</span><b>'+(r?esc(r.state.name):'空存档')+'</b></div>'+(r?'<p class="meta">第 '+E.day(r.state)+' 天 · '+r.state.animals.length+' 只生物 · '+new Date(r.saved).toLocaleString('zh-CN')+'</p>':'')+'<div class="actions"><button class="button" id="restore" '+(r?'':'disabled')+'>读取存档</button><button class="button light" id="write">'+(r?'更新存档':'保存当前世界')+'</button></div>');
 $('write').onclick=()=>{if(save(manualKey)){save(autoKey,true);dialog.close();}};$('restore').onclick=()=>{const v=read(manualKey);if(!v)return;state=v.state;speed=v.speed;paused=v.paused;dialog.close();reset();save(autoKey,true);toast('已回到存档时刻');};};
$('newWorld').onclick=()=>{modal('WORLD GENERATOR','新建世界','<form id="creation"><label class="field">世界名称<input id="newName" value="青苔溪谷" required maxlength="16"></label><label class="field">初始种群（6–200 只）<input type="number" id="population" min="6" max="200" value="36" required></label><p class="note">新世界会替换当前进度，手动存档可以随时读回。</p><div class="actions"><button class="button" id="cancel" type="button">取消</button><button class="button light">创建世界</button></div></form>');$('cancel').onclick=()=>dialog.close();$('creation').onsubmit=e=>{e.preventDefault();state=E.make($('newName').value.trim()||'青苔溪谷',+$('population').value);speed=1;paused=false;dialog.close();reset();save(autoKey,true);toast('新世界已建立');};};
$('guide').onclick=()=>{const tips=[['cursor','观察个体','点击一只生物，查看它为何采取当前行动、还考虑了哪些选择。关掉档案，地图下方会持续显示它的行为。也可从地图下方的“选择个体”中查找。'],['sliders','改变环境','拖动滑块改变资源或繁殖条件。变异率影响子代性状及神经网络权重改变的概率。'],['sprout','干预生态','选“投放食物”再点草地，或引入新生物。饥荒会清除大部分食物，并停产三天。'],['clock','掌控时间','支持暂停和 1–20 倍速。每个模拟日为 8 秒，每 6 天更换季节，食物随季节变化。'],['save','保留世界','浏览器在本机自动续存。手动存档可以读回同一时刻，比较不同环境带来的结果。']];modal('FIELD MANUAL','实验指南',tips.map(([i,t,d])=>'<div class="help-row"><i data-i="'+i+'"></i><div><b>'+t+'</b><small>'+d+'</small></div></div>').join('')+'<p class="note">这是一个简化的人工生命模型。世界最多容纳 200 只生物。</p>');};
$('addFood').onclick=()=>{if(armed){disarm();return;}armed=true;$('mapPrompt').textContent='点一块草地投放食物';$('mapPrompt').hidden=false;$('addFood').classList.add('armed');$('addFood').setAttribute('aria-pressed','true');if(innerWidth<761)stage.scrollIntoView({block:'center',behavior:'smooth'});};
$('addLife').onclick=()=>{disarm();modal('SPECIES RELEASE','引入生物','<form id="release"><label class="field">生物种类<select id="releaseType">'+E.types.map(t=>'<option value="'+t+'">'+E.spec[t].name+' · '+E.spec[t].category+'</option>').join('')+'</select></label><label class="field">引入数量<input id="releaseCount" type="number" value="3" min="1" max="20" required></label><p class="note">当前种群 '+state.animals.length+' / 200，新个体拥有独立的遗传性状。</p><div class="actions"><button class="button light" '+(state.animals.length>=200?'disabled':'')+'>引入溪谷</button></div></form>');$('release').onsubmit=e=>{e.preventDefault();const n=Math.min(+$('releaseCount').value,200-state.animals.length),t=$('releaseType').value;for(let i=0;i<n;i++)E.add(state,t);E.record(state,'引入 '+n+' 只'+E.spec[t].name+'。');dialog.close();update();draw();toast('已引入 '+n+' 只'+E.spec[t].name);};};
$('famine').onclick=()=>{disarm();modal('ECOLOGICAL EVENT','引发饥荒','<p>溪谷将失去约 85% 的现有食物，植物会在 3 个模拟日后恢复再生。</p><div class="actions"><button class="button" id="cancel">取消</button><button class="button light" id="confirmFamine">开始饥荒</button></div>');$('cancel').onclick=()=>dialog.close();$('confirmFamine').onclick=()=>{E.famine(state);dialog.close();update();draw();toast('饥荒已开始');};};
$('expand').onclick=()=>{const on=document.querySelector('.world-panel').classList.toggle('expanded');$('expand').setAttribute('aria-label',on?'缩小地图':'放大地图');$('expand').title=on?'缩小地图':'放大地图';document.body.style.overflow=on?'hidden':'';};
document.addEventListener('keydown',e=>{if(dialog.open)return;if(e.key==='Escape'){if(armed)disarm();else if(document.querySelector('.expanded'))$('expand').click();}if(e.code==='Space'&&view==='sandbox'&&['BODY','CANVAS'].includes(document.activeElement.tagName)){e.preventDefault();$('pause').click();}});
function resize(){const box=stage.getBoundingClientRect();if(!box.width)return;w=box.width;h=box.height;const d=Math.min(2,devicePixelRatio||1);canvas.width=Math.round(w*d);canvas.height=Math.round(h*d);ctx.setTransform(d,0,0,d,0,0);ctx.imageSmoothingEnabled=false;draw();}
new ResizeObserver(resize).observe(stage);
function size(a){return Math.max(17,Math.min(35,w*.036))*(.85+.24*a.genes[3])*(a.age<7?.82:1);}
function draw(){if(!w||view!=='sandbox')return;ctx.clearRect(0,0,w,h);ctx.imageSmoothingEnabled=false;const tint=state.famineUntil?'#a47e6340':['','#fad8520c','#d37e2924','#9ec7db33'][E.season(state)];if(tint){ctx.fillStyle=tint;ctx.fillRect(0,0,w,h);}
 const focus=selected&&state.animals.find(a=>a.id===selected);
 if(focus){
   const hx=focus.home.x/E.N*w,hy=focus.home.y/E.N*h;
   ctx.save();ctx.fillStyle='#17251be6';ctx.font='12px sans-serif';
   const label=E.spec[focus.type].home,lw=ctx.measureText(label).width+10;
   const lx=Math.min(w-lw-2,Math.max(2,hx-lw/2));
   ctx.fillRect(lx,hy+4,lw,16);ctx.fillStyle='#d8edb8';ctx.fillText(label,lx+5,hy+16);
   ctx.fillRect(hx-2,hy,4,4);ctx.restore();
 }
 for(const f of state.foods){const im=P.sprite(f.kind),fw=Math.max(7,Math.min(14,w*.013));ctx.drawImage(im,Math.round(f.x/E.N*w-fw/2),Math.round(f.y/E.N*h-fw*.4),fw,fw*im.height/im.width);}
 for(const m of state.remains){const x=m.x/E.N*w,y=m.y/E.N*h;ctx.fillStyle='#603d37';ctx.fillRect(x-4,y,8,3);ctx.fillStyle='#e0c6a3';ctx.fillRect(x-3,y-1,3,2);}
 for(const a of [...state.animals].sort((u,v)=>u.y-v.y)){const x=a.x/E.N*w,y=a.y/E.N*h,moving=a.desire>.1,beat=state.time*(E.spec[a.type].flies?9:5)*a.desire+a.phase,im=P.sprite(a.type,{frame:moving?Math.floor(beat)%2:0}),ww=size(a),hh=ww*im.height/im.width;ctx.fillStyle='#18251460';ctx.beginPath();ctx.ellipse(x,y+1,ww*.36,Math.max(1.8,hh*.11),0,0,Math.PI*2);ctx.fill();if(a.id===selected){ctx.beginPath();ctx.ellipse(x,y+1,ww*.61,hh*.28,0,0,Math.PI*2);ctx.strokeStyle='#f0ffd7';ctx.lineWidth=1.6;ctx.stroke();}ctx.save();
 const flight=E.spec[a.type].flies&&moving, crouch=a.mode==='潜伏接近', tucked=a.hiddenUntil>state.time;
 const hop=moving?Math.max(0,Math.sin(beat))*(a.type==='rabbit'?3:flight?2:1.3):0;
 ctx.translate(Math.round(x),Math.round(y-hop-(flight?4:0)));
 if(tucked){ctx.globalAlpha=.52;ctx.scale(.85,.56);}
 else if(crouch)ctx.scale(1.08,.78);
 else if(flight)ctx.rotate(Math.sin(beat)*.09);
 else if(a.action==='eat')ctx.rotate(Math.sin(state.time*6+a.phase)*.08);
 if(Math.cos(a.dir)<0)ctx.scale(-1,1);ctx.drawImage(im,-Math.round(ww/2),-Math.round(hh),Math.round(ww),Math.round(hh));ctx.restore();}}
canvas.onclick=e=>{const b=canvas.getBoundingClientRect(),x=e.clientX-b.left,y=e.clientY-b.top;if(armed){const loc={x:x/b.width*E.N,y:y/b.height*E.N};if(!E.ground(loc.x,loc.y)){toast('这里无法投放，换一块开阔草地吧');return;}const old=state.foods.length;E.food(state,12,loc);disarm();const n=state.foods.length-old;if(n)E.record(state,'在草地投放 '+n+' 份食物。');toast(n?'已投放 '+n+' 份食物':'食物已达到上限');update();draw();return;}
 let hit=null,best=Infinity;for(const a of state.animals){const ww=size(a),d=Math.hypot(x-a.x/E.N*b.width,y-a.y/E.N*b.height+ww*.25);if(d<Math.max(14,ww*.59)&&d<best){best=d;hit=a;}}if(hit)inspect(hit.id);else toast('点选一只生物，或使用下方的“选择个体”');};
const tag=a=>E.spec[a.type].code+'-'+String(a.id).padStart(3,'0');
const tagButton=a=>'<button class="spec-tag" data-id="'+a.id+'"><b class="dot '+a.type+'"></b>'+tag(a)+'</button>';
function bindTags(root){root.querySelectorAll('[data-id]').forEach(b=>b.onclick=()=>inspect(+b.dataset.id));}
$('pick').onclick=()=>{disarm();modal('INDIVIDUAL INDEX','选择个体',state.animals.length?'<div class="lineage">'+state.animals.map(tagButton).join('')+'</div>':'<p>当前没有在世个体，可以从生态干预中引入生物。</p>');bindTags($('dialogBody'));};
$('endFollow').onclick=()=>{selected=0;update();draw();};
$('followFile').onclick=()=>inspect(selected);
function behaviorFile(a){
 const ago=t=>Math.max(0,(state.time-t)/E.DAY).toFixed(1)+' 天前';
 const traits=[['胆量',a.boldness],['警觉',a.caution],['合群',a.social]];
 const memories=Object.values(a.memories).sort((x,y)=>y.time-x.time);
 const rows=(arr,render,empty)=>arr.length?arr.map(render).join(''):'<p class="meta">'+empty+'</p>';
 return '<div class="choice-now"><strong>'+esc(a.mode)+'</strong><p>'+esc(a.reason)+'</p></div>'+
 '<div class="temper">'+traits.map(([k,v])=>'<span>'+k+' '+Math.round(v*100)+'</span>').join('')+'</div>'+
 '<div class="focus-label">候选行动 · 决策分值</div>'+rows(a.choices,v=>'<div class="data-row"><span>'+esc(v.name)+'</span><b>'+v.score.toFixed(2)+'</b></div>','等待第一次感知')+
 '<div class="focus-label">最近记忆</div>'+rows(memories,m=>'<div class="data-row"><span>'+esc(m.label)+'</span><small>'+ago(m.time)+'</small></div>','尚未形成记忆')+
 '<div class="focus-label">行为变化</div>'+rows(a.decisions,v=>'<div class="data-row"><span>'+esc(v.name)+'</span><small>'+ago(v.time)+'</small></div>','正在观察周围')+
 '<div class="focus-label">'+esc(E.spec[a.type].home)+'</div><p class="meta">群系 #'+a.group+' · 体力 '+Math.round(a.stamina*100)+'% · 贮粮 '+Math.round(a.stock)+'</p>';
}
function brainGraph(a){const arrays=[a.inputs,a.cells,a.out],pos=arrays.map((layer,c)=>layer.map((n,i)=>[[18,150,282][c],8+(i+.5)*134/layer.length]));let out='';
 for(let c=0;c<2;c++)pos[c+1].forEach(([x2,y2],j)=>pos[c].forEach(([x,y],i)=>{const weight=a.brain[(c?208:0)+j*pos[c].length+i];out+='<line x1="'+x+'" y1="'+y+'" x2="'+x2+'" y2="'+y2+'" stroke="'+(weight>=0?'#a1e5b2':'#d49786')+'" opacity="'+(.06+Math.min(1,Math.abs(weight))*.25)+'"/>';}));
 pos.forEach((layer,c)=>layer.forEach(([x,y],i)=>out+='<circle cx="'+x+'" cy="'+y+'" r="2.9" fill="'+(arrays[c][i]>=0?'#a1e5b2':'#d49786')+'"/>'));return '<svg class="neural" viewBox="0 0 300 150" role="img" aria-label="该个体的神经网络连接图">'+out+'</svg>';}
function inspect(id,tab='behavior'){const r=state.records[id],a=state.animals.find(v=>v.id===id);if(!r)return;selected=id;draw();
 const head='<div class="inspect-head"><div class="inspect-avatar" id="animalArt"></div><div><strong>'+E.spec[r.type].category+'</strong><div class="meta">第 '+r.gen+' 代 · '+(a?a.mode:'已死亡')+'</div></div></div>';
 const tabs='<div class="tabs">'+[['behavior','行为观察'],['traits','个体性状'],['brain','神经网络'],['family','家族谱系']].map(([k,l])=>'<button data-tab="'+k+'" class="'+(tab===k?'active':'')+'">'+l+'</button>').join('')+'</div>';let content='';
 if(tab==='family'){let ancestor=r.parent;const chain=[];while(ancestor&&state.records[ancestor]&&chain.length<30){chain.push(state.records[ancestor]);ancestor=state.records[ancestor].parent;}
 content='<div class="focus-label">祖先 · 从近到远</div><div class="lineage">'+(chain.map(tagButton).join('')||'创始个体')+'</div><div class="focus-label">直接后代 · '+r.children.length+' 只</div><div class="lineage">'+(r.children.map(i=>tagButton(state.records[i])).join('')||'暂无后代')+'</div>';}
 else if(!a)content='<p>该个体于第 '+r.died+' 天死亡。家族谱系中保留了它的血缘记录。</p>';
 else if(tab==='behavior')content=behaviorFile(a);
 else if(tab==='brain')content=brainGraph(a)+'<p class="meta">12 个输入 → 16 个隐藏节点 → 4 个输出，参与控制转向、步速、避险和食物选择。绿色连接表示正权重，暖色表示负权重。</p>';
 else content='<div class="data-row"><span>年龄 / 能量</span><b>'+(a.age/E.DAY).toFixed(1)+' 天 · '+Math.ceil(a.energy)+'/100</b></div>'+a.genes.map((v,i)=>'<div class="data-row"><span>'+['移动速度','感知范围','能量效率','体型'][i]+'</span><span class="trait-bar"><span style="width:'+Math.round(v*100)+'%"></span></span><b>'+Math.round(v*100)+'</b></div>').join('');
 modal('SPECIMEN FILE',E.spec[r.type].name+' · '+tag(r),head+tabs+content);$('animalArt').append(P.icon(r.type,54));$('dialogBody').querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>inspect(id,b.dataset.tab));bindTags($('dialogBody'));}
function atlas(){const cs=E.counts(state),cards=$('speciesCards');if(!cards.childElementCount){for(const t of E.types){const s=E.spec[t],el=document.createElement('article');el.className='panel species-card';el.innerHTML='<div class="species-art"></div><h2>'+s.name+'<span id="count-'+t+'"></span></h2><p>'+s.describe+'</p><button class="button">查看个体</button>';el.firstChild.append(P.icon(t,76));el.querySelector('button').onclick=()=>{$('speciesFilter').value=t;atlas();$('census').scrollIntoView({block:'nearest',behavior:'smooth'});};cards.append(el);}}
 E.types.forEach(t=>$('count-'+t).textContent=cs[t]+' 只');const filter=$('speciesFilter').value,animals=state.animals.filter(a=>filter==='all'||a.type===filter),sig=animals.map(a=>a.id+'-'+a.type).join();if($('census').dataset.sig!==sig){$('census').dataset.sig=sig;$('census').innerHTML=animals.map(tagButton).join('')||'<span class="empty">当前没有这个种群的个体。</span>';bindTags($('census'));}}
for(const t of E.types)$('speciesFilter').add(new Option(E.spec[t].name,t));
$('speciesFilter').onchange=atlas;
function journal(){const hist=state.history,top=Math.ceil(Math.max(5,...hist.flatMap(x=>E.types.map(t=>x[t])))/4)*4,px=i=>38+i*448/Math.max(1,hist.length-1),py=n=>12+(1-n/top)*145;let chart='';
 for(let i=0;i<=4;i++){const y=py(i*top/4);chart+='<path d="M38 '+y+'H486" stroke="#344136" stroke-dasharray="3 5"/><text x="28" y="'+(y+4)+'" text-anchor="end" fill="#a3b3a5" font-size="11">'+Math.round(i*top/4)+'</text>';}
 for(const t of E.types){const points=hist.map((v,i)=>px(i)+','+py(v[t])).join(' '),i=hist.length-1;chart+='<polyline points="'+points+'" fill="none" stroke="'+E.spec[t].color+'" stroke-width="2.3"/><circle cx="'+px(i)+'" cy="'+py(hist[i][t])+'" r="3" fill="'+E.spec[t].color+'"/>';}
 chart+='<text x="38" y="181" fill="#a3b3a5" font-size="11">第 '+(Math.floor(hist[0].time/E.DAY)+1)+' 天</text><text x="486" y="181" text-anchor="end" fill="#a3b3a5" font-size="11">第 '+E.day(state)+' 天</text>';
 $('trend').innerHTML='<svg viewBox="0 0 500 185" role="img" aria-label="种群随时间变化的曲线">'+chart+'</svg><div class="legend"><div>'+E.types.map(t=>'<span><b class="dot '+t+'"></b>'+E.spec[t].name+'</span>').join('')+'</div></div>';
 const evs=$('events'),sig=state.events.length+'|'+state.events[0].day+'|'+state.events[0].text;if(evs.dataset.sig!==sig){evs.dataset.sig=sig;evs.innerHTML=state.events.map(e=>'<div class="event"><time>第 '+e.day+' 天</time><span>'+esc(e.text)+'</span></div>').join('');}}
function update(){
 const focus=selected&&state.records[selected], animal=focus&&state.animals.find(a=>a.id===selected);
 $('follow').hidden=!focus;
 if(focus){$('followWho').textContent=E.spec[focus.type].name+' · '+tag(focus);$('followWhy').textContent=animal?animal.mode+' · '+animal.reason:'第 '+focus.died+' 天死亡';}
 if(view==='atlas'){atlas();return;}if(view==='log'){journal();return;}
 [state.animals.length,state.peakGen,state.foods.length,E.diversity(state)].forEach((n,i)=>$('stat'+i).textContent=n);$('day').textContent='第 '+E.day(state)+' 天';const seas=E.season(state),fam=state.famineUntil>state.time;
 $('season').textContent=fam?'饥荒中':['春季','夏季','秋季','冬季'][seas];const ico=document.querySelector('.weather i'),next=fam?'sun':['sun','sun','leaf','snow'][seas];if(ico.dataset.i!==next){ico.dataset.i=next;ico.innerHTML=glyph(next);}}
function openView(v){view=['sandbox','atlas','log'].includes(v)?v:'sandbox';disarm();document.querySelectorAll('.view').forEach(el=>el.hidden=el.id!==view+'View');document.querySelectorAll('[data-view]').forEach(b=>{const on=b.dataset.view===view;b.classList.toggle('active',on);if(on)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');});update();if(view==='sandbox')resize();}
document.querySelectorAll('[data-view]').forEach(b=>b.onclick=()=>{if(location.hash.slice(1)===b.dataset.view)openView(b.dataset.view);else location.hash=b.dataset.view;});window.addEventListener('hashchange',()=>openView(location.hash.slice(1)));
function frame(now){const delta=last?Math.min(.15,(now-last)/1000):0;last=now;if(!document.hidden&&!dialog.open&&!paused){acc+=delta*speed;while(acc>=.125){E.step(state,.125);acc-=.125;}}uiTime+=delta;saveTime+=delta;if(uiTime>.4){update();uiTime=0;}if(saveTime>=12){save(autoKey,true);saveTime=0;}if(view==='sandbox')draw();requestAnimationFrame(frame);}
window.addEventListener('pagehide',()=>save(autoKey,true));document.addEventListener('visibilitychange',()=>{if(document.hidden)save(autoKey,true);last=0;});ranges();controls();$('worldName').textContent=state.name;openView(location.hash.slice(1));requestAnimationFrame(frame);
})();
