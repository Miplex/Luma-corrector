// Frame-coalesced updates and finite, cancellable transitions; no trailing slider tween.
export class Motion {
 constructor(){this.jobs=new Map();this.frame=0;this.reduced=matchMedia('(prefers-reduced-motion: reduce)');}
 tween(key,from,to,update,duration=180){
  this.cancel(key);if(this.reduced.matches||duration===0){update(to);return;}
  const start=performance.now();this.jobs.set(key,{tick:now=>{const p=Math.min(1,(now-start)/duration),t=p*p*(3-2*p);update(from.map((v,i)=>v+(to[i]-v)*t));return p<1;},finish:()=>update(to)});this.schedule();
 }
 schedule(){if(!this.frame)this.frame=requestAnimationFrame(now=>{this.frame=0;for(const [key,job] of [...this.jobs])if(!job.tick(now))this.jobs.delete(key);if(this.jobs.size)this.schedule();});}
 cancel(key,finish=false){const job=this.jobs.get(key);this.jobs.delete(key);if(finish)job?.finish();}
}
