import {notFound} from 'next/navigation';
import InstagramAdminPanel from '@/components/InstagramAdminPanel';
export const dynamic='force-dynamic';
export default function PreviewPanel(){if(process.env.VERCEL_ENV!=='preview')notFound();return <InstagramAdminPanel preview/>}
