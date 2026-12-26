import { useMemo, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, ArrowRight, CheckCircle2, ChevronDown, Layers, Loader2, RotateCcw, XCircle } from "lucide-react";
import { api, errorMessage } from "../lib/api";
import { useApi } from "../lib/useApi";
import { useAuth } from "../context/AuthContext";
import { useLanguage } from "../context/LanguageContext";
import { ErrorState, Loading } from "../components/ui/PageState";

const LEVELS = [
  { key: "easy", label: "Easy", cls: "border-success/40 text-success hover:bg-success-soft", activeCls: "bg-success-soft border-success" },
  { key: "medium", label: "Medium", cls: "border-warn/40 text-warn hover:bg-warn-soft", activeCls: "bg-warn-soft border-warn" },
  { key: "hard", label: "Hard", cls: "border-danger/40 text-danger hover:bg-danger-soft", activeCls: "bg-danger-soft border-danger" },
];

const name = (n, lang) => (lang === "od" && n?.od) || n?.en || "";

const fmt = (n) => (Number.isInteger(n) ? n : Number(n).toFixed(2));

// Colour of a test tile from the student's last attempt on it
function tileState(a) {
  if (!a) return { tone: "border-line bg-white", badge: null, label: "Start" };
  if (a.status === "in_progress") return { tone: "border-warn/50 bg-warn-soft", badge: "In progress", badgeCls: "text-warn", label: "Resume" };
  const pass = a.maxScore ? a.score / a.maxScore >= 0.5 : false;
  return pass
    ? { tone: "border-success/50 bg-success-soft", badge: `${fmt(a.score)} / ${a.maxScore}`, badgeCls: "text-success", label: "Retry", done: true, pass: true }
    : { tone: "border-danger/50 bg-danger-soft", badge: `${fmt(a.score)} / ${a.maxScore}`, badgeCls: "text-danger", label: "Retry", done: true };
}

function SetsPanel({ examSlug, topic, difficulty, onStart, busy, lang }) {
  const { data, error, loading, reload } = useApi(`/practice/${examSlug}/sets?topic=${topic._id}&difficulty=${difficulty}`);
  const level = LEVELS.find((l) => l.key === difficulty);

  if (loading) return <p className="flex items-center gap-2 py-3 text-sm text-muted"><Loader2 className="size-4 animate-spin" aria-hidden="true" /> Loading tests…</p>;
  if (error)
    return (
      <p className="py-3 text-sm text-danger">
        {error}{" "}
        <button onClick={reload} className="font-bold underline">Try again</button>
      </p>
    );

  return (
    <div className="flex flex-col gap-3 border-t border-line pt-4">
      <p className="text-xs text-muted">
        <span className="font-bold text-ink">{level.label}</span> · {data.sets.length} test{data.sets.length === 1 ? "" : "s"} of up to {data.setSize} questions.
        Green = 50% or more, red = below 50%.
      </p>
      <ul className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-5">
        {data.sets.map((set) => {
          const st = tileState(set.attempt);
          const isBusy = busy === `${topic._id}:${difficulty}:${set.no}`;
          const testName = `${name(topic.name, lang)} ${level.label} Test ${set.no}`;
          return (
            <li key={set.no} className={`flex flex-col gap-2 rounded-xl border p-3 ${st.tone}`}>
              <div className="flex items-center justify-between gap-1">
                <span className="text-sm font-extrabold text-ink">Test {set.no}</span>
                {st.done ? (st.pass ? <CheckCircle2 className={`size-4 ${st.badgeCls}`} aria-hidden="true" /> : <XCircle className={`size-4 ${st.badgeCls}`} aria-hidden="true" />) : null}
              </div>
              <span className="text-[11px] text-muted">
                {set.questions} Qs · {set.durationMinutes} min
              </span>
              {st.badge && <span className={`text-xs font-extrabold ${st.badgeCls}`}>{st.badge}</span>}
              <div className="mt-auto flex gap-1.5">
                {st.done && (
                  <Link
                    to={`/attempt/${set.attempt._id}/result`}
                    aria-label={`Result of ${testName}`}
                    className="flex min-h-9 flex-1 items-center justify-center rounded-lg border border-line bg-white text-xs font-bold text-brand"
                  >
                    Result
                  </Link>
                )}
                {set.attempt?.status === "in_progress" ? (
                  <Link
                    to={`/attempt/${set.attempt._id}`}
                    className="flex min-h-9 flex-1 items-center justify-center rounded-lg bg-brand text-xs font-bold text-white"
                  >
                    Resume
                  </Link>
                ) : (
                  <button
                    type="button"
                    disabled={Boolean(busy)}
                    onClick={() => onStart(topic, difficulty, set.no)}
                    aria-label={`${st.label} ${testName}`}
                    className={`flex min-h-9 flex-1 items-center justify-center gap-1 rounded-lg text-xs font-bold disabled:opacity-60 ${
                      st.done ? "border border-line bg-white text-ink" : "bg-brand text-white"
                    }`}
                  >
                    {isBusy && <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />}
                    {st.done ? <RotateCcw className="size-3.5" aria-hidden="true" /> : null}
                    {st.label}
                  </button>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function TopicRow({ index, topic, open, onToggle, lang, children }) {
  return (
    <li className="flex flex-col gap-3 rounded-2xl border border-line bg-white p-4 shadow-card md:p-5">
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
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
            const active = open === l.key;
            return (
              <button
                key={l.key}
                type="button"
                disabled={!n}
                onClick={() => onToggle(topic, l.key)}
                aria-expanded={active}
                aria-label={`${name(topic.name, lang)}, ${l.label}, ${n} questions`}
                className={`flex min-h-11 items-center justify-center gap-1.5 rounded-xl border px-3 text-sm font-bold transition-colors disabled:cursor-not-allowed disabled:border-line disabled:text-muted/60 disabled:hover:bg-transparent px-2 md:min-w-[120px] md:px-3 ${l.cls} ${
                  active ? l.activeCls : ""
                }`}
              >
                {l.label} <span className="text-xs font-semibold whitespace-nowrap opacity-70">· {n}<span className="hidden md:inline"> Qs</span></span>
                <ChevronDown className={`hidden size-3.5 transition-transform md:block ${active ? "rotate-180" : ""}`} aria-hidden="true" />
              </button>
            );
          })}
        </div>
      </div>
      {children}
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
  const [open, setOpen] = useState(null); // { topicId, difficulty } whose tests are shown
  const [busy, setBusy] = useState(null);
  const [startError, setStartError] = useState("");

  const subject = useMemo(() => {
    if (!data?.subjects.length) return null;
    return data.subjects.find((s) => s.slug === subjectSlug) || data.subjects[0];
  }, [data, subjectSlug]);

  const toggle = (topic, difficulty) =>
    setOpen((o) => (o && o.topicId === topic._id && o.difficulty === difficulty ? null : { topicId: topic._id, difficulty }));

  const start = async (topic, difficulty, set) => {
    if (!user) return navigate("/login", { state: { from: location.pathname } });
    setBusy(`${topic._id}:${difficulty}:${set}`);
    setStartError("");
    try {
      const res = await api.post("/practice/start", { exam: slug, topic: topic._id, difficulty, set });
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
          Pick a topic and a level to see its tests. Easy tests have 50 questions, Medium 40 and Hard 20. Tests you have taken turn
          green (50% or more) or red (below 50%).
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
          </div>

          {startError && <p className="rounded-xl bg-danger-soft px-4 py-3 text-sm text-danger">{startError}</p>}

          <ol className="flex flex-col gap-3">
            {main.map((t, i) => (
              <TopicRow key={t._id} index={i + 1} topic={t} open={open?.topicId === t._id ? open.difficulty : null} onToggle={toggle} lang={lang}>
                {open?.topicId === t._id && (
                  <SetsPanel key={open.difficulty} examSlug={slug} topic={t} difficulty={open.difficulty} onStart={start} busy={busy} lang={lang} />
                )}
              </TopicRow>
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
                  <TopicRow key={t._id} index={main.length + i + 1} topic={t} open={open?.topicId === t._id ? open.difficulty : null} onToggle={toggle} lang={lang}>
                {open?.topicId === t._id && (
                  <SetsPanel key={open.difficulty} examSlug={slug} topic={t} difficulty={open.difficulty} onStart={start} busy={busy} lang={lang} />
                )}
              </TopicRow>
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
