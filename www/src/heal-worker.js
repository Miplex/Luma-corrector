import {heal} from './heal.js';
self.onmessage=({data})=>{
  try{
    const patch=heal(data);
    self.postMessage({patch},patch?[patch.before.buffer,patch.after.buffer]:[]);
  }catch(err){self.postMessage({error:err.message});}
};
