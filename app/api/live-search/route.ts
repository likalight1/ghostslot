import { env } from 'cloudflare:workers';
import { liveSearch,recheckOpening } from '../../../lib/live';
export const dynamic='force-dynamic';
export async function GET(request:Request){
 const headers={'Cache-Control':'no-store'};
 try{const url=new URL(request.url);if(!env.DB)throw new Error('Availability cache is not configured');
 const source=url.searchParams.get('source'),event=url.searchParams.get('event');
 const result=source&&event?await recheckOpening(env.DB,source,event):await liveSearch(env.DB,url.searchParams.get('date')||'any');
 return Response.json(result,{headers});
 }catch(error){return Response.json({error:error instanceof Error?error.message:'Could not read the booking source'},{status:502,headers});}
}
