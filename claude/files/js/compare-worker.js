import {compare} from './compare-core.js';

self.onmessage=({data})=>{
  try{self.postMessage({done:compare(data.old,data.new,data.ignore,p=>self.postMessage({progress:p}))})}
  catch(e){self.postMessage({error:e?.message||String(e)})}
};
