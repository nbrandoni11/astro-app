export function verifyCarouselMedia(item:any,expectedId:string,count:7|13){
 if(!item||item.id!==expectedId||item.media_type!=='CAROUSEL_ALBUM'||typeof item.permalink!=='string')throw Error('Unexpected Instagram media');
 const u=new URL(item.permalink);if(u.protocol!=='https:'||!['instagram.com','www.instagram.com'].includes(u.hostname)||!/^\/p\/[A-Za-z0-9_-]+\/$/.test(u.pathname))throw Error('Unexpected Instagram permalink');
 const children=item.children?.data;if(!Array.isArray(children)||children.length!==count||children.some((c:any)=>!c||typeof c.id!=='string'||c.media_type!=='IMAGE')||new Set(children.map((c:any)=>c.id)).size!==count)throw Error('Unexpected carousel children');
 return {status:'published' as const,permalink:u.toString(),images:count};
}
