import { createClient } from '@supabase/supabase-js';
import type { Database } from '@/integrations/supabase/types';

export async function authorizeVoice(token: string) {
  const url=process.env['SUPABASE_URL'];
  const key=process.env['SUPABASE_PUBLISHABLE_KEY'];
  if(!url||!key)throw new Error('Voice account access is unavailable.');
  const db=createClient<Database>(url,key,{
    auth:{persistSession:false,autoRefreshToken:false},
    global:{headers:{Authorization:`Bearer ${token}`},fetch:(input,init)=>{
      const headers=new Headers(init?.headers);headers.set('apikey',key);
      if(headers.get('Authorization')===`Bearer ${key}`&&key.startsWith('sb_'))headers.delete('Authorization');
      return fetch(input,{...init,headers});
    }},
  });
  const {data,error}=await db.auth.getUser(token);
  if(error||!data.user)throw new Error('Please sign in again before starting voice.');
  const [profile,memories,reminders,tasks]=await Promise.all([
    db.from('profiles').select('name,nickname').eq('id',data.user.id).maybeSingle(),
    db.from('memories').select('content').order('created_at',{ascending:false}).limit(40),
    db.from('reminders').select('title,due_at,recurrence').eq('done',false).limit(20),
    db.from('planner_tasks').select('title,day,done').order('day',{ascending:false}).limit(30),
  ]);
  for(const result of [profile,memories,reminders,tasks])if(result.error)throw new Error('Could not read your assistant context.');
  return JSON.stringify({name:profile.data?.nickname||profile.data?.name||'friend',memories:memories.data,reminders:reminders.data,tasks:tasks.data});
}
