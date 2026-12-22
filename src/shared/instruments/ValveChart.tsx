import { chartTheme } from "./chartTheme";

interface ValveChartProps {
  // Valve ids in display order, e.g. ["1", "2", "3"]; "T" is the thumb valve.
  valves: string[];
  // Ids of the pressed valves concatenated, e.g. "T12"; "" = open (à vide).
  pressed: string;
  darkMode?: boolean;
}

const R = 24;
const GAP = 64;
const PAD = 36;
const H = 130;

// Valve diagram shared by the brass instruments (trumpet, horn).
export const ValveChart = ({
  valves,
  pressed,
  darkMode = false,
}: ValveChartProps) => {
  const theme = chartTheme(darkMode);
  const W = PAD * 2 + (valves.length - 1) * GAP;

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      style={{ width: "100%", maxWidth: W, height: "auto" }}
      role="img"
      aria-label={pressed ? `Pistons ${pressed}` : "À vide"}
    >
      {valves.map((id, i) => {
        const cx = PAD + i * GAP;
        return (
          <g key={id}>
            <circle
              cx={cx}
              cy={40}
              r={R}
              fill={pressed.includes(id) ? theme.pressed : theme.keyWhite}
              stroke={theme.keyBorder}
              strokeWidth={2}
            />
            <text
              x={cx}
              y={86}
              textAnchor="middle"
              fontSize={13}
              fill={theme.text}
              fontFamily="system-ui"
            >
              {id === "T" ? "Pouce" : id}
            </text>
          </g>
        );
      })}
      {!pressed && (
        <text
          x={W / 2}
          y={118}
          textAnchor="middle"
          fontSize={14}
          fontWeight="bold"
          fill={theme.text}
          fontFamily="system-ui"
        >
          À vide
        </text>
      )}
    </svg>
  );
};
