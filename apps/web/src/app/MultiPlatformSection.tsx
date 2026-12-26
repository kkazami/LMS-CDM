import Link from "next/link";
import { ArrowRight, Download, Globe, Smartphone } from "lucide-react";

const ANDROID_APK_URL = "https://drive.google.com/file/d/12JjnLBC5dnPYqYtlBiseZD37eum2BMoZ/view";

export default function MultiPlatformSection() {
  return (
    <section id="multi-platform" aria-labelledby="platforms-title" className="scroll-mt-16 bg-[#111827] px-4 py-14 sm:px-6 sm:py-20 lg:px-8">
      <div className="mx-auto max-w-6xl">
        <h2 id="platforms-title" className="text-3xl font-extrabold tracking-tight text-white sm:text-4xl">
          Access CdM LMS
        </h2>
        <div className="mt-6 grid gap-5 sm:grid-cols-2">
          <div className="rounded-2xl border border-white/10 p-5 sm:p-6">
            <div className="flex items-center gap-3">
              <Globe className="size-5 text-amber-300" aria-hidden="true" />
              <h3 className="text-lg font-bold text-white">Web Portal</h3>
            </div>
            <p className="mt-3 text-sm leading-6 text-slate-300">
              Sign in from a desktop or mobile browser to access your courses, classwork, and announcements.
            </p>
            <Link href="/login" className="mt-2 inline-flex min-h-11 items-center gap-2 rounded-sm text-sm font-semibold text-amber-300 underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300">
              Sign in to the web portal <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          </div>
          <div className="rounded-2xl border border-white/10 p-5 sm:p-6">
            <div className="flex items-center gap-3">
              <Smartphone className="size-5 text-amber-300" aria-hidden="true" />
              <h3 className="text-lg font-bold text-white">Mobile App</h3>
            </div>
            <p className="mt-3 text-sm leading-6 text-slate-300">
              Download the CdM LMS app for your Android phone (version 1.0.0, about 94 MB).
            </p>
            <a href={ANDROID_APK_URL} target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex min-h-11 items-center gap-2 rounded-sm text-sm font-semibold text-amber-300 underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300">
              Download the Android APK <Download className="size-4" aria-hidden="true" />
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}
