// src/server/keys.ts — every Redis key the app uses. Never build keys inline elsewhere.
export const K = {
  puzzle: (date: string) => `daily:${date}:puzzle`, // string (JSON Puzzle)
  solution: (date: string) => `daily:${date}:solution`, // string (JSON PuzzleSolution)
  postId: (date: string) => `daily:${date}:postId`, // string ('pending' | t3_xxx)
  scores: (date: string) => `daily:${date}:scores`, // zset member=userId score=score
  hist: (date: string) => `daily:${date}:hist`, // hash field=score bucket value=count
  agg: (date: string) => `daily:${date}:agg`, // hash fields: players, wins, parHits
  play: (userId: string, date: string) => `user:${userId}:play:${date}`, // string (JSON PlayRecord)
  stats: (userId: string) => `user:${userId}:stats`, // hash (UserStats fields as strings)
  postDate: (postId: string) => `post:${postId}:date`, // string YYYY-MM-DD
} as const;
