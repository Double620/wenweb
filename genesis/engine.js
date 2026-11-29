(() => {
'use strict';
const N=2000,MAX=200,DAY=8,TAU=2*Math.PI;
const {species:spec,rules,distance}=window.EcoSpecies;
const {SpatialGrid,navigator}=window.Habitats;
const types=Object.keys(spec),defaults={foodRate:100,mutation:8,threshold:72};
const river=[[0,.79],[.15,.74],[.30,.83],[.43,.76],[.54,.81],[.66,.78],[.81,.87],[.90,.85],[1,.73]];
const trees=[[.06,.03,.11,.18],[.22,.04,.11,.12],[.38,.01,.085,.065],[.59,.08,.10,.13],[.93,.055,.10,.09],[.035,.32,.06,.15],[.466,.244,.042,.055],[.633,.36,.095,.12],[.622,.598,.084,.1],[.054,.606,.095,.09],[.08,.915,.14,.16],[.22,.97,.068,.09],[.487,.86,.10,.095],[.965,.897,.08,.14],[.965,.48,.035,.12]];
const clamp=(v,l,h)=>Math.max(l,Math.min(h,v));
function ground(x,y){x/=N;y/=N;if(x<.018||y<.025||x>.982||y>.975)return false;
 if(trees.some(([cx,cy,rx,ry])=>((x-cx)/rx)**2+((y-cy)/ry)**2<1))return false;
 let i=1;while(i<river.length-1&&river[i][0]<y)i++;
 const [y0,x0]=river[i-1],[y1,x1]=river[i],mid=x0+(x1-x0)*(y-y0)/(y1-y0);
 return Math.abs(x-mid)>.044||(x>.739&&x<.847&&y>.465&&y<.507);}
const navigation=navigator(ground);
function rand(s){s.seed=(Math.imul(s.seed,1664525)+1013904223)>>>0;return s.seed/4294967296;}
function position(s,near){for(let i=0;i<100;i++){const x=near?near.x+(rand(s)-.5)*120:rand(s)*N,y=near?near.y+(rand(s)-.5)*120:rand(s)*N;if(ground(x,y))return {x,y};}return near?{x:near.x,y:near.y}:{x:.3*N,y:.42*N};}
function day(s){return 1+Math.floor(s.time/DAY);}
function season(s){return Math.floor((day(s)-1)/6)%4;}
function record(s,text){s.events.unshift({day:day(s),text});s.events.length=Math.min(s.events.length,180);}
function add(s,type,parent=null){
 if(s.animals.length>=MAX||!spec[type])return null;
 const id=++s.nextId,mut=s.settings.mutation/100;
 const inherit=(v,spread,lo,hi)=>rand(s)<mut?clamp(v+(rand(s)-.5)*spread,lo,hi):v;
 const genes=parent?parent.genes.map(v=>inherit(v,.38,0,1)):Array.from({length:4},()=>.18+.68*rand(s));
 const brain=parent?parent.brain.map(v=>inherit(v,.55,-1.5,1.5)):Array.from({length:276},()=>rand(s)*1.5-.75);
 const a={id,type,...position(s,parent),genes,brain,gen:parent?parent.gen+1:1,parent:parent?.id||0,age:parent?0:5+rand(s)*16,energy:parent?43:53+rand(s)*33,cooldown:5+rand(s)*15,dir:rand(s)*TAU,aim:0,desire:1,think:rand(s)*.7,phase:rand(s)*TAU,cells:Array(16).fill(0),inputs:Array(12).fill(0),out:Array(4).fill(0),mode:'漫游'};
 equip(s,a,parent);
 s.animals.push(a);s.records[id]={id,type,gen:a.gen,parent:a.parent,born:day(s),children:[],died:0};
 if(parent){s.records[parent.id].children.push(id);s.births++;if(a.gen>s.peakGen){s.peakGen=a.gen;record(s,'第一只第 '+a.gen+' 代生物诞生了。');}}return a;
}
function food(s,n,near=null){for(let i=0;i<n&&s.foods.length<220;i++)s.foods.push({...position(s,near),kind:rand(s)<.55?'berries':'leaf'});}
function counts(s){const c=Object.fromEntries(types.map(t=>[t,0]));s.animals.forEach(a=>c[a.type]++);return c;}
function sample(s){s.history.push({time:s.time,...counts(s),food:s.foods.length});if(s.history.length>60)s.history.shift();}
function make(name='青苔溪谷',population=36,seed=Date.now()>>>0){const s={version:2,remains:[],signals:[],name,seed,time:0,animals:[],foods:[],records:{},nextId:0,events:[],history:[],peakGen:1,births:0,deaths:0,settings:{...defaults},foodBudget:0,famineUntil:0,sampled:0,extinct:{}};
 const deck=['rabbit','fox','bird','wolf','raven','deer','rabbit','deer','rabbit','bird','deer','rabbit','rabbit','wolf','deer','bird','rabbit','rabbit'];
 for(let i=0;i<population;i++)add(s,deck[i%deck.length]);
 food(s,68);record(s,'溪谷建立，首批 '+population+' 只生物进入世界。');sample(s);return s;}
function feedBrain(a,ins){const b=a.brain;a.inputs=ins;
 for(let j=0;j<16;j++){let sum=b[192+j];for(let i=0;i<12;i++)sum+=ins[i]*b[j*12+i];a.cells[j]=Math.tanh(sum);}
 for(let j=0;j<4;j++){let sum=b[272+j];for(let i=0;i<16;i++)sum+=a.cells[i]*b[208+j*16+i];a.out[j]=Math.tanh(sum);}}
function equip(s,a,parent) {
  const trait=k=>parent?clamp(parent[k]+(rand(s)<s.settings.mutation/100?(rand(s)-.5)*.4:0),0,1):.12+.76*rand(s);
  a.boldness=trait('boldness');a.caution=trait('caution');a.social=trait('social');
  const kin=parent||nearest(a,s.animals,b=>b!==a&&b.type===a.type&&b.home&&distance(a,b)<(a.type==='wolf'?520:250));
  a.home=kin?{...kin.home}:position(s,a);
  a.group=kin?.group||a.id;
  a.winter={x:clamp(a.home.x+160,100,N-100),y:N*.88};
  Object.assign(a,{built:!!parent?.built,wintering:false,stamina:.85,chaseUntil:0,carry:0,stock:0,forageUntil:0,
    encounters:[],memories:{},choices:[],decisions:[],action:'roam',reason:'正在观察周围',signalAt:-10,experience:0});
}
function upgrade(s) {
  if(s.version===2)return s;
  s.signals=[];s.remains=[];
  for(const a of s.animals)equip(s,a,null);
  for(const h of s.history)for(const t of types)h[t]??=0;
  for(const t of types)if(!s.animals.some(a=>a.type===t))s.extinct[t]=true;
  s.version=2;
  record(s,'原世界已接入行为观察；新物种可从“引入生物”加入。');
  return s;
}
function makeIndex(s) {
  const animals=new SpatialGrid(),food=new SpatialGrid(),meat=new SpatialGrid(),stores=new SpatialGrid(),signals=new SpatialGrid();
  for(const a of s.animals){
    animals.insert(a);
    if(a.stock>0)stores.insert({...a.home,owner:a});
  }
  for(const f of s.foods)food.insert(f);
  for(const m of s.remains)meat.insert(m);
  for(const p of s.signals)signals.insert(p);
  return {animals,food,meat,stores,signals};
}
function nearest(a,items,test=()=>true) {
  let best=null,d=Infinity;
  for(const v of items)if(test(v)){const n=distance(a,v);if(n<d){best=v;d=n;}}
  return best;
}
function remember(s,a,key,p,label) {
  a.memories[key]={x:p.x,y:p.y,time:s.time,label};
}
function carcass(s,a,amount) {
  if(s.remains.length>=65)s.remains.shift();
  s.remains.push({x:a.x,y:a.y,amount,until:s.time+35});
}
function signal(s,a,kind,source) {
  if(s.time-a.signalAt<3)return;
  s.signals.push({x:a.x,y:a.y,from:a.id,type:a.type,kind,sourceX:source.x,sourceY:source.y,until:s.time+2.8});
  a.signalAt=s.time;
}
function perceive(s,a,index) {
  const diet=spec[a.type], radius=205+260*a.genes[1]+(a.action==='watch'?95:0);
  const seen=index.animals.within(a,radius).filter(b=>{
    if(b===a||b.energy<=0||b.hiddenUntil>s.time)return false;
    const d=distance(a,b),bearing=Math.atan2(b.y-a.y,b.x-a.x);
    const sight=Math.cos(bearing-a.dir)>-.32&&
      (diet.flies||spec[b.type].flies||navigation.clear(a,b));
    const hearing=d<radius*(b.desire>1.4?.57:.24);
    const scent=!spec[b.type].flies&&(a.type==='fox'||a.type==='wolf'||a.type==='deer')&&d<radius*.68;
    return sight||hearing||scent;
  });
  const kin=seen.filter(b=>b.type===a.type);
  const pack=kin.filter(b=>b.group===a.group);
  const friend=nearest(a,pack.length?pack:kin);
  const isPrey=(p,b)=>spec[p.type].prey.includes(b.type)&&(p.type!=='bird'||b.age<7);
  const leader=pack.reduce((u,v)=>rank(v)>rank(u)?v:u,a);
 const shared=a.type==='wolf'&&leader!==a&&seen.find(b=>b.id===leader.quarry&&isPrey(a,b));
 const prey=shared||nearest(a,seen,b=>isPrey(a,b));
 const threat=nearest(a,seen,b=>(isPrey(b,a)||(a.type==='fox'&&b.type==='wolf'))&&
   distance(a,b)<radius*(.28+.2*a.caution+(b.action==='hunt'?.23:0)));
  const notices=index.signals.within(a,radius*.78).filter(p=>p.from!==a.id);
  const alarm=nearest(a,notices,p=>p.kind==='alarm'&&(p.type===a.type||a.type==='rabbit'||a.type==='deer'||a.type==='bird'));
  const hunter=nearest(a,seen,b=>b.type==='fox'||b.type==='wolf');
  const danger=threat||(alarm&&{x:alarm.sourceX,y:alarm.sourceY})||hunter;
  const away=danger?{x:clamp(a.x+(a.x-danger.x)*2.5,45,N-45),y:clamp(a.y+(a.y-danger.y)*2.5,55,N-55)}:a.home;
  const plant=diet.plant?nearest(a,index.food.within(a,radius*.78),f=>!f.eaten):null;
  const meat=nearest(a,index.meat.within(a,radius*.7),m=>m.amount>0);
  if(plant)remember(s,a,'food',plant,'发现可食植物');
  if(threat)remember(s,a,'danger',threat,'遇见'+spec[threat.type].name+' #'+threat.id);
  if(prey)remember(s,a,'track',prey,'发现'+spec[prey.type].name+' #'+prey.id);
  for(const [k,m] of Object.entries(a.memories))if(s.time-m.time>40)delete a.memories[k];
  const vector=(p,key)=>p?clamp((p[key]-a[key])/radius,-1,1):0;
  feedBrain(a,[a.energy/100,a.stamina,Math.cos(a.dir),Math.sin(a.dir),vector(plant,'x'),vector(plant,'y'),vector(prey,'x'),vector(prey,'y'),vector(threat,'x'),vector(threat,'y'),season(s)/3,rand(s)*2-1]);
  return {a,time:s.time,season:season(s),hunger:1-a.energy/100,plant,meat,threat,prey,friend,hunter,alarm,away,
    leader,young:nearest(a,kin,b=>b.parent===a.id&&b.age<8),
    rival:nearest(a,kin,b=>b.group!==a.group&&distance(b,a.home)<145),
    larder:nearest(a,index.stores.within(a,radius*.55),p=>p.owner!==a&&p.owner.stock>0),
    call:nearest(a,notices,p=>p.kind==='call'&&p.type===a.type),
    track:a.memories.track};
}
function rank(a){return a.boldness*2+Math.min(1,a.age/40)+a.genes[3];}
function enact(s,a,choice,c) {
  const {action,target,item}=choice, close=target&&distance(a,target)<42;
  a.quarry=action==='hunt'?item.id:0;
  if(action==='graze'&&a.forageUntil<=s.time){a.energy=Math.min(100,a.energy+7);a.forageUntil=s.time+5;}
  if(action==='call')signal(s,a,'call',a);
  if(action==='alarm'&&c.threat)signal(s,a,'alarm',c.threat);
  if(action==='guard'&&c.threat)signal(s,a,'alarm',c.threat);
  if(action==='escape'&&a.built&&distance(a,a.home)<32)a.hiddenUntil=s.time+2;
  if(action==='follow'&&item&&distance(a,item)<155&&!a.encounters.includes(item.id)){
    a.encounters.push(item.id);if(a.encounters.length>8)a.encounters.shift();
    remember(s,a,'hunter',item,'认识了猎手 #'+item.id);
  }
  if(action==='social'&&a.type==='wolf'&&c.friend&&c.friend.group!==a.group&&distance(a,c.friend)<110&&distance(a,a.home)>130){
    a.group=c.friend.group;a.home={...c.friend.home};
  }
  if(action==='challenge'&&close&&c.rival){
    c.rival.aim=Math.atan2(c.rival.y-a.y,c.rival.x-a.x);c.rival.desire=1.5;c.rival.think=.65;
    remember(s,a,'rival',c.rival,'驱赶过竞争者 #'+c.rival.id);
  }
  if(action==='hunt'&&item.energy>0&&distance(a,item)<46){
    const bite=14+8*a.genes[3]+3*a.experience;
    a.energy=Math.min(100,a.energy+Math.min(item.energy,bite)*.8);item.energy-=bite;
    a.experience=Math.min(1,a.experience+.04);
    if(item.energy<=0){
      item.consumed=true;carcass(s,item,30);
      if(a.type==='fox')a.carry+=8;
      remember(s,a,'success',item,'成功捕获'+spec[item.type].name);
    }
  }
  if(!close)return;
  switch(action){
    case 'build':a.built=true;remember(s,a,'home',a.home,'建成'+spec[a.type].home);break;
    case 'winter':a.wintering=true;break;
    case 'spring':a.wintering=false;break;
    case 'eat':{
      const i=s.foods.indexOf(target);
      if(i>=0){s.foods.splice(i,1);target.eaten=true;a.energy=Math.min(100,a.energy+19);}
      break;
    }
    case 'scavenge':{
      const portion=Math.min(15,target.amount);target.amount-=portion;
      const carry=a.type==='raven'&&a.energy>58?portion*.48:0;
      a.carry+=carry;a.energy=Math.min(100,a.energy+portion-carry);break;
    }
    case 'store':a.stock+=a.carry;a.carry=0;remember(s,a,'stock',a.home,'记住了贮粮位置');break;
    case 'retrieve':case 'steal':{
      const owner=action==='steal'?item.owner:a,portion=Math.min(14,owner.stock);
      owner.stock-=portion;a.energy=Math.min(100,a.energy+portion);break;
    }
    case 'recall':if(!c.plant)delete a.memories.food;if(!c.prey)delete a.memories.track;break;
  }
}
function think(s,a,index) {
  const c=perceive(s,a,index), options=[];
  c.offer=(name,score,target,reason,pace,action,item=null)=>{
    const channel=action==='hunt'?3:['alarm','escape','guard'].includes(action)?2:1;
    const bias=a.out[channel]*.085+(action===a.action ? .055 : 0)+(action==='hunt'?a.experience*.08:0);
    options.push({name,score:score+bias,target,reason,pace,action,item});
  };
  c.offer('探索草地',.29,null,'周围平静，探索附近空地',.74,'roam');
  if(c.plant&&a.energy<97)c.offer('采食植物',.48+c.hunger*1.22,c.plant,'感知到附近有可食植物',1.04,'eat');
  else if(spec[a.type].plant&&!c.plant&&a.memories.food)c.offer('返回觅食地',.5+c.hunger*.55,a.memories.food,'记得这里曾有食物',1,'recall');
  if(a.stock>0&&a.energy<69)c.offer('取回贮粮',.95+c.hunger,a.home,'记得巢中还有储备',1.15,'retrieve');
  if(a.stamina<.38)c.offer('停步休整',1.28,null,'连续奔跑消耗了体力',0,'rest');
  if(a.type==='wolf'&&c.call)c.offer('回应狼嚎',.96,c.call,'听见附近狼群的呼唤',1.22,'social');
  if(a.type==='wolf'||a.type==='fox'){
    if(c.meat)c.offer('取食残骸',.63+c.hunger,c.meat,'闻到附近残骸的气味',1.12,'scavenge');
  }
  if((a.type==='rabbit'||a.type==='deer')&&!s.famineUntil&&s.settings.foodRate>0&&a.energy<64&&s.time>=a.forageUntil){
    const growth=Math.sin(a.x/97)+Math.cos(a.y/114);
    if(growth>1.05+(100-s.settings.foodRate)/140)c.offer('低头啃草',.86+c.hunger*.52,null,'脚下的草地长出了嫩芽',0,'graze');
  }
  const risk=a.memories.danger;
  if(!c.threat&&risk&&s.time-risk.time<8&&distance(a,risk)<105){
    c.offer('绕开险地',.62+.14*a.caution,a.home,'记得刚才在这里遇到捕食者',1.15,'safety');
  }
  if(a.type==='bird'&&a.wintering&&c.season>=2&&distance(a,a.winter)>260)c.offer('返回越冬地',.87,a.winter,'向越冬栖息地靠拢',1.15,'social');
  rules[a.type](c);
  options.sort((u,v)=>v.score-u.score);
  const best=options[0];
  if(best.name!==a.mode){
    a.decisions.unshift({time:s.time,name:best.name,reason:best.reason});a.decisions.length=Math.min(5,a.decisions.length);
  }
  a.action=best.action;a.mode=best.name;a.reason=best.reason;
  a.choices=options.slice(0,3).map(({name,score})=>({name,score}));
  enact(s,a,best,c);
  let target=best.target;
  if(target&&!spec[a.type].flies)target=navigation.waypoint(a,target);
  a.aim=target?Math.atan2(target.y-a.y,target.x-a.x):a.dir+(rand(s)-.5)*1.4+a.out[0]*.3;
  a.desire=best.target&&distance(a,best.target)<16?0:best.pace*(1+.08*a.out[1]);
  // Quiet individuals reconsider less often; pursuit and escape stay responsive.
  a.think=(['hunt','alarm','escape','guard'].includes(a.action)?.32:.72)+rand(s)*.22;
}

function step(s,dt){const last=season(s);s.time+=dt;
 if(s.famineUntil&&s.time>=s.famineUntil){s.famineUntil=0;record(s,'饥荒结束，植物恢复自然再生。');}
 if(!s.famineUntil)s.foodBudget+=dt*2.15*s.settings.foodRate/100*[1.17,1.30,.88,.58][season(s)]*Math.max(.12,1-s.foods.length/180);
 while(s.foodBudget>=1){food(s,1);s.foodBudget--;}
 s.signals=s.signals.filter(p=>p.until>s.time);
 s.remains=s.remains.filter(p=>p.until>s.time&&p.amount>0);
 const index=makeIndex(s);
 const n=s.animals.length;for(let i=0;i<n;i++){const a=s.animals[i];if(a.energy<=0)continue;a.age+=dt;a.cooldown-=dt;a.think-=dt;if(a.think<=0)think(s,a,index);
  a.dir+=Math.atan2(Math.sin(a.aim-a.dir),Math.cos(a.aim-a.dir))*Math.min(1,dt*5);
  const pace=spec[a.type].speed*(.79+.55*a.genes[0])*a.desire;
  const x=a.x+Math.cos(a.dir)*pace*dt,y=a.y+Math.sin(a.dir)*pace*dt;
  if((spec[a.type].flies&&x>30&&x<N-30&&y>40&&y<N-40)||ground(x,y)){a.x=x;a.y=y;}else{a.dir+=Math.PI*(.62+rand(s)*.45);a.aim=a.dir;a.think=.8;}
  a.stamina=clamp(a.stamina+dt*(a.desire>1.48?-.055:.027),0,1);
  if(a.action==='hunt'&&a.stamina<.24){a.chaseUntil=s.time+6;a.think=0;}
  a.energy-=dt*(.46+.23*a.genes[0]+.14*a.genes[1]+.11*a.genes[3]+.13*a.desire-.19*a.genes[2]);if(a.age>113+60*a.genes[2])a.energy=0;
  if(a.age>8&&a.cooldown<=0&&a.energy>=s.settings.threshold&&s.animals.length<MAX){add(s,a.type,a);a.energy-=32;a.cooldown=(spec[a.type].category==='肉食生物'?58:a.type==='raven'?72:a.type==='rabbit'?12:19)+rand(s)*14;}
 }
 s.animals=s.animals.filter(a=>{if(a.energy>0)return true;if(!a.consumed)carcass(s,a,18);s.records[a.id].died=day(s);s.deaths++;return false;});
 const c=counts(s);for(const t of types){if(!c[t]&&!s.extinct[t]){record(s,spec[t].name+'在溪谷中消失了。');s.extinct[t]=true;}else if(c[t])s.extinct[t]=false;}
 if(last!==season(s))record(s,'溪谷进入'+['春季','夏季','秋季','冬季'][season(s)]+'。');
 if(s.time-s.sampled>=2.5){sample(s);s.sampled=s.time;}
}
function famine(s){s.foods.length=Math.round(s.foods.length*.15);s.famineUntil=s.time+3*DAY;s.foodBudget=0;record(s,'人为饥荒开始，三天内食物停止再生。');}
function diversity(s){if(s.animals.length<2)return 0;let sum=0;for(let i=0;i<4;i++){const m=s.animals.reduce((v,a)=>v+a.genes[i],0)/s.animals.length;sum+=Math.sqrt(s.animals.reduce((v,a)=>v+(a.genes[i]-m)**2,0)/s.animals.length);}return Math.min(100,Math.round(sum*50));}
window.Evo={upgrade,make,step,food,add,record,counts,day,season,ground,famine,diversity,types,spec,defaults,MAX,N,DAY};
})();
