import { useState } from 'react';
import { Mic, MicOff, Phone, PhoneOff, Play, X, MessageSquare } from 'lucide-react';
import { useLiveVoice, type LiveEvent } from '@/hooks/use-live-voice';
import { useWakeWord } from '@/hooks/use-wake-word';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { BuddyAvatar } from './BuddyAvatar';
import { voiceUsage } from '@/lib/wake-word';

type Caption = { role: 'user'|'assistant'; text: string; start: number; end: number };
export function AssistantVoice({ name, showAvatar, onReview }: {name:string;showAvatar:boolean;onReview:(command:string)=>void}) {
  const [consent,setConsent]=useState(false);
  const [captions,setCaptions]=useState<Caption[]>([]);
  const [draft,setDraft]=useState<string|null>(null);
  const [usage,setUsage]=useState<number|null>(null);
  const [thinking,setThinking]=useState(false);
  function onEvent(event: LiveEvent) {
    if(event.type==='gateway.session.created')setUsage(15);
    if((event.type==='session.usage.updated'||event.type==='session.closed')&&typeof event.usage?.seconds==='number')setUsage(voiceUsage(event.usage.seconds));
    if(event.type==='app.delegation.pending'){setDraft(null);setThinking(true);}
    if(event.type==='app.assistant.draft'){
      const plan=event['plan'];
      if(plan&&typeof plan==='object'&&'command'in plan&&typeof plan.command==='string'){setDraft(plan.command);setThinking(false);}
    }
    if(event.type==='session.output_transcript.delta')setThinking(false);
    if(event.type==='app.closed'){setThinking(false);}
    if(event.type==='session.input_transcript.delta'||event.type==='session.output_transcript.delta'){
      if(typeof event['delta']!=='string')return;
      const role=event.type==='session.input_transcript.delta'?'user':'assistant';
      const text=event['delta'];
      const start=typeof event['start_ms']==='number'?event['start_ms']:0;
      const end=typeof event['end_ms']==='number'?event['end_ms']:start;
      setCaptions(previous=>{
        const rows=[...previous];
        const index=rows.findLastIndex(row=>row.role===role&&start<=row.end+1200&&end>=row.start);
        const row=rows[index];
        if(row)rows[index]={...row,text:row.text+text,end:Math.max(row.end,end),start:Math.min(row.start,start)};
        else rows.push({role,text,start,end});
        return rows.slice(-30);
      });
    }
  }
  const voice=useLiveVoice({onEvent,startData:async()=>{
    const {data}=await supabase.auth.getSession();
    if(!data.session)throw new Error('Please sign in again.');
    return {token:data.session.access_token,tz:Intl.DateTimeFormat().resolvedOptions().timeZone};
  }});
  function startVoice(){wake.stop();setCaptions([]);setDraft(null);setUsage(null);voice.start();}
  const wake=useWakeWord(startVoice);
  const canStart=voice.status==='idle'||voice.status==='closed';
  const listening=wake.status==='listening';
  const state=thinking?'thinking':voice.status==='connected'?'listening':listening?'listening':'ready';
  return <section className="relative flex flex-col items-center text-center">
    <div className="mb-2 flex items-center gap-2 text-xs text-muted-foreground"><span className={`size-2 rounded-full ${listening||voice.status==='connected'?'bg-primary':'bg-muted-foreground'}`}/><span role="status">{listening?'Listening for Hey BuddyX':voice.status==='connecting'?'Connecting voice…':voice.status==='stopping'?'Ending voice…':voice.status==='connected'?'Voice connected':`Ready for you, ${name}`}</span></div>
    {showAvatar&&<BuddyAvatar state={state}/>}
    <h1 className="font-display text-4xl font-semibold">BuddyX</h1>
    <div className="mt-5 flex flex-wrap justify-center gap-2">
      <Button disabled={!canStart} onClick={startVoice}><Phone/> Start voice</Button>
      {canStart?<Button variant="outline" onClick={()=>listening||wake.status==='starting'?wake.stop():setConsent(true)}><Mic/>{listening||wake.status==='starting'?'Disable wake listening':'Enable wake listening'}</Button>:<><Button variant="outline" disabled={voice.status!=='connected'} onClick={()=>voice.setMuted(!voice.muted)}>{voice.muted?<MicOff/>:<Mic/>}{voice.muted?'Unmute':'Mute'}</Button><Button variant="destructive" disabled={voice.status==='stopping'} onClick={()=>{wake.stop();voice.stop();}}><PhoneOff/> End voice</Button></>}
    </div>
    <audio ref={voice.audioRef} controls className={`mt-3 h-8 max-w-full ${canStart?'hidden':''}`} aria-label="BuddyX voice playback"/>
    {voice.playbackBlocked&&<Button variant="outline" onClick={voice.resumePlayback}><Play/> Play voice</Button>}
    {(voice.error||wake.error)&&<p role="alert" className="mt-3 max-w-lg text-sm text-destructive">{voice.error||wake.error}</p>}
    {usage!==null&&<p className="mt-2 text-xs text-muted-foreground">Voice usage: {usage.toFixed(0)} seconds{voice.finalized===false?' · final usage unconfirmed':''}</p>}
    {thinking&&<p className="mt-3 text-sm text-muted-foreground">Working on your request…</p>}
    {captions.length>0&&<div className="mt-5 max-h-44 w-full max-w-xl space-y-2 overflow-y-auto border-t pt-3 text-left" aria-label="Voice captions">{captions.map((c,i)=><p key={i} className="text-sm"><span className="text-muted-foreground">{c.role==='user'?'You':'BuddyX'}: </span>{c.text}</p>)}</div>}
    {draft&&<div className="mt-4 w-full max-w-xl space-y-3 rounded-lg border bg-card p-4 text-left"><p className="text-xs font-semibold text-primary">Prepared command · not saved yet</p><p className="text-sm">{draft}</p><div className="flex gap-2"><Button size="sm" onClick={()=>{onReview(draft);setDraft(null);}}><MessageSquare/> Review command</Button><Button size="sm" variant="ghost" onClick={()=>setDraft(null)}>Dismiss</Button></div></div>}
    {consent&&<div className="fixed inset-0 z-50 flex items-center justify-center bg-background/90 p-4" role="dialog" aria-modal="true" aria-labelledby="wake-title"><div className="w-full max-w-md space-y-4 rounded-lg border bg-card p-6 text-left"><div className="flex items-center justify-between"><h2 id="wake-title" className="text-lg font-semibold">Hey BuddyX listening</h2><Button size="icon" variant="ghost" aria-label="Close listening consent" onClick={()=>setConsent(false)}><X/></Button></div><p className="text-sm text-muted-foreground">Your microphone stays active while this page is open. Your browser’s speech service may process audio to detect “Hey BuddyX”. Detection starts a live voice session, which uses workspace AI credits with a 15-second minimum. It cannot listen when the app is closed.</p><Button className="w-full" onClick={()=>{setConsent(false);wake.start();}}>Allow wake listening</Button></div></div>}
  </section>;
}
