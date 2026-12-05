import { useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { Check, Trash2, Plus, Play, Pause, RotateCcw, Volume2, Download, Undo2 } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { MediaPlayer } from './MediaPlayer';
import { changeWorkspace, saveLibraryItem } from '@/lib/workspace.functions';
import { safeMediaUrl, type WorkspaceSettings } from '@/lib/workspace';

function emitTts(speaking: boolean) {
  window.dispatchEvent(new CustomEvent('buddyx:tts', { detail: { speaking } }));
}

export function readAloud(text: string) {
  if (!('speechSynthesis' in window)) { toast.error('Reading aloud is unavailable in this browser.'); return; }
  window.speechSynthesis.cancel();
  emitTts(false);
  const speech = new SpeechSynthesisUtterance(text.replace(/[*#_`]/g,''));
  speech.lang = /[\u0980-\u09ff]/.test(text) ? 'bn-BD' : 'en-US';
  speech.onstart = () => emitTts(true);
  speech.onend = () => emitTts(false);
  speech.onerror = () => emitTts(false);
  window.speechSynthesis.speak(speech);
}
export function downloadText(filename: string, content: string) {
  const url = URL.createObjectURL(new Blob([content],{type:'text/plain;charset=utf-8'}));
  const anchor = document.createElement('a'); anchor.href = url; anchor.download = filename.replace(/[\\/]/g,'_'); anchor.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}

export function LibraryPanel({settings}: {settings: WorkspaceSettings}) {
  const qc=useQueryClient(); const save=useServerFn(saveLibraryItem);
  const folders=useQuery({queryKey:['folders'],queryFn:async()=>{const r=await supabase.from('folders').select('*').order('name');if(r.error)throw r.error;return r.data;}});
  const items=useQuery({queryKey:['library'],queryFn:async()=>{const r=await supabase.from('library_items').select('*').order('created_at',{ascending:false});if(r.error)throw r.error;return r.data;}});
  const [selected,setSelected]=useState('all'); const [query,setQuery]=useState(''); const [adding,setAdding]=useState(false);
  const [title,setTitle]=useState(''); const [folder,setFolder]=useState('Notes'); const [content,setContent]=useState(''); const [url,setUrl]=useState(''); const [busy,setBusy]=useState(false);
  const [kind,setKind]=useState<'note'|'video'|'music'|'link'>('note');
  return <section className="space-y-3">
    <div className="flex items-center justify-between"><h2 className="font-semibold">Saved library</h2><Button size="icon" variant="ghost" aria-label="Add saved item" onClick={()=>setAdding(!adding)}><Plus/></Button></div>
    <Input placeholder="Search library…" aria-label="Search library" value={query} onChange={e=>setQuery(e.target.value)}/>
    <select aria-label="Library folder" value={selected} onChange={e=>setSelected(e.target.value)} className="h-9 w-full rounded-md border bg-card px-2 text-sm"><option value="all">All folders</option>{folders.data?.map(f=><option value={f.id} key={f.id}>{f.name}</option>)}</select>
    {adding && <form className="space-y-2 border-b pb-4" onSubmit={async(e)=>{e.preventDefault();setBusy(true);try{await save({data:{title,folder,kind,content,url}});await qc.invalidateQueries({queryKey:['library']});await qc.invalidateQueries({queryKey:['folders']});setAdding(false);setTitle('');setContent('');setUrl('');toast.success('Item saved');}catch{toast.error('Could not save this item');}finally{setBusy(false);}}}>
      <Input aria-label="Item title" placeholder="Title" required value={title} onChange={e=>setTitle(e.target.value)}/>
      <Input aria-label="Item folder" placeholder="Folder" required value={folder} onChange={e=>setFolder(e.target.value)}/>
      <select aria-label="Item type" className="h-9 w-full rounded-md border bg-card px-2 text-sm" value={kind} onChange={e=>{const value=e.target.value;if(value==='note'||value==='video'||value==='music'||value==='link')setKind(value);}}><option value="note">Note</option><option value="video">Video</option><option value="music">Music</option><option value="link">Link</option></select>
      {kind==='note'?<Textarea aria-label="Note content" placeholder="Your notes…" required value={content} onChange={e=>setContent(e.target.value)}/>:<Input aria-label="Item URL" type="url" placeholder="https://…" required value={url} onChange={e=>setUrl(e.target.value)}/>}
      <Button type="submit" disabled={busy}>Save item</Button>
    </form>}
    {items.isError && <p role="alert">Could not load saved items.</p>}
    {items.data?.filter(i=>(selected==='all'||i.folder_id===selected)&&`${i.title} ${i.content}`.toLowerCase().includes(query.toLowerCase())).map(i=><article key={i.id} className="space-y-2 border-b py-3">
      <div className="flex items-start justify-between gap-2"><h3 className="min-w-0 break-words text-sm font-semibold">{i.title}</h3><Button size="icon" variant="ghost" aria-label={`Delete ${i.title}`} onClick={async()=>{if(!confirm(`Delete “${i.title}”?`))return;const r=await supabase.from('library_items').delete().eq('id',i.id);if(r.error)toast.error('Could not delete item');else void qc.invalidateQueries({queryKey:['library']});}}><Trash2/></Button></div>
      {i.kind==='note'?<><p className="whitespace-pre-wrap break-words text-sm text-muted-foreground">{i.content}</p><div className="flex gap-1"><Button variant="ghost" size="icon" aria-label={`Read ${i.title}`} onClick={()=>readAloud(i.content)}><Volume2/></Button><Button variant="ghost" size="icon" aria-label={`Download ${i.title}`} onClick={()=>downloadText(i.title+'.txt',i.content)}><Download/></Button></div></>:i.kind==='link'?<a className="break-all text-sm text-primary underline" href={safeMediaUrl(i.url)} target="_blank" rel="noreferrer">{i.url}</a>:<MediaPlayer url={i.url} title={i.title} kind={i.kind==='music'?'music':'video'} large={settings.playerSize==='large'}/>}
    </article>)}
    {items.data?.length===0&&<p className="text-sm text-muted-foreground">No saved items yet.</p>}
  </section>;
}

export function PlannerPanel({onAsk}: {onAsk:(text:string)=>void}) {
  const qc=useQueryClient(); const [day,setDay]=useState(()=>new Date().toLocaleDateString('en-CA')); const [title,setTitle]=useState('');
  const tasks=useQuery({queryKey:['planner',day],queryFn:async()=>{const r=await supabase.from('planner_tasks').select('*').eq('day',day).order('created_at');if(r.error)throw r.error;return r.data;}});
  return <section className="space-y-4"><h2 className="font-semibold">Daily planner</h2><Input type="date" aria-label="Planner date" value={day} onChange={e=>setDay(e.target.value)}/>
    <form className="flex gap-2" onSubmit={async e=>{e.preventDefault();const r=await supabase.from('planner_tasks').insert({title:title.trim(),day});if(r.error){toast.error('Could not add task');return;}setTitle('');void qc.invalidateQueries({queryKey:['planner']});}}><Input aria-label="New task" placeholder="A daily priority…" required value={title} onChange={e=>setTitle(e.target.value)}/><Button size="icon" aria-label="Add task" disabled={!title.trim()}><Plus/></Button></form>
    <p className="text-xs text-muted-foreground">{tasks.data?.filter(t=>t.done).length??0} / {tasks.data?.length??0} complete</p>
    {tasks.data?.map(t=><div key={t.id} className="flex items-center gap-2 border-b py-2"><Button size="icon" variant={t.done?'secondary':'outline'} aria-label={`${t.done?'Reopen':'Complete'} ${t.title}`} onClick={async()=>{const r=await supabase.from('planner_tasks').update({done:!t.done}).eq('id',t.id);if(r.error)toast.error('Could not update task');else void qc.invalidateQueries({queryKey:['planner']});}}><Check className={t.done?'':'opacity-30'}/></Button><span className={`min-w-0 flex-1 break-words text-sm ${t.done?'line-through text-muted-foreground':''}`}>{t.title}</span><Button variant="ghost" size="icon" aria-label={`Delete task ${t.title}`} onClick={async()=>{const r=await supabase.from('planner_tasks').delete().eq('id',t.id);if(r.error)toast.error('Could not delete task');else void qc.invalidateQueries({queryKey:['planner']});}}><Trash2/></Button></div>)}
    <Button variant="outline" className="w-full" onClick={()=>onAsk(`Give me an end-of-day recap of my actual tasks for ${day}, with what I completed and what remains.`)}>Daily recap</Button>
    <FocusTimer/>
  </section>;
}
function FocusTimer(){
  const [minutes,setMinutes]=useState(25);const [remaining,setRemaining]=useState(1500);const [running,setRunning]=useState(false);const deadline=useRef(0);
  useEffect(()=>{if(!running)return;const id=setInterval(()=>{const left=Math.max(0,Math.ceil((deadline.current-Date.now())/1000));setRemaining(left);if(left===0){setRunning(false);toast.success('Focus session complete');readAloud('Your focus session is complete. Time for a break.');}},250);return()=>clearInterval(id);},[running]);
  return <div className="space-y-3 border-t pt-4"><h3 className="text-sm font-semibold">Focus timer</h3><div className="font-display text-4xl tabular-nums">{Math.floor(remaining/60).toString().padStart(2,'0')}:{(remaining%60).toString().padStart(2,'0')}</div><div className="flex items-center gap-2"><Input aria-label="Focus minutes" type="number" min={1} max={180} value={minutes} disabled={running} className="w-20" onChange={e=>{const n=Math.max(1,Math.min(180,Number(e.target.value)||1));setMinutes(n);setRemaining(n*60);}}/><Button size="icon" aria-label={running?'Pause focus':'Start focus'} onClick={()=>{if(!running)deadline.current=Date.now()+remaining*1000;setRunning(!running);}}>{running?<Pause/>:<Play/>}</Button><Button size="icon" variant="ghost" aria-label="Reset focus" onClick={()=>{setRunning(false);setRemaining(minutes*60);}}><RotateCcw/></Button></div></div>;
}

export function StudyPanel({onAsk}:{onAsk:(text:string)=>void}) {
  const [subject,setSubject]=useState('Biology');const [notes,setNotes]=useState('');const [index,setIndex]=useState(0);const [flipped,setFlipped]=useState(false);const [score,setScore]=useState(0);
  const cards=useQuery({queryKey:['flashcards'],queryFn:async()=>{const r=await supabase.from('flashcards').select('*').order('created_at');if(r.error)throw r.error;return r.data;}});
  const selected=cards.data?.filter(c=>c.subject.toLowerCase()===subject.toLowerCase())??[];const card=selected[index%Math.max(1,selected.length)];
  return <section className="space-y-3"><h2 className="font-semibold">Study coach</h2><Input aria-label="Study subject" value={subject} onChange={e=>{setSubject(e.target.value);setIndex(0);setScore(0);setFlipped(false);}}/><Textarea aria-label="Study notes" placeholder="Paste your notes…" value={notes} onChange={e=>setNotes(e.target.value)} rows={5}/><div className="flex flex-wrap gap-2"><Button variant="outline" size="sm" disabled={!subject.trim()} onClick={()=>onAsk(`Explain ${subject} clearly and summarize these notes: ${notes}`)}>Summarize</Button><Button size="sm" disabled={!subject.trim()} onClick={()=>onAsk(`Create 5 study flashcards for ${subject}. Use these notes if provided: ${notes}`)}>Flashcards</Button><Button variant="outline" size="sm" disabled={!subject.trim()} onClick={()=>onAsk(`Quiz me on ${subject} one question at a time. Wait for each answer and explain corrections. Notes: ${notes}`)}>Quick quiz</Button></div>
    {card&&<div className="space-y-3 border-t pt-4"><p className="text-xs text-muted-foreground">Card {index%selected.length+1} of {selected.length} · {score} remembered</p><p className="min-h-20 break-words text-sm">{flipped?card.answer:card.question}</p>{!flipped?<Button variant="outline" onClick={()=>setFlipped(true)}>Reveal answer</Button>:<div className="flex gap-2"><Button onClick={()=>{setScore(score+1);setIndex(index+1);setFlipped(false);}}>Got it</Button><Button variant="outline" onClick={()=>{setIndex(index+1);setFlipped(false);}}>Again</Button></div>}</div>}
  </section>;
}

export function SettingsPanel({settings}:{settings:WorkspaceSettings}) {
  const qc=useQueryClient();const change=useServerFn(changeWorkspace);const [name,setName]=useState('');const [nickname,setNickname]=useState('');const [busy,setBusy]=useState(false);
  const profile=useQuery({queryKey:['profile'],queryFn:async()=>{const r=await supabase.from('profiles').select('*').maybeSingle();if(r.error)throw r.error;return r.data;}});
  useEffect(()=>{setName(profile.data?.name??'');setNickname(profile.data?.nickname??'');},[profile.data]);
  async function update(patch:Partial<WorkspaceSettings>){try{await change({data:{settings:patch,undo:false}});void qc.invalidateQueries({queryKey:['workspace']});}catch{toast.error('Could not save preferences');}}
  return <section className="space-y-4"><h2 className="font-semibold">Your preferences</h2><form className="space-y-2" onSubmit={async e=>{e.preventDefault();setBusy(true);const {data}=await supabase.auth.getUser();if(!data.user){setBusy(false);return;}const r=await supabase.from('profiles').upsert({id:data.user.id,name,nickname});setBusy(false);if(r.error)toast.error('Could not save name');else{void qc.invalidateQueries({queryKey:['profile']});toast.success('Profile saved');}}}><Label htmlFor="profile-name">Name</Label><Input id="profile-name" required value={name} onChange={e=>setName(e.target.value)}/><Label htmlFor="nickname">Nickname</Label><Input id="nickname" value={nickname} onChange={e=>setNickname(e.target.value)}/><Button disabled={busy}>Save profile</Button></form>
    <div className="space-y-2 border-t pt-3"><Label>Theme</Label><div className="flex gap-2">{(['light','dark']as const).map(theme=><Button key={theme} variant={settings.theme===theme?'default':'outline'} size="sm" onClick={()=>update({theme})}>{theme==='light'?'Light':'Dark'}</Button>)}</div><Label>Panel position</Label><div className="flex gap-2">{(['left','right']as const).map(side=><Button key={side} variant={settings.side===side?'default':'outline'} size="sm" onClick={()=>update({side})}>{side==='left'?'Left':'Right'}</Button>)}</div>
    <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={settings.compact} onChange={e=>update({compact:e.target.checked})}/>Compact layout</label><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={settings.avatar} onChange={e=>update({avatar:e.target.checked})}/>Show Buddy</label><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={settings.playerSize==='large'} onChange={e=>update({playerSize:e.target.checked?'large':'normal'})}/>Large player</label>
    <Button variant="outline" className="w-full" onClick={async()=>{try{await change({data:{undo:true}});void qc.invalidateQueries({queryKey:['workspace']});toast.success('Previous layout restored');}catch{toast.error('Could not restore layout');}}}><Undo2/> Undo layout change</Button></div>
  </section>;
}
