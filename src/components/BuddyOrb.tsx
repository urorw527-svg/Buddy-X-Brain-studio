export function BuddyOrb({ size = 48, talking = false }: { size?: number; talking?: boolean }) {
  return (
    <div className={`relative shrink-0 rounded-full buddy-orb ${talking ? "animate-pulse" : ""}`} style={{ width: size, height: size }}>
      <div className="absolute inset-0 flex items-center justify-center gap-[18%]">
        <span className="h-[22%] w-[12%] rounded-full bg-background" />
        <span className="h-[22%] w-[12%] rounded-full bg-background" />
      </div>
    </div>
  );
}
