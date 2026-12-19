// Each paint step stores only its bounding rectangle, never a full image snapshot.
export class History {
  constructor(limit=80*1024*1024){this.limit=limit; this.clear();}
  clear(){this.done=[];this.redoStack=[];this.bytes=0;this.truncated=false;}
  add(step){
    this.bytes-=this.redoStack.reduce((n,x)=>n+x.bytes,0);
    this.redoStack=[];this.done.push(step);this.bytes+=step.bytes;
    while(this.bytes>this.limit&&this.done.length>1){this.bytes-=this.done.shift().bytes;this.truncated=true;}
  }
  undo(apply){const step=this.done.pop();if(step){apply(step,false);this.redoStack.push(step);} }
  redo(apply){const step=this.redoStack.pop();if(step){apply(step,true);this.done.push(step);} }
}
