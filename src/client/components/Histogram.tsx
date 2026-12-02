import type { GlobalStats } from "../../shared/types";
import { SCORE_BUCKETS } from "../../shared/game/constants";
import { scoreBand, type ScoreBand } from "../../shared/game/scoring";

interface HistogramProps {
  global: GlobalStats | null;
  score: number;
}

const GROUPS: readonly ScoreBand[] = ["Tried", "Close", "Solved", "Sharp", "Ace", "Perfect"];

export function Histogram({ global, score }: HistogramProps) {
  const counts = GROUPS.map((band) => {
    if (!global) return 0;
    return SCORE_BUCKETS.reduce((sum, bucket) => (
      scoreBand(bucket) === band ? sum + (global.histogram[String(bucket)] ?? 0) : sum
    ), 0);
  });
  const largest = Math.max(1, ...counts);
  const playerBand = scoreBand(score);
  return (
    <section className="histogram feed-histogram" aria-label="Global score distribution">
      <div className="histogram-heading">
        <strong>Today&apos;s scorecard</strong>
        <span>{global ? global.players + " players" : "Loading players…"}</span>
      </div>
      <div className="histogram-bars">
        {GROUPS.map((band, index) => {
          const mine = band === playerBand;
          const count = counts[index] ?? 0;
          return (
            <div className={"histogram-row" + (mine ? " histogram-row-you" : "")} key={band}>
              <span className="histogram-label">{band}</span>
              <div className="histogram-track">
                <span
                  className={"histogram-fill" + (mine ? " histogram-you" : "")}
                  style={{ width: (count / largest * 100) + "%" }}
                />
              </div>
              <strong className="histogram-count">{count}</strong>
            </div>
          );
        })}
      </div>
    </section>
  );
}
