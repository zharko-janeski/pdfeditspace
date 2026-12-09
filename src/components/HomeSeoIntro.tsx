import React from 'react';
import { listToolPages } from '../content/seoPages';

export function HomeSeoIntro({ onNavigate }: { onNavigate: (path: string) => void }) {
  const tools = listToolPages();

  return (
    <div className="w-full max-w-2xl space-y-8">
      <section className="text-center px-2">
        <p className="text-sm text-[#424245] leading-relaxed">
          Free browser PDF editor and converter. Annotate with text, draw, highlight, and cover tools;
          merge, split, or rotate pages; convert PDF ↔ Word. Files are processed on your device — no
          account required.
        </p>
      </section>

      <section aria-label="PDF tools">
        <h2 className="text-sm font-semibold text-[#86868B] uppercase tracking-wider text-center mb-3">
          Tools
        </h2>
        <div className="flex flex-wrap justify-center gap-2">
          {tools.map((tool) => (
            <a
              key={tool.path}
              href={tool.path}
              className="text-xs px-3 py-1.5 rounded-full border border-[#D2D2D7] bg-white text-[#424245] hover:border-blue-500 hover:text-blue-600 transition-colors"
              onClick={(e) => {
                e.preventDefault();
                onNavigate(tool.path);
              }}
            >
              {tool.label || tool.h1}
            </a>
          ))}
          <a
            href="/blog"
            className="text-xs px-3 py-1.5 rounded-full border border-[#D2D2D7] bg-white text-[#424245] hover:border-blue-500 hover:text-blue-600 transition-colors"
            onClick={(e) => {
              e.preventDefault();
              onNavigate('/blog');
            }}
          >
            Blog
          </a>
        </div>
      </section>

      <section className="bg-white/80 border border-[#D2D2D7] rounded-3xl p-5 sm:p-6 text-left">
        <h2 className="text-base font-semibold text-[#1D1D1F] mb-3">Why PDF EditSpace?</h2>
        <ul className="text-sm text-[#424245] leading-relaxed space-y-2 list-disc pl-5">
          <li>Works in the browser — no desktop install.</li>
          <li>Local processing for core edit, merge, split, rotate, and convert tools.</li>
          <li>Annotation overlay with undo/redo, then download a new PDF.</li>
          <li>PDF to Word and Word to PDF available as beta converters.</li>
        </ul>
      </section>
    </div>
  );
}
