import type { CSSProperties } from 'react';

export type LifeStage =
  | 'toddler'
  | 'kids'
  | 'teen'
  | 'adult'
  | 'senior'
  | 'default';

export interface AgeStageTheme {
  stage: LifeStage;
  label: string;
  ageText: string | null;
  badgeText: string;
  animClass: string;
  isSenior: boolean;
  cssVars: CSSProperties;
}

export function computeExactAge(birthDate: string | null | undefined): {
  years: number;
  months: number;
  ageText: string;
} | null {
  if (!birthDate) return null;
  const dob = new Date(`${birthDate}T00:00:00`);
  if (Number.isNaN(dob.getTime())) return null;

  const now = new Date();
  let years = now.getFullYear() - dob.getFullYear();
  const monthDiff = now.getMonth() - dob.getMonth();
  if (monthDiff < 0 || (monthDiff === 0 && now.getDate() < dob.getDate())) {
    years--;
  }
  years = Math.max(0, years);

  const months = Math.max(
    0,
    (now.getFullYear() - dob.getFullYear()) * 12 +
      (now.getMonth() - dob.getMonth()) -
      (now.getDate() < dob.getDate() ? 1 : 0)
  );

  const ageText = years < 1 ? `${months} mo` : `${years} yrs`;
  return { years, months, ageText };
}

export function getAgeStageTheme(
  birthDate: string | null | undefined
): AgeStageTheme {
  const age = computeExactAge(birthDate);

  if (!age) {
    return {
      stage: 'default',
      label: 'Member',
      ageText: null,
      badgeText: 'Family Member',
      animClass: 'stage-anim-adult',
      isSenior: false,
      cssVars: {
        '--stage-accent': '#0284c7',
        '--stage-secondary': '#64748b',
        '--stage-accent-soft': 'rgba(2, 132, 199, 0.10)',
        '--stage-border': 'rgba(148, 163, 184, 0.38)',
        '--stage-glow': '0 8px 20px -6px rgba(2, 132, 199, 0.18)',
      } as CSSProperties,
    };
  }

  if (age.years <= 4) {
    return {
      stage: 'toddler',
      label: 'Toddler',
      ageText: age.ageText,
      badgeText: `Toddler • ${age.ageText}`,
      animClass: 'stage-anim-toddler',
      isSenior: false,
      cssVars: {
        '--stage-accent': '#38bdf8',
        '--stage-secondary': '#fbbf24',
        '--stage-accent-soft': 'rgba(56, 189, 248, 0.15)',
        '--stage-border': 'rgba(56, 189, 248, 0.48)',
        '--stage-glow': '0 10px 26px -6px rgba(56, 189, 248, 0.32)',
      } as CSSProperties,
    };
  }

  if (age.years <= 12) {
    return {
      stage: 'kids',
      label: 'Kids',
      ageText: age.ageText,
      badgeText: `Kids • ${age.ageText}`,
      animClass: 'stage-anim-kids',
      isSenior: false,
      cssVars: {
        '--stage-accent': '#10b981',
        '--stage-secondary': '#fb923c',
        '--stage-accent-soft': 'rgba(16, 185, 129, 0.14)',
        '--stage-border': 'rgba(16, 185, 129, 0.45)',
        '--stage-glow': '0 10px 26px -6px rgba(16, 185, 129, 0.30)',
      } as CSSProperties,
    };
  }

  if (age.years <= 19) {
    return {
      stage: 'teen',
      label: 'Teen',
      ageText: age.ageText,
      badgeText: `Teen • ${age.ageText}`,
      animClass: 'stage-anim-teen',
      isSenior: false,
      cssVars: {
        '--stage-accent': '#6366f1',
        '--stage-secondary': '#06b6d4',
        '--stage-accent-soft': 'rgba(99, 102, 241, 0.15)',
        '--stage-border': 'rgba(99, 102, 241, 0.48)',
        '--stage-glow': '0 10px 26px -6px rgba(99, 102, 241, 0.34)',
      } as CSSProperties,
    };
  }

  if (age.years <= 59) {
    return {
      stage: 'adult',
      label: 'Adult',
      ageText: age.ageText,
      badgeText: `Adult • ${age.ageText}`,
      animClass: 'stage-anim-adult',
      isSenior: false,
      cssVars: {
        '--stage-accent': '#0284c7',
        '--stage-secondary': '#0d9488',
        '--stage-accent-soft': 'rgba(2, 132, 199, 0.12)',
        '--stage-border': 'rgba(2, 132, 199, 0.40)',
        '--stage-glow': '0 8px 24px -6px rgba(2, 132, 199, 0.24)',
      } as CSSProperties,
    };
  }

  return {
    stage: 'senior',
    label: 'Senior',
    ageText: age.ageText,
    badgeText: `Senior • ${age.ageText}`,
    animClass: 'stage-anim-senior',
    isSenior: true,
    cssVars: {
      '--stage-accent': '#d97706',
      '--stage-secondary': '#e11d48',
      '--stage-accent-soft': 'rgba(217, 119, 6, 0.15)',
      '--stage-border': 'rgba(217, 119, 6, 0.48)',
      '--stage-glow': '0 10px 28px -6px rgba(217, 119, 6, 0.30)',
    } as CSSProperties,
  };
}
