import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient, useMutation } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import ReactMarkdown from 'react-markdown';
import { toast } from 'sonner';
import { Bell, Brain, Download, LogOut, Music, Play, Plus, Send, Trash2, Volume2, Check, MessageSquare, LayoutDashboard, Folder, CalendarDays, GraduationCap, Settings, Menu, X, Search, ArrowLeft } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { sendToBuddy } from '@/lib/buddy.functions';
import { changeWorkspace } from '@/lib/workspace.functions';
import { settingsSchema, defaultSettings, nextReminder, type BuddyAction, type WorkspaceSettings } from '@/lib/workspace';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { AssistantVoice } from '@/components/AssistantVoice';
import { LibraryPanel, PlannerPanel, StudyPanel, SettingsPanel, readAloud, downloadText } from '@/components/WorkspacePanels';
import { MediaPlayer } from '@/components/MediaPlayer';

export const Route = createFileRoute('/_authenticated/chat')({
  head: () => ({ meta: [
    { title: 'BuddyX — personal assistant workspace' },
    { name: 'description', content: 'Your voice-first personal assistant for reminders, daily plans, study, saved media and conversations.' },
    { property: 'og:title', content: 'BuddyX — personal assistant workspace' },
    { property: 'og:description', content: 'An assistant that listens, plans and remembers, with chat as one of its tools.' },
    { property: 'og:type', content: 'website' }, { name: 'twitter:card', content: 'summary' },
  ] }), component: AssistantPage,
});
type Msg = { id: string; role: string; content: string };
const ACT_RE=/\n<!--actions:(.*)-->$/s;
function splitActions(content:string):{text:string;actions:BuddyAction[]}{
  const match=content.match(ACT_RE);if(!match)return {text:content,actions:[]};
  try{return {text:content.replace(ACT_RE,''),actions:JSON.parse(match[1]??'[]') as BuddyAction[]};}catch{return {text:content,actions:[]};}
}
const panels=[{key:'topics',name:'Conversations',icon:MessageSquare},{key:'reminders',name:'Reminders',icon:Bell},{key:'planner',name:'Daily planner',icon:CalendarDays},{key:'library',name:'Saved library',icon:Folder},{key:'study',name:'Study coach',icon:GraduationCap},{key:'memories',name:'Memories',icon:Brain},{key:'settings',name:'Preferences',icon:Settings}] as const;
function beep(){try{const ctx=new AudioContext();[0,.4,.8].forEach(t=>{const o=ctx.createOscillator(),g=ctx.createGain();o.frequency.value=880;o.connect(g);g.connect(ctx.destination);g.gain.setValueAtTime(.2,ctx.currentTime+t);g.gain.exponentialRampToValueAtTime(.001,ctx.currentTime+t+.3);o.start(ctx.currentTime+t);o.stop(ctx.currentTime+t+.3);});setTimeout(()=>void ctx.close(),1600);}catch{}}

function AssistantPage(){
  const qc=useQueryClient(),navigate=useNavigate(),send=useServerFn(sendToBuddy),change=useServerFn(changeWorkspace);
  const [topicId,setTopicId]=useState<string|null>(null),[text,setText]=useState(''),[pending,setPending]=useState<string|null>(null),[view,setView]=useState<'assistant'|'chat'>('assistant'),[drawer,setDrawer]=useState(false),[topicSearch,setTopicSearch]=useState('');
  const inputRef=useRef<HTMLTextAreaElement>(null),endRef=useRef<HTMLDivElement>(null),alarming=useRef(false);
  const profile=useQuery({queryKey:['profile'],queryFn:async()=>{const r=await supabase.from('profiles').select('*').maybeSingle();if(r.error)throw r.error;return r.data;}});
  const workspace=useQuery({queryKey:['workspace'],queryFn:async()=>{const r=await supabase.from('workspace_settings').select('settings').maybeSingle();if(r.error)throw r.error;return settingsSchema.parse(r.data?.settings??defaultSettings);}});
  const settings=workspace.data??defaultSettings;
  const topics=useQuery({queryKey:['topics'],queryFn:async()=>{const r=await supabase.from('topics').select('id,title,updated_at').order('updated_at',{ascending:false});if(r.error)throw r.error;return r.data;}});
  const reminders=useQuery({queryKey:['reminders'],queryFn:async()=>{const r=await supabase.from('reminders').select('*').eq('done',false).order('due_at');if(r.error)throw r.error;return r.data;}});
  const memories=useQuery({queryKey:['memories'],queryFn:async()=>{const r=await supabase.from('memories').select('*').order('created_at',{ascending:false});if(r.error)throw r.error;return r.data;}});
  const tasks=useQuery({queryKey:['planner-overview'],queryFn:async()=>{const day=new Date().toLocaleDateString('en-CA');const r=await supabase.from('planner_tasks').select('*').eq('day',day);if(r.error)throw r.error;return r.data;}});
  const messages=useQuery({queryKey:['messages',topicId],enabled:!!topicId,queryFn:async()=>{if(!topicId)return [];const r=await supabase.from('messages').select('id,role,content').eq('topic_id',topicId).order('created_at');if(r.error)throw r.error;return r.data as Msg[];}});
  const mutation=useMutation({mutationFn:(t:string)=>send({data:{text:t,tz:Intl.DateTimeFormat().resolvedOptions().timeZone,topicId}}),onMutate:t=>setPending(t),onSuccess:async r=>{if(!r.ok){toast.error(r.error);return;}setTopicId(r.topicId);await qc.invalidateQueries();},onError:()=>toast.error('Could not reach BuddyX. Check saved items before repeating an action.'),onSettled:()=>{setPending(null);inputRef.current?.focus();}});
  useEffect(()=>{document.documentElement.classList.toggle('dark',settings.theme==='dark');},[settings.theme]);
  useEffect(()=>{
    const id=setInterval(async()=>{
      if(alarming.current)return;alarming.current=true;
      try{for(const r of reminders.data??[]){if(new Date(r.due_at).getTime()>Date.now())continue;
        const next=nextReminder(r.due_at,r.recurrence);
        const result=await supabase.from('reminders').update(next?{due_at:next}:{done:true}).eq('id',r.id).eq('due_at',r.due_at).eq('done',false).select('id');
        if(result.error||!result.data?.length)continue;
        beep();toast(`Alarm: ${r.title}`,{duration:20000});
        if('Notification'in window&&Notification.permission==='granted')new Notification('BuddyX reminder',{body:r.title});
        void qc.invalidateQueries({queryKey:['reminders']});
      }}finally{alarming.current=false;}
    },5000);return()=>clearInterval(id);
  },[reminders.data,qc]);
  useEffect(()=>{if(view==='chat')endRef.current?.scrollIntoView({behavior:'smooth',block:'end'});},[messages.data,pending,view]);
  async function selectPanel(panel:WorkspaceSettings['panel']){try{await change({data:{settings:{panel},undo:false}});await qc.invalidateQueries({queryKey:['workspace']});}catch{toast.error('Could not open this panel.');}}
  function review(command:string){setText(command);setView('chat');setDrawer(false);setTimeout(()=>inputRef.current?.focus(),0);}
  function ask(command:string){if(mutation.isPending)return;setView('chat');setDrawer(false);mutation.mutate(command);}
  function submit(){const value=text.trim();if(!value||mutation.isPending)return;setText('');ask(value);}
  async function signOut(){await supabase.auth.signOut();await qc.cancelQueries();qc.clear();void navigate({to:'/auth',replace:true});}
  const name=profile.data?.nickname||profile.data?.name||'friend';
  return <div className={`assistant-shell ${settings.side==='right'?'assistant-shell-right':''} ${settings.compact?'assistant-compact':''}`}>
    {drawer&&<div className="fixed inset-0 z-30 bg-background/80 md:hidden" onClick={()=>setDrawer(false)}/>}
    <aside className={`assistant-sidebar ${drawer?'assistant-sidebar-open':''}`}>
      <div className="flex items-center justify-between border-b px-5 py-5"><div className="flex items-center gap-3"><span className="flex size-9 items-center justify-center rounded-lg bg-primary font-bold text-primary-foreground">BX</span><div><p className="font-display text-xl font-semibold">BuddyX</p><p className="text-xs text-muted-foreground">Personal assistant</p></div></div><Button className="md:hidden" size="icon" variant="ghost" aria-label="Close tools" onClick={()=>setDrawer(false)}><X/></Button></div>
      <div className="grid grid-cols-2 gap-2 p-4"><Button variant={view==='assistant'?'default':'outline'} size="sm" onClick={()=>{setView('assistant');setDrawer(false);}}><LayoutDashboard/> Assistant</Button><Button variant={view==='chat'?'default':'outline'} size="sm" onClick={()=>{setView('chat');setDrawer(false);}}><MessageSquare/> Chat</Button></div>
      <nav className="flex flex-wrap gap-1 border-b px-4 pb-4" aria-label="Assistant tools">{panels.map(p=><Button key={p.key} title={p.name} aria-label={p.name} variant={settings.panel===p.key?'secondary':'ghost'} size="icon" onClick={()=>void selectPanel(p.key)}><p.icon/></Button>)}</nav>
      <div className="min-h-0 flex-1 overflow-y-auto p-4">
        {settings.panel==='topics'&&<section className="space-y-3"><div className="flex items-center justify-between"><h2 className="font-semibold">Conversations</h2><Button variant="ghost" size="icon" aria-label="New conversation" onClick={()=>{setTopicId(null);setView('chat');setDrawer(false);}}><Plus/></Button></div><Input aria-label="Search conversations" placeholder="Search topics…" value={topicSearch} onChange={e=>setTopicSearch(e.target.value)}/>{topics.data?.filter(t=>t.title.toLowerCase().includes(topicSearch.toLowerCase())).map(t=><Button key={t.id} variant={topicId===t.id?'secondary':'ghost'} className="h-auto w-full justify-start whitespace-normal py-3 text-left" onClick={()=>{setTopicId(t.id);setView('chat');setDrawer(false);}}><span className="truncate">{t.title}</span></Button>)}{topics.data?.length===0&&<p className="text-sm text-muted-foreground">No conversations yet.</p>}</section>}
        {settings.panel==='reminders'&&<RemindersPanel/>}
        {settings.panel==='planner'&&<PlannerPanel onAsk={ask}/>}
        {settings.panel==='library'&&<LibraryPanel settings={settings}/>}
        {settings.panel==='study'&&<StudyPanel onAsk={ask}/>}
        {settings.panel==='settings'&&<SettingsPanel settings={settings}/>}
        {settings.panel==='memories'&&<section className="space-y-3"><h2 className="font-semibold">Memories</h2>{memories.data?.map(m=><div key={m.id} className="flex items-start gap-2 border-b py-3"><p className="min-w-0 flex-1 break-words text-sm">{m.content}</p><Button variant="ghost" size="icon" aria-label={`Forget ${m.content}`} onClick={async()=>{const r=await supabase.from('memories').delete().eq('id',m.id);if(r.error)toast.error('Could not forget this memory');else void qc.invalidateQueries({queryKey:['memories']});}}><Trash2/></Button></div>)}{memories.data?.length===0&&<p className="text-sm text-muted-foreground">No memories saved yet.</p>}</section>}
      </div>
      <div className="flex items-center justify-between border-t px-4 py-3"><span className="truncate text-sm text-muted-foreground">{name}</span><Button variant="ghost" size="icon" aria-label="Sign out" title="Sign out" onClick={signOut}><LogOut/></Button></div>
    </aside>
    <main className="assistant-main">
      <header className="flex shrink-0 items-center justify-between gap-3 border-b px-4 py-4 md:px-8"><div className="flex min-w-0 items-center gap-2"><Button className="md:hidden" variant="ghost" size="icon" aria-label="Open tools" onClick={()=>setDrawer(true)}><Menu/></Button><h2 className="truncate text-sm font-semibold">{view==='assistant'?'Your workspace':topics.data?.find(t=>t.id===topicId)?.title??'New conversation'}</h2></div><Button variant="ghost" size="sm" onClick={()=>setView(view==='assistant'?'chat':'assistant')}>{view==='assistant'?<MessageSquare/>:<ArrowLeft/>}{view==='assistant'?'Open chat':'Assistant'}</Button></header>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className={view==='assistant'?'px-5 pt-8 md:px-10':'hidden'}><AssistantVoice name={name} showAvatar={settings.avatar} onReview={review}/>
          <div className="mx-auto mt-8 grid max-w-3xl grid-cols-2 gap-3 border-t py-5 md:grid-cols-4">{[{icon:Bell,label:'Upcoming',value:reminders.data?.length??0,panel:'reminders'},{icon:CalendarDays,label:'Today’s tasks',value:tasks.data?.filter(t=>!t.done).length??0,panel:'planner'},{icon:Brain,label:'Memories',value:memories.data?.length??0,panel:'memories'},{icon:Folder,label:'Library',value:'Open',panel:'library'}].map(item=><Button key={item.label} variant="ghost" className="h-auto flex-col items-start gap-2 whitespace-normal border-l py-3" onClick={()=>{void selectPanel(item.panel as WorkspaceSettings['panel']);setDrawer(true);}}><span className="flex items-center gap-2 text-xs text-muted-foreground"><item.icon/>{item.label}</span><span className="text-2xl font-semibold">{item.value}</span></Button>)}</div>
          <div className="mx-auto max-w-3xl border-t pb-8 pt-5"><div className="mb-3 flex items-center justify-between"><h3 className="text-sm font-semibold">Next up</h3><Button size="sm" variant="ghost" onClick={()=>{void selectPanel('reminders');setDrawer(true);}}>View all</Button></div>{reminders.data?.slice(0,2).map(r=><div key={r.id} className="flex flex-wrap items-center justify-between gap-2 border-b py-3 text-sm"><span>{r.title}</span><time className="text-muted-foreground">{new Date(r.due_at).toLocaleString()}</time></div>)}{reminders.data?.length===0&&<p className="text-sm text-muted-foreground">No upcoming reminders.</p>}</div>
        </div>
        {view==='chat'&&<div className="mx-auto max-w-3xl space-y-6 px-5 py-8">{!topicId&&!pending&&<div className="border-b pb-6"><h1 className="font-display text-2xl font-semibold">What do you need, {name}?</h1></div>}{messages.data?.map(m=><Bubble key={m.id} message={m} large={settings.playerSize==='large'}/>)}{pending&&<Bubble message={{id:'pending',role:'user',content:pending}} large={false}/>} {pending&&<p className="text-sm text-muted-foreground">BuddyX is working…</p>}<div ref={endRef}/></div>}
      </div>
      <div className="shrink-0 border-t bg-card px-4 pb-4 pt-3 md:px-8"><div className="mx-auto max-w-3xl"><div className="mb-2 flex flex-wrap gap-1">{settings.shortcuts.map((s,i)=><Button key={i} variant="ghost" size="sm" onClick={()=>review(s.prompt)}>{s.label}</Button>)}<Button size="sm" variant="ghost" onClick={()=>review('Search the latest public news in Bangladesh and globally with dated sources; distinguish public reporting from official social trend rankings.')}><Search/> News</Button><Button size="sm" variant="ghost" onClick={()=>{void selectPanel('planner');setDrawer(true);}}><CalendarDays/> Plan</Button><Button size="sm" variant="ghost" onClick={()=>{void selectPanel('study');setDrawer(true);}}><GraduationCap/> Study</Button></div><div className="flex items-end gap-2 rounded-lg border bg-background p-2"><Textarea ref={inputRef} value={text} onChange={e=>setText(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();submit();}}} placeholder="Ask BuddyX to do something…" aria-label="Assistant command" rows={1} className="max-h-32 min-h-10 resize-none border-0 shadow-none focus-visible:ring-0"/><Button size="icon" aria-label="Send command" onClick={submit} disabled={mutation.isPending||!text.trim()}><Send/></Button></div></div></div>
    </main>
  </div>;
}
function RemindersPanel(){
  const qc=useQueryClient();const [adding,setAdding]=useState(false),[title,setTitle]=useState(''),[due,setDue]=useState(''),[recurrence,setRecurrence]=useState<'once'|'daily'|'weekly'>('once');
  const reminders=useQuery({queryKey:['reminders'],queryFn:async()=>{const r=await supabase.from('reminders').select('*').eq('done',false).order('due_at');if(r.error)throw r.error;return r.data;}});
  return <section className="space-y-3"><div className="flex items-center justify-between"><h2 className="font-semibold">Reminders & alarms</h2><Button size="icon" variant="ghost" aria-label="Add reminder" onClick={()=>setAdding(!adding)}><Plus/></Button></div>
    <Button variant="outline" size="sm" onClick={async()=>{if(!('Notification'in window)){toast.error('Notifications are unavailable here.');return;}const result=await Notification.requestPermission();toast(result==='granted'?'Notifications enabled':'Browser notifications not enabled');}}>Enable notifications</Button>
    {adding&&<form className="space-y-2 border-b pb-4" onSubmit={async e=>{e.preventDefault();const date=new Date(due);if(!Number.isFinite(date.getTime())||date.getTime()<=Date.now()){toast.error('Choose a future reminder time.');return;}const r=await supabase.from('reminders').insert({title:title.trim(),due_at:date.toISOString(),recurrence});if(r.error){toast.error('Could not save reminder');return;}setAdding(false);setTitle('');void qc.invalidateQueries({queryKey:['reminders']});toast.success('Reminder set');}}><Input placeholder="Reminder title" aria-label="Reminder title" required value={title} onChange={e=>setTitle(e.target.value)}/><Input type="datetime-local" aria-label="Reminder time" required value={due} onChange={e=>setDue(e.target.value)}/><select aria-label="Repeat reminder" value={recurrence} onChange={e=>{const v=e.target.value;if(v==='once'||v==='daily'||v==='weekly')setRecurrence(v);}} className="h-9 w-full rounded-md border bg-card px-2 text-sm"><option value="once">Once</option><option value="daily">Every day</option><option value="weekly">Every week</option></select><Button disabled={!title.trim()}>Set reminder</Button></form>}
    {reminders.data?.map(r=><div key={r.id} className="flex items-start gap-2 border-b py-3"><Bell className="mt-1 size-4 shrink-0 text-primary"/><div className="min-w-0 flex-1"><p className="break-words text-sm">{r.title}</p><p className="text-xs text-muted-foreground">{new Date(r.due_at).toLocaleString()}</p><p className="text-xs text-muted-foreground">{r.recurrence==='once'?'One time':r.recurrence==='daily'?'Daily':'Weekly'}</p></div><Button size="icon" variant="ghost" aria-label={`Complete ${r.title}`} onClick={async()=>{const result=await supabase.from('reminders').update({done:true}).eq('id',r.id);if(result.error)toast.error('Could not complete reminder');else void qc.invalidateQueries({queryKey:['reminders']});}}><Check/></Button></div>)}{reminders.data?.length===0&&<p className="text-sm text-muted-foreground">No reminders set.</p>}
  </section>;
}
function Bubble({message,large}:{message:Msg;large:boolean}){
  if(message.role==='user')return <div className="ml-auto max-w-[85%] rounded-lg bg-secondary px-4 py-3 text-sm">{message.content}</div>;
  const {text,actions}=splitActions(message.content);
  return <div className="space-y-3"><p className="text-xs font-semibold text-primary">BuddyX</p><div className="prose prose-sm max-w-none break-words text-foreground [&_a]:text-primary"><ReactMarkdown>{text}</ReactMarkdown></div><Button variant="ghost" size="icon" aria-label="Read reply aloud" title="Read aloud" onClick={()=>readAloud(text)}><Volume2/></Button>{actions.map((a,i)=><ActionCard key={i} action={a} large={large}/>)}</div>;
}
function ActionCard({action:a,large}:{action:BuddyAction;large:boolean}){
  const base='flex flex-wrap items-center gap-2 rounded-lg border bg-card p-3 text-sm';
  if(a.kind==='reminder')return <div className={base}><Bell className="size-4 text-primary"/><span>Reminder set: {a.title} · {new Date(a.due_at).toLocaleString()}{a.recurrence&&a.recurrence!=='once'?` · ${a.recurrence}`:''}</span></div>;
  if(a.kind==='memory')return <div className={base}><Brain className="size-4 text-primary"/>{a.content}</div>;
  if(a.kind==='workspace')return <div className={base}>{a.message}</div>;
  if(a.kind==='library')return <div className={base}><Folder className="size-4"/>Saved {a.title} in {a.folder}</div>;
  if(a.kind==='planner')return <div className={base}>Task added: {a.title}</div>;
  if(a.kind==='study')return <div className={base}>Flashcards saved: {a.subject}</div>;
  if(a.kind==='media')return a.url?<MediaPlayer url={a.url} title={a.query} kind={a.media} large={large}/>:<Button variant="outline" asChild><a href={`https://www.youtube.com/results?search_query=${encodeURIComponent(a.query)}`} target="_blank" rel="noreferrer">{a.media==='music'?<Music/>:<Play/>}Search for {a.query}</a></Button>;
  return <Button variant="outline" onClick={()=>downloadText(a.filename,a.content)}><Download/> Download {a.filename}</Button>;
}
