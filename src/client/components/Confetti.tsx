import type { CSSProperties } from "react";

interface ConfettiProps {
  active: boolean;
}

const PARTICLES = Array.from({ length: 48 }, (_, index) => ({
  left: (index * 37 + 11) % 100,
  delay: (index % 12) * 0.018,
  duration: 1.05 + (index % 7) * 0.055,
  dx: ((index * 19) % 220) - 110,
  rotation: 180 + (index * 43) % 540,
  size: 5 + (index % 5) * 2,
}));

export function Confetti({ active }: ConfettiProps) {
  if (!active) return null;
  return (
    <div className="confetti-layer lagoon-confetti-layer" aria-hidden="true">
      {PARTICLES.map((particle, index) => {
        const style: CSSProperties = {
          left: particle.left + "%",
          width: particle.size,
          height: particle.size * 1.6,
          animationDelay: particle.delay + "s",
          animationDuration: particle.duration + "s",
          ["--dx" as string]: particle.dx + "px",
          ["--rot" as string]: particle.rotation + "deg",
          opacity: 0.95,
        };
        return <i key={index} className={"confetti-piece lagoon-confetti-piece confetti-" + (index % 4)} style={style} />;
      })}
    </div>
  );
}
