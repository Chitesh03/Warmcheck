import { Link } from 'react-router-dom';
import { ArrowLeft, Wrench } from 'lucide-react';

export default function ComingSoonPage({ title, description }) {
  return (
    <section className="mx-auto max-w-2xl rounded-2xl border border-night-600 bg-night-900 p-6 sm:p-8">
      <div className="inline-flex items-center gap-2 rounded-full border border-porch-400/50 bg-porch-500/15 px-3.5 py-1.5 text-sm font-bold text-porch-300">
        <Wrench className="h-4 w-4" aria-hidden="true" />
        <span>Next Build Phase</span>
      </div>
      <h1 className="mt-4 font-display text-2xl font-extrabold text-white sm:text-3xl">{title}</h1>
      <p className="mt-3 text-base text-slate-200">{description}</p>
      <div className="mt-6">
        <Link
          to="/"
          className="inline-flex min-h-[48px] items-center gap-2 rounded-xl bg-porch-400 px-5 py-3 text-base font-extrabold text-night-950 transition hover:bg-porch-300"
        >
          <ArrowLeft className="h-5 w-5" aria-hidden="true" />
          <span>Back to Home</span>
        </Link>
      </div>
    </section>
  );
}
