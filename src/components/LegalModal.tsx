import React from 'react';
import { X } from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import type { LegalDocType } from './Footer';

export function LegalModal({ doc, onClose }: { doc: LegalDocType | null; onClose: () => void }) {
  const { t } = useLanguage();
  if (!doc) return null;
  const content = t.legal[doc];

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl max-w-xl w-full max-h-[85vh] overflow-y-auto p-6">
        <div className="flex items-center justify-between pb-4 border-b border-slate-200 dark:border-slate-800">
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">{content.title}</h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
            aria-label={t.legal.close}
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="py-5 space-y-5">
          {content.sections.map((sec) => (
            <div key={sec.heading}>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-1">{sec.heading}</h3>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">{sec.body}</p>
            </div>
          ))}
        </div>
        <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium rounded-lg bg-[#0F172A] text-white dark:bg-blue-600"
          >
            {t.legal.close}
          </button>
        </div>
      </div>
    </div>
  );
}
