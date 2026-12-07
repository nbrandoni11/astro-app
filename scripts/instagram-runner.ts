async function main(){
 if(process.env.INSTAGRAM_INTERNAL_RUNNER!=='true')throw Error('Runner interno deshabilitado');
 const [{runInstagramWorker},{GET:generate},{GET:render}]=await Promise.all([
  import('../src/lib/instagram-worker'),import('../src/app/api/general-transits/route'),import('../src/app/api/generate-daily-images/route')
 ]);
 const request:typeof fetch=async(url,init)=>{
  const req=new Request(url,init),path=new URL(req.url).pathname;
  if(path==='/api/general-transits')return generate(req);
  if(path==='/api/generate-daily-images')return render(req);
  throw Error('Ruta interna no permitida');
 };
 const result=await runInstagramWorker({request});
 console.log(`Instagram: ${result.status}`);
}
main().catch(()=>{console.error('Error del runner interno de Instagram');process.exitCode=1});
