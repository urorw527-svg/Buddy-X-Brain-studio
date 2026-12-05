import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { BuddyAvatar } from "@/components/BuddyAvatar";
import { BuddyLogo } from "@/components/BuddyLogo";
import { CornerTalkingBuddy } from "@/components/CornerTalkingBuddy";
import { MediaPlayer } from "@/components/MediaPlayer";
import { VoiceWave } from "@/components/VoiceWave";
import { LiveVoiceProvider, useBuddyVoice } from "@/contexts/LiveVoiceContext";

vi.mock("@tanstack/react-router", async () => {
  const actual =
    await vi.importActual<typeof import("@tanstack/react-router")>("@tanstack/react-router");
  return {
    ...actual,
    useNavigate: () => vi.fn(),
  };
});

function VoiceHarness({ fullVisible }: { fullVisible: boolean }) {
  const { setFullViewVisible, setActiveMedia } = useBuddyVoice();
  return (
    <>
      <button type="button" onClick={() => setFullViewVisible(fullVisible)}>
        toggle-full
      </button>
      <button
        type="button"
        onClick={() =>
          setActiveMedia({
            query: "lofi beats",
            media: "music",
            url: "https://www.youtube.com/watch?v=xVf4Zk8CBj0",
          })
        }
      >
        play-lofi
      </button>
    </>
  );
}

describe("Talking interface, humanoid gender avatar, animated logo, and media player", () => {
  it("renders animated speaking mouth and humanoid gender classes", () => {
    const { container } = render(<BuddyAvatar state="speaking" gender="female" />);
    expect(screen.getByRole("img", { name: "BuddyX speaking" })).toBeInTheDocument();
    expect(container.querySelector(".avatar-mouth-speaking")).not.toBeNull();
    expect(container.querySelector(".buddy-avatar-female")).not.toBeNull();
  });

  it("renders animated BuddyLogo with pulse ring when speaking", () => {
    const { container } = render(<BuddyLogo state="speaking" size={40} />);
    expect(container.querySelector(".buddy-logo-speaking")).not.toBeNull();
    expect(container.querySelector(".buddy-logo-ring")).not.toBeNull();
    expect(container.querySelector(".buddy-logo-mouth")).not.toBeNull();
  });

  it("renders VoiceWave bars", () => {
    const { container } = render(<VoiceWave state="speaking" level={0.8} />);
    expect(container.querySelectorAll("span")).toHaveLength(5);
  });

  it("renders MediaPlayer with Play/Pause and Close controls", () => {
    const onClose = vi.fn();
    const qc = new QueryClient();
    render(
      <QueryClientProvider client={qc}>
        <MediaPlayer
          url="https://www.youtube.com/watch?v=xVf4Zk8CBj0"
          title="Sample"
          kind="music"
          autoPlay
          compact
          onClose={onClose}
        />
      </QueryClientProvider>,
    );
    expect(screen.getByRole("button", { name: /pause/i })).toBeInTheDocument();
    screen.getByRole("button", { name: /close/i }).click();
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("keeps CornerTalkingBuddy docked with Resume after pausing and auto-plays active media", () => {
    const qc = new QueryClient();
    render(
      <QueryClientProvider client={qc}>
        <LiveVoiceProvider>
          <VoiceHarness fullVisible={true} />
          <CornerTalkingBuddy />
        </LiveVoiceProvider>
      </QueryClientProvider>,
    );

    expect(screen.queryByLabelText("BuddyX talking corner")).not.toBeInTheDocument();

    act(() => {
      window.dispatchEvent(new CustomEvent("buddyx:tts", { detail: { speaking: true } }));
    });
    expect(screen.getByLabelText("BuddyX talking corner")).toBeInTheDocument();
    expect(screen.getByText("Reading aloud")).toBeInTheDocument();

    act(() => {
      screen.getByRole("button", { name: /pause/i }).click();
    });
    expect(screen.getByText("BuddyX paused")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /resume/i })).toBeInTheDocument();

    act(() => {
      screen.getByText("play-lofi").click();
    });
    expect(screen.getByText("Playing: lofi beats")).toBeInTheDocument();

    act(() => {
      screen.getByText("toggle-full").click();
    });
    expect(screen.queryByText("BuddyX paused")).not.toBeInTheDocument();
    expect(screen.getByText("Playing: lofi beats")).toBeInTheDocument();

    act(() => {
      window.dispatchEvent(new CustomEvent("buddyx:tts", { detail: { speaking: false } }));
    });
  });
});
