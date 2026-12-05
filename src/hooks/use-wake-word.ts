import { useCallback, useEffect, useRef, useState } from 'react';
import { matchesWakePhrase } from '@/lib/wake-word';

type Recognition = {
  continuous: boolean; interimResults: boolean; lang: string;
  start(): void; abort(): void;
  onresult: ((event: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; [index: number]: { transcript: string } }> }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  onstart: (() => void) | null;
};
export function useWakeWord(onWake: () => void) {
  const [status,setStatus] = useState<'off'|'starting'|'listening'|'unsupported'|'error'>('off');
  const [error,setError] = useState<string|null>(null);
  const engine = useRef<Recognition|null>(null);
  const active = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout>|null>(null);
  const callback = useRef(onWake);
  useEffect(()=>{callback.current=onWake;},[onWake]);
  const stop = useCallback(()=>{
    active.current=false;
    if(timer.current)clearTimeout(timer.current);
    const rec=engine.current; engine.current=null;
    if(rec){rec.onend=null;rec.onresult=null;rec.onerror=null;rec.onstart=null;rec.abort();}
    setStatus('off');
  },[]);
  const start = useCallback(()=>{
    stop();setError(null);
    const scope=window as unknown as {SpeechRecognition?:new()=>Recognition;webkitSpeechRecognition?:new()=>Recognition};
    const Constructor=scope.SpeechRecognition??scope.webkitSpeechRecognition;
    if(!Constructor){setStatus('unsupported');setError('Wake listening is unavailable in this browser. Use Start voice, or try desktop Chrome.');return;}
    const rec=new Constructor();engine.current=rec;active.current=true;
    rec.continuous=true;rec.interimResults=true;rec.lang='en-US';
    rec.onstart=()=>{if(active.current)setStatus('listening');};
    rec.onresult=(event)=>{
      for(let i=event.resultIndex;i<event.results.length;i++){
        const transcript=event.results[i]?.[0]?.transcript??'';
        if(active.current&&matchesWakePhrase(transcript)){stop();callback.current();return;}
      }
    };
    rec.onerror=(event)=>{
      if(event.error==='no-speech')return;
      active.current=false;
      setStatus('error');
      setError(event.error==='not-allowed'||event.error==='service-not-allowed'?'Microphone access was denied. Allow it in your browser, then enable listening again.':'Wake listening stopped. Enable it again or use Start voice.');
    };
    rec.onend=()=>{
      if(!active.current)return;
      timer.current=setTimeout(()=>{if(active.current){try{rec.start();}catch{active.current=false;setStatus('error');setError('Wake listening stopped. Enable it again.');}}},400);
    };
    setStatus('starting');
    try{rec.start();}catch{active.current=false;setStatus('error');setError('Could not start wake listening.');}
  },[stop]);
  useEffect(()=>{const exit=()=>stop();window.addEventListener('pagehide',exit);return()=>{window.removeEventListener('pagehide',exit);stop();};},[stop]);
  return {status,error,start,stop};
}
