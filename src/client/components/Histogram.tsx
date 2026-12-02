import type { GlobalStats } from "../../shared/types";

interface HistogramProps {
  global: GlobalStats | null;
  score: number;
}

const GROUPS = [
  { label: "Lost", from: 0, to: 0 },
  { label: "Scraped", from: 100, to: 450 },
  { label: "Solid", from: 500, to: 650 },
  { label: "Sharp", from: 700, to: 850 },
  { label: "Ace", from: 900, to: 950 },
  { label: "Perfect", from: 1000, to: 1000 },
];

export function Histogram({ global, score }: HistogramProps) {
  const counts = GROUPS.map((group) => {
    if (!global) return 0;
    return Object.entries(global.histogram).reduce((sum, [bucket, count]) => {
      const value = Number(bucket);
      return value >= group.from && value <= group.to ? sum + count : sum;
    }, 0);
  });
  const largest = Math.max(1, ...counts);
  const userGroup = GROUPS.findIndex((group) => score >= group.from && score <= group.to);
  return (
    <section className="histogram lagoon-histogram" aria-label="Global score distribution">
      <div className="histogram-heading"><strong>Today&apos;s scorecard</strong><span>{global ? global.players + " players" : "Loading players…"}</span></div>
      <div className="histogram-bars">
        {GROUPS.map((group, index) => (
          <div className={"histogram-row" + (index === userGroup ? " histogram-row-you" : "")} key={group.label}>
            <span className="histogram-label">{group.label}</span>
            <div className="histogram-track">
              <span
                className={"histogram-fill" + (index === userGroup ? " histogram-you" : "")}
                style={{ width: ((counts[index] ?? 0) / largest * 100) + "%" }}
              />
            </div>
            <strong className="histogram-count">{counts[index] ?? 0}</strong>
          </div>
        ))}
      </div>
    </section>
  );
}
