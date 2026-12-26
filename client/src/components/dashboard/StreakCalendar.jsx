import { useEffect, useRef } from "react";

// Practice calendar: one column per week (Mon–Sun), last 13 weeks.
// Green = practised that day (darker = more questions), red = missed a day since joining,
// grey = before you joined, or today when you have not practised yet.
const GREEN = ["#b7e4c7", "#52b788", "#1b7a4f"]; // levels 1–3
const RED = "#f6b8b0";
const GREY = "#f1f2f6";
const ROW_LABELS = ["M", "", "W", "", "F", "", "S"];
const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

// How many days to request so the grid starts on a Monday, 13 weeks back
export function calendarDays(weeks = 13) {
  const today = new Date(Date.now() + 5.5 * 3600 * 1000); // IST date in UTC fields
  const mondayIndex = (today.getUTCDay() + 6) % 7;
  return (weeks - 1) * 7 + mondayIndex + 1;
}

const istToday = () => new Date(Date.now() + 5.5 * 3600 * 1000).toISOString().slice(0, 10);
const istDate = (iso) => new Date(new Date(iso).getTime() + 5.5 * 3600 * 1000).toISOString().slice(0, 10);

function cellColor(d, today, joined) {
  if (d.level > 0) return GREEN[Math.min(d.level, 3) - 1];
  if (d.date >= today || (joined && d.date < joined)) return GREY;
  return RED;
}

export default function StreakCalendar({ days, joinedAt }) {
  const today = istToday();
  const joined = joinedAt ? istDate(joinedAt) : null;
  // On narrow screens the grid scrolls; start scrolled to the latest week
  const scrollRef = useRef(null);
  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollLeft = el.scrollWidth;
  }, [days]);

  const weeks = [];
  for (let i = 0; i < days.length; i += 7) weeks.push(days.slice(i, i + 7));

  let prevMonth = -1;
  const monthLabels = weeks.map((w) => {
    const m = Number(w[0].date.slice(5, 7)) - 1;
    const label = m !== prevMonth ? MONTHS[m] : "";
    prevMonth = m;
    return label;
  });

  const cols = `24px repeat(${weeks.length}, 25px)`;

  return (
    <div>
      <div ref={scrollRef} className="overflow-x-auto pb-1">
        <div
          className="grid w-max gap-[7px]"
          style={{ gridTemplateColumns: cols }}
        >
          <span />
          {monthLabels.map((m, i) => (
            <span key={i} className="text-[11px] whitespace-nowrap text-muted">
              {m}
            </span>
          ))}
          {ROW_LABELS.map((label, row) => (
            <div key={row} className="contents">
              <span className="h-5 text-[11px] leading-5 text-muted">
                {label}
              </span>
              {weeks.map((w, col) => {
                const d = w[row];
                if (!d) return <span key={col} className="h-5" />;
                return (
                  <span
                    key={col}
                    className="h-5 rounded-[3px]"
                    style={{ background: cellColor(d, today, joined) }}
                    title={`${d.date}: ${d.questions ? `${d.questions} questions, ${d.tests} test${d.tests === 1 ? "" : "s"}` : cellColor(d, today, joined) === RED ? "missed" : "no practice"}`}
                  />
                );
              })}
            </div>
          ))}
        </div>
      </div>
      <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-muted">
        <span className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-sm" style={{ background: GREEN[2] }} aria-hidden="true" /> Practised
        </span>
        <span className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-sm" style={{ background: RED }} aria-hidden="true" /> Missed
        </span>
        <span className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-sm" style={{ background: GREY }} aria-hidden="true" /> Not started yet
        </span>
      </div>
    </div>
  );
}
