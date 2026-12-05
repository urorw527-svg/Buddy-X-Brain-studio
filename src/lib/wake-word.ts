export function matchesWakePhrase(text: string) {
  return /(?:^|\s)hey[\s,.-]+buddy[\s-]*(?:x|ex|eks)(?=$|[\s,.!?])/i.test(text.trim());
}
export function voiceUsage(seconds: number) { return Math.max(15, seconds); }
