import { describe,expect,it } from 'vitest';
import { matchesWakePhrase,voiceUsage } from '@/lib/wake-word';
describe('BuddyX wake activation',()=>{
  it('activates on Hey BuddyX',()=>expect(matchesWakePhrase('Hey BuddyX')).toBe(true));
  it('recognizes spaced speech transcription',()=>expect(matchesWakePhrase('hey buddy x, help me')).toBe(true));
  it('does not activate on ordinary conversation',()=>expect(matchesWakePhrase('My buddy is coming over')).toBe(false));
  it('does not activate on a different name',()=>expect(matchesWakePhrase('Hey Buddy')).toBe(false));
  it('does not match a longer unrelated word',()=>expect(matchesWakePhrase('Hey BuddyXylophone')).toBe(false));
  it('reports the voice initialization minimum without adding it again',()=>{expect(voiceUsage(10)).toBe(15);expect(voiceUsage(90)).toBe(90);});
});
