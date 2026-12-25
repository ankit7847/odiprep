import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, CalendarDays, CheckCircle2, Clock3, Flame, Trophy, Users } from "lucide-react";
import { useApi } from "../lib/useApi";
import { formatClock } from "../lib/format";
import { useAuth } from "../context/AuthContext";
import Button from "../components/ui/Button";
import { ErrorState, Loading } from "../components/ui/PageState";

const FINISHED = ["submitted", "auto_submitted"];

// "01:18:22" until the next quiz (12 AM IST)
function useCountdown(target) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  if (!target) return "";
  const sec = Math.max(0, Math.floor((new Date(target).getTime() - now) / 1000));
  const h = String(Math.floor(sec / 3600)).padStart(2, "0");
  const m = String(Math.floor((sec % 3600) / 60)).padStart(2, "0");
  const s = String(sec % 60).padStart(2, "0");
  return `${h}:${m}:${s}`;
}

const longDate = (ymd) =>
  new Date(`${ymd}T00:00:00+05:30`).toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", timeZone: "Asia/Kolkata" });

function QuizCard({ item }) {
  const { exam, quiz, mine, toppers = [], players = 0 } = item;
  const done = mine && FINISHED.includes(mine.status);
  const running = mine && mine.status === "in_progress";

  return (
    <li className="flex flex-col gap-4 rounded-2xl border border-line bg-white p-5 shadow-card md:p-6">
      <div className="flex items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h2 className="text-[19px] font-extrabold text-ink">{exam.name}</h2>
          <p className="text-xs text-muted">{exam.board}</p>
        </div>
        {done && (
          <span className="flex items-center gap-1 rounded-full bg-success-soft px-2.5 py-1 text-[11px] font-bold text-success">
            <CheckCircle2 className="size-3.5" aria-hidden="true" /> Done
          </span>
        )}
      </div>

      {!quiz ? (
        <p className="rounded-xl bg-canvas px-4 py-3 text-sm text-muted">Questions for this exam are coming soon.</p>
      ) : (
        <>
          <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
            <span>{quiz.totalQuestions} questions</span>
            <span className="flex items-center gap-1">
              <Clock3 className="size-3.5" aria-hidden="true" /> {quiz.durationMinutes} min
            </span>
            <span>
              +{quiz.marking.correct} / −{quiz.marking.negative}
            </span>
            <span className="flex items-center gap-1">
              <Users className="size-3.5" aria-hidden="true" /> {players} played
            </span>
          </p>

          {done ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-brand-soft px-4 py-3">
              <div>
                <p className="text-[11px] font-semibold text-muted">Your score</p>
                <p className="text-xl font-extrabold text-brand">
                  {mine.score} <span className="text-sm font-semibold text-muted">/ {mine.maxScore}</span>
                </p>
              </div>
              <Link to={`/attempt/${mine.attemptId}/result`} className="flex min-h-11 items-center gap-1.5 text-xs font-bold text-brand">
                See answers <ArrowRight className="size-4" aria-hidden="true" />
              </Link>
            </div>
          ) : running ? (
            <Button to={`/attempt/${mine.attemptId}`}>
              Continue quiz <ArrowRight className="size-4" aria-hidden="true" />
            </Button>
          ) : (
            <Button to={`/test/${quiz.slug}`}>
              Start today's quiz <ArrowRight className="size-4" aria-hidden="true" />
            </Button>
          )}

          <div className="border-t border-line pt-4">
            <h3 className="flex items-center gap-1.5 text-xs font-extrabold text-ink">
              <Trophy className="size-4 text-warn" aria-hidden="true" /> Today's toppers
            </h3>
            {toppers.length ? (
              <ol className="mt-2 flex flex-col gap-1.5">
                {toppers.map((t, i) => (
                  <li key={i} className="flex items-center justify-between text-sm">
                    <span className="text-ink">
                      <span className="mr-2 font-bold text-muted">{i + 1}.</span>
                      {t.name}
                    </span>
                    <span className="text-xs text-muted tabular-nums">
                      <b className="text-ink">{t.score}</b> · {formatClock(t.timeTakenSec)}
                    </span>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="mt-2 text-xs text-muted">No one yet. Be the first!</p>
            )}
          </div>
        </>
      )}
    </li>
  );
}

export default function DailyQuiz() {
  const { user, loading: authLoading } = useAuth();
  // Wait for the login check so the request carries the token (your score, your status)
  const { data, error, loading, reload } = useApi(authLoading ? null : "/tests/daily-quiz/today");
  const countdown = useCountdown(data?.nextQuizAt);

  // Exams that have a quiz first
  const items = useMemo(() => (data ? [...data.items].sort((a, b) => Number(!a.quiz) - Number(!b.quiz)) : []), [data]);
  const streak = user?.streak?.current || 0;

  return (
    <section className="mx-auto w-full max-w-[1440px] px-5 py-10 md:px-16 md:py-14">
      <div className="flex flex-col gap-5 rounded-2xl bg-ink p-6 text-white md:flex-row md:items-end md:justify-between md:p-8">
        <div className="flex flex-col gap-2">
          <p className="flex items-center gap-1.5 text-xs font-semibold text-navy-muted">
            <CalendarDays className="size-4" aria-hidden="true" /> {data ? longDate(data.date) : "Today"}
          </p>
          <h1 className="text-[28px] font-extrabold md:text-[34px]">Daily Quiz</h1>
          <p className="max-w-[520px] text-sm text-navy-muted">
            10 quick questions for your exam, every day. Keep your streak alive and see where you stand among today's students.
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          {user && (
            <span className="flex items-center gap-2 rounded-xl bg-white/10 px-4 py-3 text-sm font-bold">
              <Flame className={`size-5 ${streak ? "text-[#ffb35c]" : "text-navy-muted"}`} aria-hidden="true" />
              {streak}-day streak
            </span>
          )}
          {countdown && (
            <span className="flex flex-col rounded-xl bg-white/10 px-4 py-2">
              <span className="text-[11px] text-navy-muted">Next quiz in</span>
              <span className="text-lg font-extrabold tabular-nums">{countdown}</span>
            </span>
          )}
        </div>
      </div>

      {!user && (
        <p className="mt-5 rounded-xl bg-brand-soft px-4 py-3 text-sm text-brand">
          <Link to="/login" className="font-bold underline">
            Log in
          </Link>{" "}
          to save your score and build a streak.
        </p>
      )}

      {loading && <Loading label="Getting today's quiz…" />}
      {error && <ErrorState message={error} onRetry={reload} />}
      {data && !items.length && <p className="py-16 text-center text-sm text-muted">No exams added yet.</p>}
      {items.length > 0 && (
        <ul className="mt-7 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((item) => (
            <QuizCard key={item.exam._id} item={item} />
          ))}
        </ul>
      )}
    </section>
  );
}
