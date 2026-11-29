/* Each species contributes choices to the same individual decision process. */
(() => {
  'use strict';
  const species = {
    rabbit:{name:'苜蓿兔',category:'草食生物',code:'HR',color:'#e8ddba',speed:27,plant:true,prey:[],home:'兔洞',describe:'在兔洞旁结伴采食。察觉危险时会钻洞，成兔也会赶回幼兔身边。'},
    fox:{name:'赤尾狐',category:'肉食生物',code:'CR',color:'#efa16b',speed:34,prey:['rabbit','bird'],home:'狐穴',describe:'循气味搜寻猎物，低身接近后短程冲刺。体力不足就放弃追逐，吃饱后把猎物带回狐穴。'},
    bird:{name:'蓝羽雀',category:'杂食生物',code:'OM',color:'#a7b7f3',speed:37,plant:true,flies:true,prey:['rabbit'],home:'鸟巢',describe:'结群啄食，偶尔捕食幼兔。遇险时鸣叫示警，秋天飞往越冬地，春天回巢。'},
    wolf:{name:'灰狼',category:'肉食生物',code:'WL',color:'#a3c8d1',speed:34,prey:['deer','rabbit'],home:'狼穴',describe:'独狼会寻找同伴。相遇后由高位个体领猎，其余成员从两侧包抄，孤狼很少挑战成年鹿。'},
    raven:{name:'渡鸦',category:'杂食生物',code:'RV',color:'#b997d1',speed:36,plant:true,flies:true,prey:[],home:'藏食地',describe:'跟随捕食者寻找残骸，也会试探陌生猎手、偷取贮粮，把富余食物藏起后再取回。'},
    deer:{name:'溪谷鹿',category:'草食生物',code:'DR',color:'#d5ae72',speed:30,plant:true,prey:[],home:'林间卧地',describe:'鹿群在草地间迁移。轮值的个体停下放哨，受惊后向同伴示警，一起逃离危险。'}
  };
  const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
  function refuge(c, name) {
    const {a,threat,offer}=c;
    if(!threat&&!c.alarm) return;
    const safe=!threat||distance(a,a.home)<50||distance(a.home,threat)>distance(a,threat)+15;
    offer(name,1.65+.22*a.caution,safe?a.home:c.away, safe?'附近有危险，返回熟悉的庇护处':'回巢路线接近威胁，先拉开距离',safe&&distance(a,a.home)<30?0:1.8,'escape');
  }
  function flock(c,label){
    if(c.friend&&distance(c.a,c.friend)>65) c.offer(label,.38+.36*c.a.social,c.friend,'听见同伴活动，靠近结伴',1,'social');
  }
  function hunt(c, pack=false) {
    const {a,prey,offer}=c;
    if(!prey||a.stamina<.24||a.chaseUntil>c.time||a.energy>83) return;
    if(pack&&prey.type==='deer'&&!c.friend&&prey.age>8) return;
    const far=distance(a,prey)>110, flank=pack&&c.leader.id!==a.id&&far;
    const angle=prey.dir+(a.id%2?1:-1)*Math.PI/2;
    const target=flank?{x:prey.x+65*Math.cos(angle),y:prey.y+65*Math.sin(angle)}:prey;
    offer(flank?'侧翼包抄':pack?'领头围猎':far?'潜伏接近':'冲刺捕猎',.63+.81*c.hunger+.16*a.boldness+(pack && c.friend?.type==='wolf' ? .15 : 0),target,flank?'同群有领猎者，绕向猎物侧面':far?'已感知猎物，缩短接近距离':'猎物进入扑击距离',far?(pack?1.3:.95):1.95,'hunt',prey);
  }
  const rules={
    rabbit(c){
      refuge(c,'受惊回洞');flock(c,'结伴采食');
      if(!c.a.built)c.offer('挖掘兔洞',.90,c.a.home,'固定一处躲避捕食者的入口',.85,'build');
      if(c.young&&(c.threat||c.alarm)&&distance(c.a,c.young)<110&&distance(c.a,c.young)>35)
        c.offer('照应幼兔',1.91,c.young,'听到警讯，靠近自己的幼兔',1.55,'guard');
    },
    fox(c){
      refuge(c,'躲避狼群');hunt(c);
      if(c.a.carry>0)c.offer('带食回巢',1.43,c.a.home,'将猎获的余粮送回狐穴',1.13,'store');
      if(c.rival)c.offer('驱离竞争者',.65+.45*c.a.boldness,c.rival,'陌生赤尾狐进入巢穴附近',1.35,'challenge');
      if(c.track&&!c.prey)c.offer('循迹追踪',.63+.39*c.hunger,c.track,'沿最近一次发现的猎物痕迹搜索',1.05,'recall');
    },
    bird(c){
      if(c.threat||c.alarm)c.offer('鸣警升空',1.85,c.away,'感知到威胁，鸣叫并向外飞离',1.8,'alarm');
      if(!c.a.built)c.offer('择址筑巢',.96,c.a.home,'选定落脚点，回去筑巢',1,'build');
      if(c.season>=2&&!c.a.wintering)c.offer('秋季迁飞',1.22,c.a.winter,'前往温暖的南岸越冬',1.45,'winter');
      if(c.season<2&&c.a.wintering)c.offer('春季归巢',1.22,c.a.home,'返回繁殖季的巢址',1.45,'spring');
      if(c.prey&&c.hunger>.48)c.offer('俯冲捕食',1.12,c.prey,'附近有一只落单的幼兔',1.6,'hunt',c.prey);
      flock(c,'随群飞行');
    },
    wolf(c){
      hunt(c,true);
      if(c.friend)flock(c,'集结狼群');
      else c.offer('呼唤同群',.57,c.a.home,'暂时落单，向群体活动地靠近并呼唤',.95,'call');
      if(c.rival)c.offer('守卫领地',.88+.35*c.a.boldness,c.rival,'另一狼群接近本群领地',1.32,'challenge');
    },
    raven(c){
      if(c.meat)c.offer('啄食残骸',1.1+.52*c.hunger,c.meat,'发现捕猎后留下的残骸',1.18,'scavenge');
      if(c.a.carry>0)c.offer('飞回藏食',1.8,c.a.home,'把多余的一份食物藏好',1.3,'store');
      if(c.hunter){
        const familiar=c.a.encounters.includes(c.hunter.id);
        c.offer(familiar?'尾随猎手':'试探猎手',.65+.31*c.a.boldness,distance(c.a,c.hunter)>110?c.hunter:c.away,'保持距离，等待捕猎留下食物',1,'follow',c.hunter);
      }
      if(c.larder)c.offer('偷取贮粮',.86+.55*c.hunger,c.larder,'发现了其他个体留下的食物',1.28,'steal',c.larder);
    },
    deer(c){
      flock(c,'归入鹿群');
      if(c.threat||c.alarm)c.offer('示警奔逃',1.8,c.away,'闻到狼的气味或听见警报，向外奔逃',1.85,'alarm');
      if(c.friend&&Math.floor(c.time/4)%3===c.a.id%3)
        c.offer('停步放哨',.95-.5*c.hunger,null,'附近有同伴，停下观察周围',0,'watch');
    }
  };
  window.EcoSpecies={species,rules,distance};
})();
