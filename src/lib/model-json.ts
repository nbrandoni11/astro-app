/** Preserve original code points; escape only illegal raw control characters inside JSON strings. */
export function parseModelJson(raw:string):unknown{
 try{return JSON.parse(raw)}catch(original){
  let out='',inside=false,escaped=false,changed=false;
  for(const c of raw){const n=c.charCodeAt(0);if(inside&&n<32){if(escaped)throw original;out+='\\u'+n.toString(16).padStart(4,'0');changed=true;continue;}out+=c;if(escaped){escaped=false;continue;}if(inside&&c==='\\'){escaped=true;continue;}if(c==='"')inside=!inside;}
  if(!changed||inside)throw original;
  try{return JSON.parse(out)}catch{throw original}
 }
}
