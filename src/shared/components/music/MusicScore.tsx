import { KeyboardEvent, ReactNode, useEffect, useRef } from "react";
import { noteStep, parseNote } from "../../music/notes";

export type Clef = "sol" | "fa";

interface MusicScoreProps {
  notes: string[];
  clef?: Clef;
  activeNote?: string;
  // Position to keep in view, for staves where a note can appear twice.
  // Defaults to the position of activeNote.
  activeIndex?: number;
  onNoteClick?: (note: string, index: number) => void;
  darkMode?: boolean;
  // Per-note color override (e.g. quiz status); wins over activeNote color.
  noteColor?: (note: string, index: number) => string | undefined;
  noteSpacing?: number;
  // Extra controls rendered inside the score box, below the staff.
  children?: ReactNode;
}

export const MusicScore = ({
  notes,
  clef = "sol",
  activeNote,
  activeIndex = activeNote ? notes.indexOf(activeNote) : -1,
  onNoteClick,
  darkMode = false,
  noteColor,
  noteSpacing = 50,
  children,
}: MusicScoreProps) => {
  const containerRef = useRef<HTMLDivElement>(null);

  // The same note sits 12 steps higher in the bass clef.
  const stepOf = (name: string) => {
    const step = noteStep(name);
    return step === null || clef === "sol" ? step : step - 12;
  };

  // Top staff line; pushed down when notes climb past Si Aigu (step -3) so
  // their ledger lines stay inside the box.
  const topStep = Math.min(-3, ...notes.map((n) => stepOf(n) ?? 0));
  const STAFF_Y_START = 35 - topStep * 5;
  const LINE_SPACING = 10; // Space between lines
  const STEP_HEIGHT = LINE_SPACING / 2; // 5px per note step
  const START_OFFSET = 60; // Space for Clef

  const width = START_OFFSET + notes.length * noteSpacing + 40;
  const height = STAFF_Y_START + 110;

  // Center the active note when the staff is wider than the screen.
  useEffect(() => {
    const container = containerRef.current;
    if (!container || activeIndex < 0) return;
    const x = START_OFFSET + activeIndex * noteSpacing;
    container.scrollLeft = x - container.clientWidth / 2;
  }, [activeIndex, noteSpacing]);

  // Colors based on mode
  const staffColor = darkMode ? "#64748b" : "#334155"; // slate-500 / slate-700
  const baseNoteColor = darkMode ? "#e2e8f0" : "#1e293b"; // slate-200 / slate-800
  const activeColor = "#8B5CF6"; // violet
  const bgColor = darkMode ? "#0f172a" : "#f8fafc"; // slate-900 / slate-50
  const borderColor = darkMode ? "#334155" : "#e2e8f0"; // slate-700 / slate-200

  // Helper to draw staff lines
  const renderStaffLines = () => {
    const lines = [];
    for (let i = 0; i < 5; i++) {
      const y = STAFF_Y_START + i * LINE_SPACING;
      lines.push(
        <line
          key={i}
          x1={0}
          y1={y}
          x2={width}
          y2={y}
          stroke={staffColor}
          strokeWidth="1"
        />,
      );
    }
    return lines;
  };

  return (
    <div
      style={{
        width: "100%",
        borderRadius: "0.75rem",
        border: "1px solid",
        padding: "1rem",
        backgroundColor: bgColor,
        borderColor: borderColor,
        transition: "all 0.3s ease",
      }}
    >
      <div
        ref={containerRef}
        style={{ width: "100%", overflowX: "auto", scrollBehavior: "smooth" }}
      >
      <svg
        // As a style: inside a button, a class would shrink it to icon size.
        style={{ display: "block", margin: "0 auto", width, height }}
      >
        {renderStaffLines()}

        {clef === "sol" ? (
          <text
            x={10}
            y={STAFF_Y_START + 4 * LINE_SPACING - 5}
            fontFamily="serif"
            fontSize="65"
            fill={baseNoteColor}
          >
            𝄞
          </text>
        ) : (
          // Drawn, not text: few fonts place 𝄢 with its dots around the Fa line.
          <g fill={baseNoteColor}>
            <circle cx={15} cy={STAFF_Y_START + 10} r={4} />
            <path
              d={`M 12 ${STAFF_Y_START + 9} C 12 ${STAFF_Y_START - 3}, 33 ${STAFF_Y_START - 3}, 33 ${STAFF_Y_START + 11} C 33 ${STAFF_Y_START + 22}, 22 ${STAFF_Y_START + 30}, 10 ${STAFF_Y_START + 35}`}
              fill="none"
              stroke={baseNoteColor}
              strokeWidth={3}
              strokeLinecap="round"
            />
            <circle cx={39} cy={STAFF_Y_START + 5} r={2} />
            <circle cx={39} cy={STAFF_Y_START + 15} r={2} />
          </g>
        )}

        {notes.map((noteName, index) => {
          const step = stepOf(noteName);
          if (step === null) return null;
          const accidental = parseNote(noteName)?.accidental ?? 0;

          const x = START_OFFSET + index * noteSpacing;
          // Calculate Y based on step relative to top line (F5)
          const cy = STAFF_Y_START + step * STEP_HEIGHT;

          const isActive = noteName === activeNote;
          const currentNoteColor =
            noteColor?.(noteName, index) ??
            (isActive ? activeColor : baseNoteColor);

          // Ledger lines
          const renderLedgerLines = () => {
            const lines = [];
            // Top ledger lines (if step <= -2) (A5 and above)
            for (let s = -2; s >= step; s -= 2) {
              const ly = STAFF_Y_START + s * STEP_HEIGHT;
              lines.push(
                <line
                  key={`top-${s}`}
                  x1={x - 14}
                  y1={ly}
                  x2={x + 14}
                  y2={ly}
                  stroke={staffColor}
                  strokeWidth="1"
                />,
              );
            }

            // Bottom ledger lines (if step >= 10) (C4 and below)
            for (let s = 10; s <= step; s += 2) {
              const ly = STAFF_Y_START + s * STEP_HEIGHT;
              lines.push(
                <line
                  key={`bot-${s}`}
                  x1={x - 14}
                  y1={ly}
                  x2={x + 14}
                  y2={ly}
                  stroke={staffColor}
                  strokeWidth="1"
                />,
              );
            }
            return lines;
          };

          return (
            <g
              key={index}
              {...(onNoteClick && {
                role: "button",
                tabIndex: 0,
                "aria-label": noteName,
                "aria-pressed": index === activeIndex,
                style: { cursor: "pointer" },
                onClick: () => onNoteClick(noteName, index),
                onKeyDown: (e: KeyboardEvent) => {
                  if (e.key !== "Enter" && e.key !== " ") return;
                  e.preventDefault();
                  onNoteClick(noteName, index);
                },
              })}
            >
              {/* Hit area */}
              {onNoteClick && (
                <rect
                  x={x - noteSpacing / 2}
                  y={0}
                  width={noteSpacing}
                  height={height}
                  fill="transparent"
                />
              )}

              {renderLedgerLines()}

              {/* Accidental (♯/♭/double sharp) to the left of the note head */}
              {accidental !== 0 && (
                <text
                  x={x - 19}
                  y={cy + 5}
                  fontFamily="serif"
                  fontSize={accidental === 2 ? 20 : 16}
                  fill={currentNoteColor}
                  textAnchor="middle"
                >
                  {/* "×" stands in for 𝄪, which few fonts have. */}
                  {accidental === 2 ? "×" : accidental === 1 ? "♯" : "♭"}
                </text>
              )}

              {/* Note Head */}
              <ellipse
                cx={x}
                cy={cy}
                rx={7}
                ry={5}
                fill={currentNoteColor}
                transform={`rotate(-20 ${x} ${cy})`}
              />

              {/* Stem */}
              {/* Stem direction: usually down for B4 (center line) and above, up for below */}
              {step <= 4 ? (
                // Stem Down (from left side)
                <line
                  x1={x - 6}
                  y1={cy}
                  x2={x - 6}
                  y2={cy + 35}
                  stroke={currentNoteColor}
                  strokeWidth="1.5"
                />
              ) : (
                // Stem Up (from right side)
                <line
                  x1={x + 6}
                  y1={cy}
                  x2={x + 6}
                  y2={cy - 35}
                  stroke={currentNoteColor}
                  strokeWidth="1.5"
                />
              )}
            </g>
          );
        })}
      </svg>
      </div>

      {children != null && (
        <div
          style={{
            marginTop: "0.75rem",
            paddingTop: "0.75rem",
            borderTop: `1px solid ${borderColor}`,
            display: "flex",
            justifyContent: "center",
          }}
        >
          {children}
        </div>
      )}
    </div>
  );
};
