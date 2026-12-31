"use client";

/**
 * Bathroom: three quick questions, asked while their first own-photo preview renders.
 *
 *   1. What's the plan?        2. When are you hoping to start?        3. Rough budget?
 *
 * They used to come before the photo, but most Facebook visitors left at question 1,
 * so now they fill the 20-30 second wait (RoomConfigurator, Step 3). Each answer is reported the moment it's
 * tapped (track "quiz", e.g. "plan: Renovating soon"), so Braiden sees the answers
 * in Admin even if they never finish. The answers are also kept in this browser
 * (quizAnswers) and sent with their previews, so each preview shows who it was for.
 */

import { useEffect, useState } from "react";
import { ArrowLeft, ArrowRight, Check, Hammer, CalendarClock, Wallet } from "lucide-react";
import { cn } from "@/lib/utils";
import { track } from "@/lib/track";

export const QUIZ_KEY = "rr_quiz";

export interface QuizAnswers { plan?: string; timing?: string; budget?: string; done?: boolean; skipped?: boolean }

export function quizAnswers(): QuizAnswers {
  try { return JSON.parse(localStorage.getItem(QUIZ_KEY) ?? "{}") as QuizAnswers; } catch { return {}; }
}
function save(a: QuizAnswers) { try { localStorage.setItem(QUIZ_KEY, JSON.stringify(a)); } catch { /* storage blocked */ } }

/** Has this browser already answered (or skipped) the questions? */
export function quizDone(): boolean { const a = quizAnswers(); return !!(a.done || a.skipped); }

const QUESTIONS = [
  {
    key: "plan" as const, icon: Hammer, label: "plan",
    title: "What's the plan for your bathroom?",
    helper: "So we can tailor your design.",
    options: ["Renovating soon", "Planning ahead", "Just curious for now", "Getting it ready to sell or rent"],
  },
  {
    key: "timing" as const, icon: CalendarClock, label: "start",
    title: "When are you hoping to start?",
    helper: "No pressure: it just helps us show you what matters.",
    options: ["In the next 3 months", "3 to 6 months", "6 to 12 months", "Not sure yet"],
  },
  {
    key: "budget" as const, icon: Wallet, label: "budget",
    title: "Roughly what's your budget?",
    helper: "A ballpark is fine. You'll see a real estimate for your design.",
    options: ["Under $15k", "$15k to $25k", "$25k to $40k", "$40k+", "No idea yet"],
  },
];

export default function QuickQuestions({ onDone }: { onDone: () => void; rendering?: boolean }) {
  const [answers, setAnswers] = useState<QuizAnswers>({});
  const [step, setStep] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);

  // pick up where they left off in this browser
  useEffect(() => {
    const a = quizAnswers();
    setAnswers(a);
    const first = QUESTIONS.findIndex((q) => !a[q.key]);
    if (first > 0) setStep(first);
  }, []);

  const q = QUESTIONS[step];
  const choose = (opt: string) => {
    if (picked) return;
    setPicked(opt);
    const next = { ...answers, [q.key]: opt };
    save(next);
    setAnswers(next);
    track("quiz", { room: "bathroom", detail: `${q.label}: ${opt}` });
    setTimeout(() => {
      setPicked(null);
      if (step < QUESTIONS.length - 1) setStep(step + 1);
      else { save({ ...next, done: true }); track("quiz", { room: "bathroom", detail: "finished questions" }); onDone(); }
    }, 260);
  };
  const skip = () => {
    save({ ...answers, skipped: true });
    track("quiz", { room: "bathroom", detail: `skipped at question ${step + 1}` });
    onDone();
  };

  const Icon = q.icon;
  return (
    <section aria-labelledby="quiz-title" className="overflow-hidden rounded-3xl border border-sand-200 bg-white shadow-warm">
      <p className="flex items-center gap-2 px-5 pt-4 text-xs font-bold uppercase tracking-[0.12em] text-terracotta sm:px-7">
        <span className="h-2 w-2 animate-pulse rounded-full bg-terracotta" /> While we style your bathroom
      </p>
      {/* Progress: 3 questions */}
      <div className="flex items-center gap-3 px-5 pt-2 sm:px-7">
        {step > 0 ? (
          <button type="button" onClick={() => setStep(step - 1)} aria-label="Back to the previous question"
            className="-ml-1.5 flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full text-charcoal/60 transition-colors hover:bg-sand-100 hover:text-charcoal">
            <ArrowLeft size={18} />
          </button>
        ) : <span className="h-9 w-0" />}
        <div className="flex flex-1 gap-1.5" aria-hidden>
          {[0, 1, 2].map((i) => (
            <span key={i} className={cn("h-1.5 flex-1 rounded-full transition-colors duration-300", i <= step ? "bg-terracotta" : "bg-sand-200")} />
          ))}
        </div>
        <span className="flex-shrink-0 text-xs font-bold tabular-nums text-charcoal/45">{step + 1} of 3</span>
      </div>

      <div key={step} className="quiz-in px-5 pb-5 pt-4 sm:px-7 sm:pb-6">
        <h2 id="quiz-title" className="flex items-center gap-2.5 text-xl font-bold leading-tight text-charcoal sm:text-2xl">
          <span className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-xl bg-terracotta/10 text-terracotta"><Icon size={18} /></span>
          {q.title}
        </h2>
        <p className="mt-1.5 text-sm text-charcoal/55">{q.helper}</p>

        <div className="mt-4 grid grid-cols-2 gap-2" role="radiogroup" aria-labelledby="quiz-title">
          {q.options.map((opt) => {
            const on = picked === opt || (!picked && answers[q.key] === opt);
            return (
              <button key={opt} type="button" role="radio" aria-checked={on} onClick={() => choose(opt)}
                className={cn(
                  "flex min-h-[52px] items-center justify-between gap-2 rounded-2xl border-2 px-3 py-2.5 text-left text-sm font-semibold leading-snug odd:last:col-span-2 transition-all duration-200 active:scale-[0.98]",
                  on ? "border-terracotta bg-terracotta text-white shadow-warm" : "border-sand-200 bg-white text-charcoal hover:border-terracotta/50 hover:bg-terracotta/5",
                )}>
                {opt}
                <span className={cn("flex h-5 w-5 flex-shrink-0 items-center justify-center rounded-full border-2 transition-colors",
                  on ? "border-white bg-white text-terracotta" : "border-sand-300")}>
                  {on && <Check size={12} strokeWidth={3} />}
                </span>
              </button>
            );
          })}
        </div>

        <div className="mt-4 flex items-center justify-between gap-3 text-xs text-charcoal/45">
          <span>Your preview shows up as soon as it&apos;s ready.</span>
          <button type="button" onClick={skip} className="flex-shrink-0 font-semibold underline underline-offset-2 hover:text-charcoal">Skip</button>
        </div>
      </div>
    </section>
  );
}
