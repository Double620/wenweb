/* Local spatial queries and shared navigation through the valley. */
(() => {
  'use strict';
  const cell = 128;
  class SpatialGrid {
    constructor() { this.buckets = new Map(); }
    insert(item) {
      const key = Math.floor(item.y / cell) * 32 + Math.floor(item.x / cell);
      if (!this.buckets.has(key)) this.buckets.set(key, []);
      this.buckets.get(key).push(item);
    }
    within(origin, radius) {
      const items = [];
      for (let y = Math.max(0, Math.floor((origin.y-radius)/cell)); y <= Math.floor((origin.y+radius)/cell); y++) {
        for (let x = Math.max(0, Math.floor((origin.x-radius)/cell)); x <= Math.floor((origin.x+radius)/cell); x++) {
          for (const item of this.buckets.get(y*32+x) || []) {
            if (Math.hypot(item.x-origin.x,item.y-origin.y) <= radius) items.push(item);
          }
        }
      }
      return items;
    }
  }
  function navigator(ground) {
    const side = 40, width = 50, paths = new Map();
    const point = n => ({x:(n%side+.5)*width, y:(Math.floor(n/side)+.5)*width});
    const usable = Array.from({length:side*side}, (_,i) => {const p=point(i);return ground(p.x,p.y);});
    function clear(a,b) {
      const steps=Math.ceil(Math.hypot(b.x-a.x,b.y-a.y)/24);
      for(let i=1;i<=steps;i++) if(!ground(a.x+(b.x-a.x)*i/steps,a.y+(b.y-a.y)*i/steps)) return false;
      return true;
    }
    const links=usable.map((ok,i)=>ok?[-side,-1,1,side,-side-1,-side+1,side-1,side+1].map(d=>i+d).filter(n=>usable[n]&&Math.abs(n%side-i%side)<=1&&clear(point(i),point(n))):[]);
    function nearest(p) {
      const x=Math.floor(p.x/width), y=Math.floor(p.y/width);
      let best=-1, dist=Infinity;
      for(let j=Math.max(0,y-1);j<=Math.min(side-1,y+1);j++) for(let i=Math.max(0,x-1);i<=Math.min(side-1,x+1);i++){
        const n=j*side+i, q=point(n), d=Math.hypot(q.x-p.x,q.y-p.y);
        if(usable[n]&&d<dist&&clear(p,q)){best=n;dist=d;}
      }
      return best;
    }
    function waypoint(a,b) {
      if(clear(a,b)) return b;
      const start=nearest(a), end=nearest(b);
      if(start<0||end<0) return a;
      if(!paths.has(end)){
        const next=new Int16Array(side*side).fill(-1), queue=[end]; next[end]=end;
        for(let i=0;i<queue.length;i++) for(const n of links[queue[i]]) if(next[n]<0){next[n]=queue[i];queue.push(n);}
        if(paths.size>=64) paths.delete(paths.keys().next().value);
        paths.set(end,next);
      }
      const next=paths.get(end);
      if(next[start]<0) return a;
      let n=start;
      for(let i=0;i<4&&n!==end&&clear(a,point(next[n]));i++) n=next[n];
      return point(n);
    }
    return {waypoint,clear};
  }
  window.Habitats={SpatialGrid,navigator};
})();
