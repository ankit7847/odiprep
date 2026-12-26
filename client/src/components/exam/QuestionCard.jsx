import { CheckCircle2, Info } from "lucide-react";
import { pickText, splitPassage } from "../../lib/format";

export default function QuestionCard({ question, index, total, sectionTitle, lang, onSelect, disabled }) {
  const q = pickText(question.text, lang);
  const { passage, stem } = splitPassage(q.main);

  return (
    <div className="flex flex-col gap-4 rounded-2xl border border-line bg-white p-4 shadow-card md:gap-7 md:p-8">
      <div className="hidden flex-col gap-1 md:flex">
        <p className="text-[11px] font-bold text-brand uppercase">{sectionTitle}</p>
        <p className="text-lg font-extrabold text-ink">
          Question {index + 1} <span className="text-xs font-extrabold text-muted">of {total}</span>
        </p>
      </div>

      <fieldset className="flex flex-col gap-4 md:gap-7" disabled={disabled}>
        <legend className="contents">
          {passage && (
            <span
              lang={q.mainIsOdia ? "or" : "en"}
              className={`mb-3 block max-h-[35vh] md:mb-5 md:max-h-[45vh] overflow-y-auto rounded-xl border border-line bg-canvas p-4 text-[15px] leading-relaxed whitespace-pre-line text-ink ${q.mainIsOdia ? "font-odia" : ""}`}
            >
              {passage}
            </span>
          )}
          <span lang={q.mainIsOdia ? "or" : "en"} className={`block whitespace-pre-line text-ink ${q.mainIsOdia ? "font-odia text-lg font-medium md:text-[22px]" : "text-[17px] leading-snug font-bold md:text-2xl"}`}>
            {stem}
          </span>
          {q.alt && (
            <span
              lang={q.mainIsOdia ? "en" : "or"}
              className={`mt-2 block text-muted md:mt-4 ${q.mainIsOdia ? "text-base md:text-lg" : "font-odia text-base md:text-[22px]"}`}
            >
              {q.alt}
            </span>
          )}
        </legend>

        {question.imageUrl && (
          <img src={question.imageUrl} alt="Figure for this question" className="max-h-80 w-auto self-start rounded-xl border border-line" />
        )}

        <div className="flex flex-col gap-2 md:gap-3">
          {question.options.map((o) => {
            const t = pickText(o.text, lang);
            const active = question.selectedOption === o.key;
            return (
              <label
                key={o.key}
                className={`flex min-h-[52px] cursor-pointer items-center gap-3 rounded-xl px-3.5 py-2.5 transition-colors md:min-h-[76px] md:gap-3.5 md:p-4 ${
                  active ? "border-2 border-brand bg-brand-soft px-[13px] py-[9px] md:p-[15px]" : "border border-line bg-white hover:border-brand/40"
                }`}
              >
                <input
                  type="radio"
                  name={`q-${question._id}`}
                  value={o.key}
                  checked={active}
                  onChange={() => onSelect(o.key)}
                  className="size-5 shrink-0 accent-brand"
                />
                <span className={`text-[13px] font-bold ${active ? "text-brand" : "text-muted"}`}>{o.key}</span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span
                    lang={t.mainIsOdia ? "or" : "en"}
                    className={`text-[15px] ${t.mainIsOdia ? "font-odia" : ""} ${active ? "font-bold text-brand" : "font-medium text-ink"}`}
                  >
                    {t.main}
                  </span>
                  {t.alt && (
                    <span lang={t.mainIsOdia ? "en" : "or"} className={`text-sm text-muted ${t.mainIsOdia ? "" : "font-odia"}`}>
                      {t.alt}
                    </span>
                  )}
                </span>
                {active && <CheckCircle2 className="size-5 shrink-0 text-brand" aria-hidden="true" />}
              </label>
            );
          })}
        </div>
      </fieldset>

      <p className="hidden gap-2 text-[11px] text-muted md:flex">
        <Info className="size-4 shrink-0" aria-hidden="true" />
        Choose one option, then tap Save &amp; Next.
      </p>
    </div>
  );
}
