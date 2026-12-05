import { useCallback, useEffect, useRef, useState } from "react";

export type LiveEvent = {
  type: string;
  reason?: string;
  error?: { message?: string };
  usage?: { seconds?: number };
  finalized?: boolean;
  data?: string;
  [key: string]: unknown;
};

type LiveState = {
  status: "idle" | "connecting" | "connected" | "stopping" | "closed";
  error: string | null;
  hasConnected: boolean;
  finalized: boolean | null;
  muted: boolean;
  playbackBlocked: boolean;
  speaking: boolean;
  audioLevel: number;
};

const initialState: LiveState = {
  status: "idle",
  error: null,
  hasConnected: false,
  finalized: null,
  muted: false,
  playbackBlocked: false,
  speaking: false,
  audioLevel: 0,
};

function floatToPcm16Base64(input: Float32Array): string {
  const pcm = new Int16Array(input.length);
  for (let i = 0; i < input.length; i++) {
    const sample = Math.max(-1, Math.min(1, input[i] ?? 0));
    pcm[i] = sample < 0 ? sample * 0x8000 : sample * 0x7fff;
  }
  const bytes = new Uint8Array(pcm.buffer);
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function base64Pcm16ToFloat32(base64: string): Float32Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const pcm = new Int16Array(bytes.buffer, bytes.byteOffset, Math.floor(bytes.byteLength / 2));
  const float32 = new Float32Array(pcm.length);
  for (let i = 0; i < pcm.length; i++) {
    float32[i] = (pcm[i] ?? 0) / 0x8000;
  }
  return float32;
}

export function useLiveVoice(
  options: {
    url?: string;
    startData?: () => Promise<{ token: string; tz: string }>;
    onEvent?: (event: LiveEvent) => void | Promise<void>;
  } = {},
) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const controller = useRef<ReturnType<typeof createLiveVoice> | null>(null);
  const mounted = useRef(false);
  const latest = useRef(options);
  const [call, setCall] = useState(initialState);

  useEffect(() => {
    latest.current = options;
  });
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      const voice = controller.current;
      controller.current = null;
      voice?.stop();
    };
  }, []);

  const start = useCallback(() => {
    if (!mounted.current || controller.current) return;
    let endpoint: URL;
    try {
      endpoint = new URL(latest.current.url ?? "/api/live", window.location.href);
      if (endpoint.protocol === "https:") endpoint.protocol = "wss:";
      if (endpoint.protocol === "http:") endpoint.protocol = "ws:";
    } catch {
      setCall((previous) => ({ ...previous, error: "Invalid voice connection URL." }));
      return;
    }

    const voice = createLiveVoice({
      url: endpoint.href,
      startData: () =>
        latest.current.startData?.() ?? Promise.reject(new Error("Sign in to start voice.")),
      onEvent(event) {
        if (!mounted.current || controller.current !== voice) return;
        if (event.type === "app.connected") {
          setCall((previous) => ({ ...previous, status: "connected", hasConnected: true }));
        } else if (event.type === "app.stopping") {
          setCall((previous) => ({
            ...previous,
            status: "stopping",
            playbackBlocked: false,
            speaking: false,
            audioLevel: 0,
          }));
        } else if (event.type === "app.closed") {
          controller.current = null;
          setCall((previous) => ({
            ...previous,
            status: "closed",
            muted: false,
            playbackBlocked: false,
            speaking: false,
            audioLevel: 0,
            finalized: event.finalized === true,
          }));
        } else if (event.type === "app.speaking") {
          setCall((previous) => ({
            ...previous,
            speaking: Boolean(event["active"]),
            audioLevel: typeof event["level"] === "number" ? event["level"] : previous.audioLevel,
          }));
        } else if (event.type === "app.level") {
          if (typeof event["level"] === "number") {
            const level = event["level"];
            setCall((previous) => ({ ...previous, audioLevel: level }));
          }
        } else if (event.type === "app.playback.blocked" || event.type === "app.playback.resumed") {
          setCall((previous) => ({
            ...previous,
            playbackBlocked: event.type === "app.playback.blocked",
          }));
        } else if (["app.error", "gateway.error", "error"].includes(event.type)) {
          setCall((previous) => ({
            ...previous,
            error: event.error?.message ?? "Voice request failed.",
          }));
        }
        try {
          void Promise.resolve(latest.current.onEvent?.(event)).catch(() => {
            console.error("Live UI event handler failed");
          });
        } catch {
          console.error("Live UI event handler failed");
        }
      },
    });
    controller.current = voice;
    setCall({ ...initialState, status: "connecting" });
    void voice.start();
  }, []);

  const stop = useCallback(() => {
    controller.current?.stop();
  }, []);
  const setMuted = useCallback((muted: boolean) => {
    if (controller.current?.setMuted(muted)) setCall((previous) => ({ ...previous, muted }));
  }, []);
  const resumePlayback = useCallback(() => {
    void controller.current?.resumePlayback();
  }, []);

  return { ...call, audioRef, start, stop, setMuted, resumePlayback };
}

type LiveOptions = {
  url: string;
  startData: () => Promise<{ token: string; tz: string }>;
  onEvent: (event: LiveEvent) => void;
};

function createLiveVoice(options: LiveOptions) {
  let state: "idle" | "starting" | "active" | "stopping" | "closed" = "idle";
  let socket: WebSocket | undefined;
  let microphone: MediaStream | undefined;
  let inputCtx: AudioContext | undefined;
  let outputCtx: AudioContext | undefined;
  let processor: ScriptProcessorNode | undefined;
  let sourceNode: MediaStreamAudioSourceNode | undefined;
  let heartbeat: ReturnType<typeof setInterval> | undefined;
  let deadline: ReturnType<typeof setTimeout> | undefined;
  let nextStartTime = 0;
  const activeSources = new Set<AudioBufferSourceNode>();
  let finalized = false;
  let muted = false;
  let speaking = false;
  let speakingIdleTimer: ReturnType<typeof setTimeout> | undefined;
  let lastLevelEmitAt = 0;

  function starting() {
    return state === "starting";
  }

  function send(event: object) {
    if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify(event));
  }

  function sampleRms(samples: Float32Array): number {
    if (samples.length === 0) return 0;
    let sum = 0;
    const step = Math.max(1, Math.floor(samples.length / 128));
    let count = 0;
    for (let i = 0; i < samples.length; i += step) {
      const value = samples[i] ?? 0;
      sum += value * value;
      count++;
    }
    const rms = Math.sqrt(sum / Math.max(1, count));
    return Math.min(1, Number((rms * 4.5).toFixed(2)));
  }

  function setSpeakingState(active: boolean, level?: number) {
    clearTimeout(speakingIdleTimer);
    if (speaking !== active) {
      speaking = active;
      options.onEvent({ type: "app.speaking", active, level: active ? (level ?? 0.45) : 0 });
    } else if (active && typeof level === "number") {
      const now = Date.now();
      if (now - lastLevelEmitAt >= 90) {
        lastLevelEmitAt = now;
        options.onEvent({ type: "app.level", level });
      }
    }
  }

  function clearPlayback() {
    clearTimeout(speakingIdleTimer);
    for (const node of activeSources) {
      try {
        node.stop();
      } catch {
        // already stopped
      }
    }
    activeSources.clear();
    nextStartTime = 0;
    setSpeakingState(false, 0);
  }

  function stopAudio() {
    clearPlayback();
    processor?.disconnect();
    sourceNode?.disconnect();
    processor = undefined;
    sourceNode = undefined;
    microphone?.getTracks().forEach((track) => track.stop());
    microphone = undefined;
    void inputCtx?.close();
    void outputCtx?.close();
    inputCtx = undefined;
    outputCtx = undefined;
  }

  function release() {
    if (state === "closed") return;
    state = "closed";
    clearInterval(heartbeat);
    clearTimeout(deadline);
    clearTimeout(speakingIdleTimer);
    window.removeEventListener("pagehide", stop);
    stopAudio();
    socket?.close();
    options.onEvent({ type: "app.closed", finalized });
  }

  function stop() {
    if (state === "stopping" || state === "closed") return;
    state = "stopping";
    try {
      send({ type: "session.close" });
    } catch {
      return release();
    }
    stopAudio();
    clearInterval(heartbeat);
    clearTimeout(deadline);
    deadline = setTimeout(release, 5_000);
    options.onEvent({ type: "app.stopping" });
    if (!socket || socket.readyState !== WebSocket.OPEN) release();
  }

  function setMuted(value: boolean) {
    if (state !== "starting" && state !== "active") return false;
    muted = value;
    microphone?.getAudioTracks().forEach((track) => {
      track.enabled = !muted;
    });
    return true;
  }

  async function resumePlayback() {
    if (!outputCtx || (state !== "starting" && state !== "active")) return;
    try {
      await outputCtx.resume();
      if (outputCtx.state === "running") {
        options.onEvent({ type: "app.playback.resumed" });
      } else {
        options.onEvent({ type: "app.playback.blocked" });
      }
    } catch {
      options.onEvent({ type: "app.playback.blocked" });
    }
  }

  function fail(message: string) {
    if (state === "stopping" || state === "closed") return;
    options.onEvent({ type: "app.error", error: { message } });
    stop();
  }

  function playChunk(base64: string) {
    if (!outputCtx || (state !== "active" && state !== "starting")) return;
    if (outputCtx.state === "suspended") {
      options.onEvent({ type: "app.playback.blocked" });
    }
    const samples = base64Pcm16ToFloat32(base64);
    if (samples.length === 0) return;
    const level = Math.max(0.22, sampleRms(samples));
    const buffer = outputCtx.createBuffer(1, samples.length, 24000);
    buffer.getChannelData(0).set(samples);
    const source = outputCtx.createBufferSource();
    source.buffer = buffer;
    source.connect(outputCtx.destination);
    const now = outputCtx.currentTime;
    const startAt = Math.max(now, nextStartTime);
    nextStartTime = startAt + buffer.duration;
    activeSources.add(source);
    setSpeakingState(true, level);
    source.onended = () => {
      activeSources.delete(source);
      if (activeSources.size === 0) {
        clearTimeout(speakingIdleTimer);
        speakingIdleTimer = setTimeout(() => {
          if (activeSources.size === 0) setSpeakingState(false, 0);
        }, 200);
      }
    };
    source.start(startAt);
  }

  async function start() {
    if (state !== "idle") return;
    state = "starting";
    window.addEventListener("pagehide", stop);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true },
      });
      microphone = stream;
      if (!starting()) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }

      inputCtx = new AudioContext({ sampleRate: 16000 });
      outputCtx = new AudioContext({ sampleRate: 24000 });
      await outputCtx.resume().catch(() => {});
      if (outputCtx.state === "suspended") {
        options.onEvent({ type: "app.playback.blocked" });
      }

      for (const track of stream.getAudioTracks()) {
        track.enabled = !muted;
        track.addEventListener("ended", stop);
      }

      const auth = await options.startData();
      if (!starting()) return;

      socket = new WebSocket(options.url);
      deadline = setTimeout(() => fail("Voice session did not start"), 20_000);

      socket.onopen = () => {
        if (!starting()) return release();
        send({ type: "app.start", ...auth });
      };

      socket.onmessage = ({ data }) => {
        try {
          const event: LiveEvent = JSON.parse(data);
          if (event.type === "session.started") {
            if (starting()) {
              state = "active";
              clearTimeout(deadline);
              if (inputCtx && microphone) {
                sourceNode = inputCtx.createMediaStreamSource(microphone);
                processor = inputCtx.createScriptProcessor(4096, 1, 1);
                processor.onaudioprocess = (e) => {
                  if (state !== "active" || muted) return;
                  const chunk = e.inputBuffer.getChannelData(0);
                  if (!speaking) {
                    const now = Date.now();
                    if (now - lastLevelEmitAt >= 100) {
                      lastLevelEmitAt = now;
                      options.onEvent({ type: "app.level", level: sampleRms(chunk) });
                    }
                  }
                  send({ type: "audio", data: floatToPcm16Base64(chunk) });
                };
                sourceNode.connect(processor);
                processor.connect(inputCtx.destination);
              }
              heartbeat = setInterval(() => {
                if (state === "active") send({ type: "gateway.heartbeat" });
              }, 15_000);
              options.onEvent({ type: "app.connected" });
            }
          } else if (event.type === "audio" && typeof event.data === "string") {
            playChunk(event.data);
          } else if (event.type === "interrupted") {
            clearPlayback();
          } else if (event.type === "session.closed") {
            finalized =
              typeof event.usage?.seconds === "number" &&
              Number.isFinite(event.usage.seconds) &&
              event.usage.seconds >= 0;
            options.onEvent(event);
            return release();
          } else if (event.type === "app.error" || event.type === "gateway.error") {
            options.onEvent(event);
            return stop();
          }
          options.onEvent(event);
        } catch {
          fail("Invalid voice event");
        }
      };

      socket.onerror = () => fail("Voice connection failed");
      socket.onclose = () => {
        if (state !== "stopping" && state !== "closed") {
          options.onEvent({
            type: "app.error",
            error: { message: "Voice control connection closed" },
          });
        }
        release();
      };
    } catch (error) {
      fail(error instanceof Error ? error.message : "Microphone startup failed");
    }
  }

  return { start, stop, setMuted, resumePlayback };
}
