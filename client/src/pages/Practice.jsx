import { useMemo, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, ArrowRight, Layers, Loader2 } from "lucide-react";
import { api, errorMessage } from "../lib/api";
import { useApi } from "../lib/useApi";
import { useAuth } from "../context/AuthContext";
import { useLanguage } from "../context/LanguageContext";
import { ErrorState, Loading } from "../components/ui/PageState";

const LEVELS = [
  { key: "easy", label: "Easy", cls: "border-success/40 text-success hover:bg-success-soft" },
  { key: "medium", label: "Medium", cls: "border-warn/40 text-warn hover:bg-warn-soft" },
  { key: "hard", label: "Hard", cls: "border-danger/40 text-danger hover:bg-danger-soft" },
];

const name = (n, lang) => (lang === "od" && n?.od) || n?.en || "";

function TopicRow({ index, topic, busy, onStart, lang }) {
  return (
    <li className="flex flex-col gap-3 rounded-2xl border border-line bg-white p-4 shadow-card md:flex-row md:items-center md:justify-between md:p-5">
      <div className="flex min-w-0 items-start gap-3">
        <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-brand-soft text-xs font-extrabold text-brand">{index}</span>
        <div className="min-w-0">
          <h3 className="font-bold text-ink">{name(topic.name, lang)}</h3>
          <p className="text-xs text-muted">{topic.counts.total} questions</p>
        </div>
      </div>
      <div className="grid grid-cols-3 gap-2 md:flex">
        {LEVELS.map((l) => {
          const n = topic.counts[l.key];
          const isBusy = busy === `${topic._id}:${l.key}`;
          return (
            <button
              key={l.key}
              type="button"
              disabled={!n || Boolean(busy)}
              onClick={() => onStart(topic, l.key)}
              aria-label={`${name(topic.name, lang)}, ${l.label}, ${n} questions`}
              className={`flex min-h-11 items-center justify-center gap-1.5 rounded-xl border px-3 text-sm font-bold transition-colors disabled:cursor-not-allowed disabled:border-line disabled:text-muted/60 disabled:hover:bg-transparent md:min-w-[120px] ${l.cls}`}
            >
              {isBusy ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : null}
              {l.label} <span className="text-xs font-semibold opacity-70">· {n} Qs</span>
            </button>
          );
        })}
      </div>
    </li>
  );
}

export default function Practice() {
  const { slug } = useParams();
  const { user } = useAuth();
  const { lang } = useLanguage();
  const navigate = useNavigate();
  const location = useLocation();
  const { data, error, loading, reload, status } = useApi(`/practice/${slug}`);
  const history = useApi(user ? `/practice/${slug}/history` : null);

  const [subjectSlug, setSubjectSlug] = useState(null);
  const [count, setCount] = useState("all");
  const [busy, setBusy] = useState(null);
  const [startError, setStartError] = useState("");

  const subject = useMemo(() => {
    if (!data?.subjects.length) return null;
    return data.subjects.find((s) => s.slug === subjectSlug) || data.subjects[0];
  }, [data, subjectSlug]);

  const start = async (topic, difficulty) => {
    if (!user) return navigate("/login", { state: { from: location.pathname } });
    setBusy(`${topic._id}:${difficulty}`);
    setStartError("");
    try {
      const size = count === "all" ? Math.min(topic.counts[difficulty], 100) : count;
      const res = await api.post("/practice/start", { exam: slug, topic: topic._id, difficulty, count: size });
      navigate(`/test/${res.data.data.slug}`);
    } catch (err) {
      setStartError(errorMessage(err));
      setBusy(null);
    }
  };

  if (loading) return <Loading />;
  if (status === 404) return <ErrorState message="This exam isn’t available yet." backTo="/practice" />;
  if (error) return <ErrorState message={error} onRetry={reload} backTo="/practice" />;

  const main = subject ? subject.topics.filter((t) => !t.extra) : [];
  const extra = subject ? subject.topics.filter((t) => t.extra) : [];
  const recent = (history.data || []).filter((h) => h.attempt).slice(0, 5);

  return (
    <section className="mx-auto flex w-full max-w-[1040px] flex-col gap-7 px-5 py-10 md:py-14">
      <div className="flex flex-col gap-2">
        <Link to={`/exams/${slug}`} className="flex min-h-11 items-center gap-1.5 self-start text-xs font-bold text-brand">
          <ArrowLeft className="size-4" aria-hidden="true" /> {data.exam.name}
        </Link>
        <h1 className="text-[28px] font-extrabold text-ink md:text-[32px]">Topic-wise practice</h1>
        <p className="text-sm text-muted">
          Pick a subject, then a topic and a level. The number on each button is how many questions that level has. Choose 10, 20 or All
          questions per set. New questions come first until you have seen them all.
        </p>
      </div>

      {!data.subjects.length ? (
        <p className="rounded-2xl border border-line bg-white px-5 py-10 text-center text-sm text-muted">Topic-wise questions for this exam are coming soon.</p>
      ) : (
        <>
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div role="tablist" aria-label="Subjects" className="flex flex-wrap gap-2">
              {data.subjects.map((s) => {
                const active = s.slug === subject.slug;
                return (
                  <button
                    key={s._id}
                    role="tab"
                    aria-selected={active}
                    onClick={() => setSubjectSlug(s.slug)}
                    className={`flex min-h-11 items-center gap-2 rounded-full border px-4 text-sm font-bold transition-colors ${
                      active ? "border-brand bg-brand text-white" : "border-line bg-white text-ink hover:border-brand/40"
                    }`}
                  >
                    {name(s.name, lang)} <span className={`text-xs ${active ? "text-white/80" : "text-muted"}`}>{s.total}</span>
                  </button>
                );
              })}
            </div>
            <div className="flex items-center gap-2 text-sm">
              <span className="text-muted">Questions per set</span>
              <div className="flex rounded-xl border border-line bg-white p-1">
                {[10, 20, "all"].map((n) => (
                  <button
                    key={n}
                    onClick={() => setCount(n)}
                    aria-pressed={count === n}
                    className={`min-h-9 rounded-lg px-4 font-bold ${count === n ? "bg-brand-soft text-brand" : "text-muted"}`}
                  >
                    {n === "all" ? "All" : n}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {startError && <p className="rounded-xl bg-danger-soft px-4 py-3 text-sm text-danger">{startError}</p>}

          <ol className="flex flex-col gap-3">
            {main.map((t, i) => (
              <TopicRow key={t._id} index={i + 1} topic={t} busy={busy} onStart={start} lang={lang} />
            ))}
          </ol>

          {extra.length > 0 && (
            <div className="flex flex-col gap-3">
              <h2 className="flex items-center gap-2 text-sm font-extrabold text-ink">
                <Layers className="size-4 text-muted" aria-hidden="true" /> Extra topics
                <span className="font-semibold text-muted">· beyond the main syllabus</span>
              </h2>
              <ol className="flex flex-col gap-3">
                {extra.map((t, i) => (
                  <TopicRow key={t._id} index={main.length + i + 1} topic={t} busy={busy} onStart={start} lang={lang} />
                ))}
              </ol>
            </div>
          )}

          {recent.length > 0 && (
            <div className="flex flex-col gap-3 rounded-2xl border border-line bg-white p-5 shadow-card">
              <h2 className="text-sm font-extrabold text-ink">Your recent sets</h2>
              <ul className="flex flex-col divide-y divide-line">
                {recent.map((h) => {
                  const done = h.attempt.status !== "in_progress";
                  return (
                    <li key={h.slug} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                      <span className="min-w-0 truncate text-ink">{h.title}</span>
                      <Link
                        to={done ? `/attempt/${h.attempt._id}/result` : `/attempt/${h.attempt._id}`}
                        className="flex min-h-11 shrink-0 items-center gap-1 text-xs font-bold text-brand"
                      >
                        {done ? `${h.attempt.score} / ${h.attempt.maxScore}` : "Continue"} <ArrowRight className="size-3.5" aria-hidden="true" />
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </>
      )}
    </section>
  );
}
