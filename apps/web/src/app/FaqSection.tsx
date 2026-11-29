import Link from "next/link";
import { ChevronDown } from "lucide-react";

const supportHref = "/support?returnTo=%2F%23faq";
const linkClass = "rounded-sm font-semibold text-amber-300 underline underline-offset-4 hover:text-amber-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300";

const questions = [
  {
    question: "How do I sign in to my institute portal?",
    answer: <>Choose ICS, ITE, or IBE on the <Link href="/login" className={linkClass}>sign-in page</Link> and use your CdM LMS account.</>,
  },
  {
    question: "How do I activate my account?",
    answer: <>If you received an activation email, open its link and set your password. If the link expired or you didn’t receive one, <Link href="/activate" className={linkClass}>request a new activation link</Link>.</>,
  },
  {
    question: "How do I reset my password?",
    answer: <>Open <Link href="/forgot-password" className={linkClass}>Forgot Password</Link>, select your institute, and follow the email verification steps. If you can’t access the email on your account, <Link href={supportHref} className={linkClass}>contact support</Link>.</>,
  },
  {
    question: "How do I join a course?",
    answer: "Use the course code your instructor gave you. If you’re prompted to join a class at sign-in, enter the code there. Otherwise, open My Courses and select Join Course. Ask your instructor if your request is still pending.",
  },
  {
    question: "How do I submit classwork?",
    answer: "Open your course, select Classwork, and open the assignment. Follow the instructions under Your work to add your submission. Select Turn in and check that the assignment shows as submitted.",
  },
  {
    question: "Where can I find my grades and feedback?",
    answer: "Open Grades to see the results your instructor has made available. For feedback on a returned assignment, open that assignment in Classwork.",
  },
  {
    question: "How do I report a problem?",
    answer: <>After signing in, open <strong>Report a problem</strong> and describe what happened, which course or activity was affected, and any error message you saw. You can check your Help Center tickets for replies. If you can’t sign in, use <Link href={supportHref} className={linkClass}>Contact &amp; Support</Link>.</>,
  },
];

export default function FaqSection() {
  return (
    <section id="faq" aria-labelledby="faq-title" className="scroll-mt-16 border-t border-white/10 px-4 py-14 sm:px-6 sm:py-20 lg:px-8">
      <div className="mx-auto grid max-w-6xl gap-7 lg:grid-cols-[1fr_1.35fr] lg:gap-16">
        <div>
          <h2 id="faq-title" className="text-3xl font-extrabold tracking-tight text-white sm:text-4xl">
            Frequently asked questions
          </h2>
          <p className="mt-3 max-w-md leading-relaxed text-slate-300">
            Find help with account access and classwork. For more guides, open Help Center after signing in to your institute.
          </p>
          <Link href={supportHref} className={`mt-3 inline-flex min-h-11 items-center text-sm ${linkClass}`}>
            Contact &amp; Support
          </Link>
        </div>
        <div className="border-t border-white/10">
          {questions.map(({ question, answer }) => (
            <details key={question} className="group border-b border-white/10">
              <summary className="flex min-h-13 cursor-pointer list-none items-center justify-between gap-4 rounded-sm py-3 text-sm font-semibold text-white hover:text-amber-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300 [&::-webkit-details-marker]:hidden">
                {question}
                <ChevronDown aria-hidden="true" className="size-4 shrink-0 text-amber-300 group-open:rotate-180" />
              </summary>
              <p className="pb-4 pr-6 text-sm leading-6 text-slate-300">{answer}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}
