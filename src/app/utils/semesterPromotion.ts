import { studentsAPI } from '../api';
import { appStorage } from './storage';

type SemesterDates = {
  startDate?: string;
  endDate?: string;
};

type SemesterSchedule = Record<string, SemesterDates>;

const normalizeSemesterNumber = (value: string | number | null | undefined): number | null => {
  if (value === null || value === undefined) return null;
  const match = String(value).match(/\d+/);
  if (!match) return null;
  const numeric = Number(match[0]);
  if (!Number.isFinite(numeric) || numeric <= 0) return null;
  return numeric;
};

const toDateOnly = (value: Date) => {
  const copy = new Date(value);
  copy.setHours(0, 0, 0, 0);
  return copy;
};

const parseAcademicSchedule = (): SemesterSchedule => {
  const raw = appStorage.getItem('academic_year_data');
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return {};

    // Current format: { "1": {startDate, endDate}, ... }
    const looksFlat = Object.values(parsed).some(
      (value) => value && typeof value === 'object' && ('startDate' in (value as object) || 'endDate' in (value as object)),
    );
    if (looksFlat) return parsed as SemesterSchedule;

    // Legacy scoped format: { "<course>": { "1": {startDate, endDate} ... } }
    const firstScope = Object.values(parsed)[0];
    if (firstScope && typeof firstScope === 'object') {
      return firstScope as SemesterSchedule;
    }
  } catch (error) {
    console.error('Failed to parse academic year data for semester promotion:', error);
  }
  return {};
};

export const getAcademicSemesterSchedule = (): SemesterSchedule => parseAcademicSchedule();

export const getCompletedSemesters = (today: Date = new Date()): number[] => {
  const schedule = parseAcademicSchedule();
  const todayOnly = toDateOnly(today);
  const completed: number[] = [];

  // Sequential unlock: Semester N is considered enabled only when all previous
  // semesters are completed and Semester N end date is reached.
  for (let semester = 1; semester <= 12; semester += 1) {
    const endDateValue = schedule[String(semester)]?.endDate;
    if (!endDateValue) break;
    const endDate = new Date(endDateValue);
    if (Number.isNaN(endDate.getTime())) break;
    if (toDateOnly(endDate) <= todayOnly) {
      completed.push(semester);
      continue;
    }
    break;
  }

  return completed;
};

const computeTargetSemester = (currentSemester: string | number, schedule: SemesterSchedule, today: Date): string => {
  const todayOnly = toDateOnly(today);
  let semester = normalizeSemesterNumber(currentSemester);
  if (!semester) return String(currentSemester || '');

  // Promote progressively while the current semester end date is already over.
  while (semester < 12) {
    const endDateValue = schedule[String(semester)]?.endDate;
    if (!endDateValue) break;
    const endDate = new Date(endDateValue);
    if (Number.isNaN(endDate.getTime())) break;
    const endOnly = toDateOnly(endDate);
    if (todayOnly <= endOnly) break;
    semester += 1;
  }

  return String(semester);
};

export const runAutomaticSemesterPromotion = async () => {
  const schedule = parseAcademicSchedule();
  if (!Object.keys(schedule).length) return { promotedCount: 0 };

  const today = new Date();
  const students = await studentsAPI.getAll();
  const rows = Array.isArray(students) ? students : [];

  let promotedCount = 0;

  for (const student of rows) {
    const currentSemester = String(student?.semester || '').trim();
    if (!currentSemester) continue;

    const targetSemester = computeTargetSemester(currentSemester, schedule, today);
    if (!targetSemester || targetSemester === currentSemester) continue;

    try {
      await studentsAPI.update(Number(student.id), { semester: targetSemester });
      promotedCount += 1;
    } catch (error) {
      console.error(`Failed to auto-promote student ${student?.id} to semester ${targetSemester}:`, error);
    }
  }

  return { promotedCount };
};
