"use client";

/// 多空比例条: 水平绿/红条 + 百分比标签
export function LongShortBar({
  longWeighted,
  shortWeighted,
  delayed = true,
}: {
  longWeighted: number;
  shortWeighted: number;
  delayed?: boolean;
}) {
  const total = longWeighted + shortWeighted;
  let longPercent = 50;
  let shortPercent = 50;

  if (total > 0) {
    longPercent = Math.round((longWeighted / total) * 100);
    shortPercent = 100 - longPercent;
  }

  const hasParticipants = total > 0;

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between text-sm">
        <span className="text-long font-bold">Long {longPercent}%</span>
        <span className="text-short font-bold">Short {shortPercent}%</span>
      </div>

      {/* 比例条 */}
      <div className="w-full h-4 bg-white/5 rounded-full overflow-hidden flex relative">
        {hasParticipants ? (
          <>
            <div
              className="h-full bg-long transition-all duration-500"
              style={{ width: `${longPercent}%` }}
            />
            {/* 中间分界线 */}
            <div className="absolute inset-y-0 left-1/2 w-0.5 bg-white/30" style={{ left: `${longPercent}%` }} />
            <div
              className="h-full bg-short transition-all duration-500"
              style={{ width: `${shortPercent}%` }}
            />
          </>
        ) : (
          <div className="w-full flex items-center justify-center text-xs text-muted animate-pulse">
            Waiting for participants
          </div>
        )}
      </div>

      {/* 延迟提示 */}
      {delayed && hasParticipants && (
        <p className="text-xs text-muted text-center">
          Data delayed ~1 minute
        </p>
      )}
    </div>
  );
}
