export type SchedulerEnv={APP_URL?:string;REFILL_SCHEDULER_ENABLED?:string};
const issuer='https://token.actions.githubusercontent.com';
let cached:{expires:number;keys:(JsonWebKey&{kid:string})[]}|undefined;
function decode(value:string){return Uint8Array.from(atob(value.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));}
// This endpoint trusts only the scheduled workflow in the project's original
// GitHub repository. Forks, pull requests, other workflows and JWT replay fail.
export async function schedulerIdentity(request:Request,env:SchedulerEnv):Promise<{jti:string;expires:number}|null>{
 try{
  if(env.REFILL_SCHEDULER_ENABLED!=='1'||!env.APP_URL)return null;
  const token=request.headers.get('authorization')?.match(/^Bearer ([A-Za-z0-9_.-]+)$/)?.[1];if(!token||token.length>16000)return null;
  const parts=token.split('.');if(parts.length!==3)return null;
  const header=JSON.parse(new TextDecoder().decode(decode(parts[0]))),claims=JSON.parse(new TextDecoder().decode(decode(parts[1]))),now=Math.floor(Date.now()/1000);
  if(header.alg!=='RS256'||typeof header.kid!=='string'||claims.iss!==issuer||claims.aud!==env.APP_URL.replace(/\/$/,'')+'/api/internal/refill'||claims.repository_id!=='1475860477'||claims.repository_owner_id!=='252963958'||claims.repository!=='likalight1/ghostslot'||claims.ref!=='refs/heads/main'||claims.workflow_ref!=='likalight1/ghostslot/.github/workflows/refill.yml@refs/heads/main'||!['schedule','workflow_dispatch'].includes(claims.event_name)||!Number.isFinite(claims.exp)||claims.exp<=now||claims.exp>now+600||!Number.isFinite(claims.nbf)||claims.nbf>now+30||!Number.isFinite(claims.iat)||claims.iat<now-600||claims.iat>now+30||typeof claims.jti!=='string'||claims.jti.length>200)return null;
  if(!cached||cached.expires<Date.now()||!cached.keys.some(k=>k.kid===header.kid)){
   const response=await fetch(issuer+'/.well-known/jwks',{signal:AbortSignal.timeout(8000)});if(!response.ok)return null;
   const data=await response.json() as {keys:(JsonWebKey&{kid:string})[]};if(!Array.isArray(data.keys))return null;cached={keys:data.keys,expires:Date.now()+300000};
  }
  const jwk=cached.keys.find(k=>k.kid===header.kid);if(!jwk)return null;
  const key=await crypto.subtle.importKey('jwk',jwk,{name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},false,['verify']);
  const valid=await crypto.subtle.verify('RSASSA-PKCS1-v1_5',key,decode(parts[2]),new TextEncoder().encode(parts[0]+'.'+parts[1]));
  return valid?{jti:claims.jti,expires:claims.exp*1000}:null;
 }catch{return null;}
}
