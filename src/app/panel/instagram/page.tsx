import {notFound} from 'next/navigation';
import {isInstagramAdmin} from '@/lib/instagram-admin';
import InstagramAdminPanel from '@/components/InstagramAdminPanel';
export const dynamic='force-dynamic';
export default async function InstagramAdminPage(){
 if(!await isInstagramAdmin())notFound();
 return <InstagramAdminPanel/>;
}
