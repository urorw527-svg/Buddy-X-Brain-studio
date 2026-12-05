import { useState } from 'react';
import { ExternalLink, FolderPlus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { safeMediaUrl, youtubeId } from '@/lib/workspace';
import { useServerFn } from '@tanstack/react-start';
import { saveLibraryItem } from '@/lib/workspace.functions';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Input } from '@/components/ui/input';

export function MediaPlayer({ url, title, kind = 'video', large = false }: { url: string; title: string; kind?: 'video' | 'music'; large?: boolean }) {
  const safe = safeMediaUrl(url);
  const id = youtubeId(safe);
  const [folder, setFolder] = useState('Media');
  const [saving,setSaving] = useState(false);
  const [failed,setFailed] = useState(false);
  const save = useServerFn(saveLibraryItem);
  const qc = useQueryClient();
  if (!safe) return null;
  return <div className={`w-full space-y-2 ${large ? '' : 'max-w-xl'}`}>
    {id ? <iframe title={title} className="aspect-video w-full rounded-lg border" src={`https://www.youtube-nocookie.com/embed/${id}`} allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowFullScreen />
      : kind === 'music' ? <audio className="w-full" src={safe} controls preload="none" onError={()=>setFailed(true)} />
      : <video className="aspect-video w-full rounded-lg bg-muted" src={safe} controls preload="metadata" onError={()=>setFailed(true)} />}
    {failed && <p role="alert" className="text-xs text-destructive">This media could not play here.</p>}
    <div className="flex flex-wrap items-center gap-2">
      <Button variant="ghost" size="sm" asChild><a href={safe} target="_blank" rel="noreferrer"><ExternalLink /> Open original</a></Button>
      <Input aria-label="Save media folder" value={folder} onChange={e=>setFolder(e.target.value)} className="h-8 w-32" />
      <Button variant="outline" size="sm" disabled={saving || !folder.trim()} onClick={async()=>{
        setSaving(true); try { await save({data:{title,folder:folder.trim(),kind,content:'',url:safe}}); await qc.invalidateQueries({queryKey:['library']}); await qc.invalidateQueries({queryKey:['folders']}); toast.success('Saved to '+folder); } catch {toast.error('Could not save media');} finally {setSaving(false);}
      }}><FolderPlus /> Save</Button>
    </div>
  </div>;
}
