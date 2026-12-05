import React from 'react';

interface FooterProps {
  compact?: boolean;
}

export const Footer: React.FC<FooterProps> = ({ compact = false }) => {
  const year = new Date().getFullYear();

  if (compact) {
    return (
      <footer className="mt-6 pt-4 border-t border-slate-200 dark:border-slate-800 text-center">
        <p className="text-xs text-slate-500 dark:text-slate-400">
          &copy; {year} James Phillip Karunungan De Guzman. All rights reserved.
        </p>
      </footer>
    );
  }

  return (
    <footer className="mt-10 border-t border-slate-200 dark:border-slate-800 bg-white/70 dark:bg-slate-900/60">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-5 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
        <p className="font-medium text-slate-700 dark:text-slate-300">
          &copy; {year} James Phillip Karunungan De Guzman. All rights reserved.
        </p>
        <p>FamHealthBeat &bull; Zero-Trust Private Family Health Workspace</p>
      </div>
    </footer>
  );
};
