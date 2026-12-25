import type { TimerState } from '@shared/models';
import { formatClock } from '@shared/engines/timerEngine';

interface TimerRingProps {
  state: TimerState;
  remainingSeconds: number;
  plannedSeconds: number;
  overtimeSeconds?: number;
  selectedMinutes?: number;
  size?: number;
  subtitle?: string;
}

export function TimerRing({
  state,
  remainingSeconds,
  plannedSeconds,
  overtimeSeconds = 0,
  selectedMinutes = 25,
  size = 200,
  subtitle,
}: TimerRingProps) {
  const strokeWidth = 10;
  const radius = (size - strokeWidth * 2) / 2;
  const circumference = 2 * Math.PI * radius;

  const progress =
    state === 'idle'
      ? 0.25 // subtle highlight arc matching UI_DESIGN_GUIDE rule #7
      : state === 'overtime'
        ? 1
        : plannedSeconds > 0
          ? Math.max(0.02, Math.min(1, 1 - remainingSeconds / plannedSeconds))
          : 0;

  const ringColor =
    state === 'break'
      ? 'var(--ff-mint)'
      : state === 'paused'
        ? 'var(--ff-amber)'
        : state === 'overtime'
          ? 'var(--ff-coral)'
          : 'var(--ff-accent)';

  const dashOffset = circumference * (1 - progress);
  const rotation = state === 'idle' ? 170 : -90;

  const displayTime =
    state === 'idle'
      ? formatClock(selectedMinutes * 60)
      : state === 'overtime'
        ? `+${formatClock(overtimeSeconds)}`
        : formatClock(remainingSeconds);

  const stateLabel =
    state === 'idle'
      ? 'READY'
      : state === 'focusing'
        ? 'FOCUSING'
        : state === 'paused'
          ? 'PAUSED'
          : state === 'break'
            ? 'BREAK'
            : state === 'overtime'
              ? 'OVERTIME'
              : 'COMPLETE';

  return (
    <div
      className="relative flex items-center justify-center select-none"
      style={{ width: size, height: size }}
    >
      <svg width={size} height={size} className="overflow-visible">
        <defs>
          <filter id="ff-ring-glow" x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur stdDeviation="5" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>
        {/* Inner translucent disc */}
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius - strokeWidth}
          fill="rgba(0, 0, 0, 0.28)"
        />
        {/* Full track for ALL states */}
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="rgba(255, 255, 255, 0.08)"
          strokeWidth={strokeWidth}
        />
        {/* Progress / idle highlight arc */}
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={ringColor}
          strokeOpacity={state === 'idle' ? 0.55 : 0.95}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          transform={`rotate(${rotation} ${size / 2} ${size / 2})`}
          filter="url(#ff-ring-glow)"
          style={{ transition: 'stroke-dashoffset 0.7s ease-out, stroke 0.25s ease' }}
        />
      </svg>

      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span
          className="text-[10px] font-semibold tracking-[0.22em]"
          style={{ color: ringColor }}
        >
          {stateLabel}
        </span>
        <span
          className="ff-tabular mt-1 font-extralight tracking-tight"
          style={{ fontSize: size >= 190 ? '40px' : '32px', lineHeight: 1.05 }}
        >
          {displayTime}
        </span>
        {subtitle && (
          <span className="mt-1.5 max-w-[140px] truncate text-[11px] text-[var(--ff-text-muted)]">
            {subtitle}
          </span>
        )}
      </div>
    </div>
  );
}
