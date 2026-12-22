import { RhythmPattern, cellBeats, cellNotes } from "@/shared/music/rhythm";

type OnsetStatus = "hit" | "miss" | null;

interface RhythmNotationProps {
  pattern: RhythmPattern;
  activeBeat: number | null;
  onsetStatus: (onset: number) => OnsetStatus;
  darkMode?: boolean;
  highlight?: string; // id of the cell to point out
}

const START = 48; // room for the time signature
const END = 16;
const PAD = 16; // inset from the beat's edge for onset positions
const STAFF_Y = 78;
const BEAM_Y = STAFF_Y - 42;
const HEIGHT = 110;

const HIT_COLOR = "#22c55e";
const MISS_COLOR = "#ef4444";

// Rests are drawn, not font text: few fonts have the Unicode rest characters.
const Rest = ({ x, value, color }: { x: number; value: number; color: string }) => {
  if (value === 2)
    return <rect x={x - 7} y={STAFF_Y - 6} width={14} height={6} fill={color} />;
  if (value === 0.5 || value === 0.25)
    return (
      <g>
        {value === 0.25 && <circle cx={x} cy={STAFF_Y} r={3} fill={color} />}
        <circle cx={x + 3} cy={STAFF_Y - 8} r={3} fill={color} />
        <path
          d={`M ${x + 3} ${STAFF_Y - 8} C ${x + 9} ${STAFF_Y - 4}, ${x + 6} ${STAFF_Y + 4}, ${x - 3} ${STAFF_Y + 6}`}
          fill="none"
          stroke={color}
          strokeWidth={2.2}
          strokeLinecap="round"
        />
      </g>
    );
  return (
    <g>
      <path
        d={`M ${x - 4} ${STAFF_Y - 14}
            C ${x + 7} ${STAFF_Y - 11}, ${x - 6} ${STAFF_Y - 3}, ${x + 5} ${STAFF_Y}
            C ${x - 6} ${STAFF_Y + 3}, ${x + 7} ${STAFF_Y + 9}, ${x - 3} ${STAFF_Y + 16}`}
        fill="none"
        stroke={color}
        strokeWidth={3}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {value === 1.5 && <circle cx={x + 12} cy={STAFF_Y - 4} r={2} fill={color} />}
    </g>
  );
};

const Note = ({ x, value, color }: { x: number; value: number; color: string }) => (
  <g>
    {value < 4 && (
      <line
        x1={x + 6}
        y1={STAFF_Y - 1}
        x2={x + 6}
        y2={BEAM_Y}
        stroke={color}
        strokeWidth={1.5}
      />
    )}
    <ellipse
      cx={x}
      cy={STAFF_Y}
      rx={6.5}
      ry={5}
      fill={value >= 2 ? "none" : color}
      stroke={color}
      strokeWidth={value >= 2 ? 2 : 0}
      transform={`rotate(-20 ${x} ${STAFF_Y})`}
    />
    {[0.75, 1.5, 3].includes(value) && (
      <circle cx={x + 12} cy={STAFF_Y - 4} r={2} fill={color} />
    )}
  </g>
);

export const RhythmNotation = ({
  pattern,
  activeBeat,
  onsetStatus,
  darkMode = false,
  highlight,
}: RhythmNotationProps) => {
  const staffColor = darkMode ? "#64748b" : "#334155";
  const noteColor = darkMode ? "#e2e8f0" : "#1e293b";
  // Every bar has the same width, whatever its number of beats.
  const beatWidth = 384 / pattern.beats;
  const width = START + pattern.beats * beatWidth + END;
  const xOf = (beat: number) => {
    const start = Math.floor(beat + 1e-6);
    return START + start * beatWidth + PAD + (beat - start) * (beatWidth - PAD);
  };

  const colorFor = (onset: number) => {
    const status = onsetStatus(onset);
    return status === "hit" ? HIT_COLOR : status === "miss" ? MISS_COLOR : noteColor;
  };

  const beam = (from: number, to: number, y: number) => (
    <line
      key={`${from}-${y}`}
      x1={from}
      y1={y}
      x2={to}
      y2={y}
      stroke={staffColor}
      strokeWidth={4}
    />
  );

  const renderCell = ({ cell, beat }: RhythmPattern["cells"][number]) => {
    const notes = cellNotes(cell).map(({ value, at }, i) => ({
      value: cell.tuplet?.written ?? value,
      onset: beat + at,
      x: cell.tuplet
        ? xOf(beat) + (i * cellBeats(cell) * beatWidth) / cell.tuplet.count
        : xOf(beat + at),
    }));
    const short = (i: number) => notes[i]?.value > 0 && notes[i].value < 1;
    // Notes are beamed within one beat only.
    const joined = (i: number) =>
      short(i) &&
      short(i + 1) &&
      Math.floor(notes[i].onset + 1e-6) === Math.floor(notes[i + 1].onset + 1e-6);
    const sixteenth = (i: number) => notes[i]?.value === 0.25;
    const tupletX = (notes[0].x + notes[notes.length - 1].x) / 2 + 6;

    return (
      <g key={beat}>
        {cell.id === highlight && (
          <rect
            x={xOf(beat) - PAD}
            y={8}
            width={cellBeats(cell) * beatWidth}
            height={HEIGHT - 16}
            rx={8}
            fill="#f59e0b"
            opacity={0.2}
          />
        )}
        {notes.map(({ value, onset, x }, i) =>
          value < 0 ? (
            <Rest key={i} x={x} value={-value} color={noteColor} />
          ) : (
            <g key={i}>
              <Note x={x} value={value} color={colorFor(onset)} />
              {joined(i) && beam(x + 5, notes[i + 1].x + 7, BEAM_Y)}
              {sixteenth(i) &&
                (joined(i) && sixteenth(i + 1)
                  ? beam(x + 5, notes[i + 1].x + 7, BEAM_Y + 7)
                  : joined(i - 1)
                    ? !sixteenth(i - 1) && beam(x - 6, x + 7, BEAM_Y + 7)
                    : joined(i) && beam(x + 5, x + 18, BEAM_Y + 7))}
              {short(i) &&
                !joined(i - 1) &&
                !joined(i) &&
                (sixteenth(i) ? [0, 8] : [0]).map((dy) => (
                  <path
                    key={dy}
                    d={`M ${x + 6} ${BEAM_Y + dy} C ${x + 20} ${BEAM_Y + dy + 3}, ${x + 19} ${BEAM_Y + dy + 15}, ${x + 8} ${BEAM_Y + dy + 21}`}
                    fill="none"
                    stroke={colorFor(onset)}
                    strokeWidth={2}
                    strokeLinecap="round"
                  />
                ))}
            </g>
          ),
        )}
        {cell.tie !== undefined && (
          <path
            d={`M ${notes[cell.tie].x} ${STAFF_Y + 9} Q ${(notes[cell.tie].x + notes[cell.tie + 1].x) / 2} ${STAFF_Y + 22} ${notes[cell.tie + 1].x} ${STAFF_Y + 9}`}
            fill="none"
            stroke={noteColor}
            strokeWidth={2}
          />
        )}
        {cell.tuplet && !joined(0) && (
          <path
            d={`M ${notes[0].x} ${BEAM_Y - 4} v -6 H ${tupletX - 10} M ${tupletX + 10} ${BEAM_Y - 10} H ${notes[notes.length - 1].x + 12} v 6`}
            fill="none"
            stroke={noteColor}
          />
        )}
        {cell.tuplet && (
          <text
            x={tupletX}
            y={BEAM_Y - (joined(0) ? 8 : 5)}
            fontSize={14}
            fontStyle="italic"
            textAnchor="middle"
            fill={noteColor}
          >
            {cell.tuplet.count}
          </text>
        )}
      </g>
    );
  };

  return (
    <svg
      viewBox={`0 0 ${width} ${HEIGHT}`}
      style={{ display: "block", width: "100%", height: "auto" }}
    >
      {activeBeat !== null && (
        <rect
          x={START + activeBeat * beatWidth}
          y={8}
          width={beatWidth}
          height={HEIGHT - 16}
          rx={8}
          fill="#3b82f6"
          opacity={0.12}
        />
      )}
      {(pattern.ternary ? [pattern.beats * 3, 8] : [pattern.beats, 4]).map((digit, i) => (
        <text
          key={i}
          x={20}
          y={STAFF_Y - 2 + i * 22}
          fontSize={26}
          fontWeight={700}
          fontFamily="serif"
          textAnchor="middle"
          fill={noteColor}
        >
          {digit}
        </text>
      ))}
      <line x1={START - 8} y1={STAFF_Y} x2={width - 4} y2={STAFF_Y} stroke={staffColor} />
      <line
        x1={width - 4}
        y1={STAFF_Y - 14}
        x2={width - 4}
        y2={STAFF_Y + 14}
        stroke={staffColor}
      />
      {pattern.cells.map(renderCell)}
    </svg>
  );
};
