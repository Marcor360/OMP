import {
  answerInvitation, completeStep, emptyTourProgress, getOverallProgress, getResumeStepId, getStepsToRun,
  getTourStatus, INVITATION_REPEAT_AFTER_MS, mergeTourProgress, parseTourProgress, resetTours, shouldInvite,
  skipTour, visitStep,
} from '@/src/features/guided-tour/model/tour-progress';
import type { Tour, TourProgress } from '@/src/features/guided-tour/model/tour.types';

import { buildTour } from './tour-fixtures';

const intro = buildTour();
const other = buildTour({ id: 'other' });
const tours = [intro, other];

const complete = (progress: TourProgress, tour: Tour, now = 1): TourProgress =>
  tour.steps.reduce((current, { id }, index) => completeStep(current, tour, id, tours, now + index), progress);

describe('invitación', () => {
  it('invites a person without progress, whether the account is new or old', () => {
    expect(shouldInvite(emptyTourProgress(), 1)).toBe(true);
  });

  it('stops inviting for good after "never" and after starting any tour', () => {
    const never = answerInvitation(emptyTourProgress(), 'never', tours, 1);
    expect(shouldInvite(never, Number.MAX_SAFE_INTEGER)).toBe(false);
    expect(shouldInvite(visitStep(emptyTourProgress(), intro, 'a', tours, 1), 2)).toBe(false);
  });

  it('repeats "later" once, a week after', () => {
    const later = answerInvitation(emptyTourProgress(), 'later', tours, 1);
    expect(shouldInvite(later, INVITATION_REPEAT_AFTER_MS)).toBe(false);
    expect(shouldInvite(later, INVITATION_REPEAT_AFTER_MS + 1)).toBe(true);
    const twice = answerInvitation(later, 'later', tours, 2);
    expect(shouldInvite(twice, Number.MAX_SAFE_INTEGER)).toBe(false);
  });
});

describe('avance', () => {
  it('resumes at the exact step where the person stopped', () => {
    const progress = visitStep(completeStep(emptyTourProgress(), intro, 'a', tours, 1), intro, 'b', tours, 2);
    expect(getTourStatus(progress, intro)).toBe('in_progress');
    expect(getResumeStepId(progress, intro)).toBe('b');
  });

  it('resumes at the missing step after reaching the end without seeing it', () => {
    const seen = ['b', 'c'].reduce(
      (progress, id, index) => completeStep(progress, intro, id, tours, index + 1), emptyTourProgress());
    expect(getResumeStepId(seen, intro)).toBe('a');
  });

  it('completes only when every step was seen, and only counts available tours', () => {
    const partial = completeStep(emptyTourProgress(), intro, 'c', tours, 1);
    expect(getTourStatus(partial, intro)).toBe('in_progress');
    const progress = complete(partial, intro);
    expect(getTourStatus(progress, intro)).toBe('completed');
    expect(getOverallProgress(progress, tours)).toEqual({ completed: 1, total: 2, percent: 50 });
    expect(getOverallProgress(progress, [intro])).toEqual({ completed: 1, total: 1, percent: 100 });
    expect(getOverallProgress(progress, [])).toEqual({ completed: 0, total: 0, percent: 0 });
  });

  it('keeps a completed tour completed while it is repeated', () => {
    const progress = visitStep(complete(emptyTourProgress(), intro), intro, 'b', tours, 9);
    expect(getTourStatus(progress, intro)).toBe('completed');
    expect(getResumeStepId(progress, intro)).toBe('a');
  });

  it('marks skipped tours and lets the person continue them', () => {
    const skipped = skipTour(visitStep(emptyTourProgress(), intro, 'b', tours, 1), intro, tours, 1);
    expect(getTourStatus(skipped, intro)).toBe('skipped');
    expect(getResumeStepId(skipped, intro)).toBe('b');
    expect(getTourStatus(visitStep(skipped, intro, 'b', tours, 1), intro)).toBe('in_progress');
  });

  it('marks as new only what appears after the first contact', () => {
    expect(getTourStatus(emptyTourProgress(), other)).toBe('pending');
    const known = answerInvitation(emptyTourProgress(), 'later', [intro], 1);
    expect(getTourStatus(known, intro)).toBe('pending');
    expect(getTourStatus(known, other)).toBe('new');
  });

  it('resets the selected tours and leaves the rest alone', () => {
    const progress = complete(complete(emptyTourProgress(), intro), other);
    const reset = resetTours(progress, [intro], 10);
    expect(getTourStatus(reset, intro)).toBe('pending');
    expect(getTourStatus(reset, other)).toBe('completed');
  });
});

describe('versiones', () => {
  const done = complete(emptyTourProgress(), intro);

  it('shows only the step that changed', () => {
    const next = { ...intro, steps: intro.steps.map((step) => step.id === 'b' ? { ...step, version: 2 } : step) };
    expect(getTourStatus(done, next)).toBe('updated');
    expect(getStepsToRun(done, next).map(({ id }) => id)).toEqual(['b']);
    expect(getTourStatus(completeStep(done, next, 'b', tours, 9), next)).toBe('completed');
  });

  it('shows a step that was added and ignores one that was removed', () => {
    const steps = [...intro.steps, { ...intro.steps[0], id: 'd' }];
    expect(getStepsToRun(done, { ...intro, steps }).map(({ id }) => id)).toEqual(['d']);
    expect(getTourStatus(done, { ...intro, steps: intro.steps.slice(0, 2) })).toBe('completed');
  });

  it('starts over when the whole tour changes', () => {
    const next = { ...intro, version: 2 };
    expect(getStepsToRun(done, next)).toHaveLength(3);
    expect(getTourStatus(completeStep(done, next, 'a', tours, 9), next)).toBe('updated');
    expect(getTourStatus(complete(done, next, 9), next)).toBe('completed');
  });
});

describe('fusión entre dispositivos', () => {
  const phone = completeStep(emptyTourProgress(), intro, 'a', tours, 10);
  const web = completeStep(completeStep(emptyTourProgress(), intro, 'b', tours, 20), intro, 'c', tours, 21);

  it('joins the steps of both devices in any order', () => {
    const merged = mergeTourProgress(phone, web);
    expect(merged.tours.intro.seen).toEqual({ a: 1, b: 1, c: 1 });
    expect(merged.tours.intro.lastStep).toBe('c');
    expect(mergeTourProgress(web, phone)).toEqual(merged);
    expect(mergeTourProgress(merged, web)).toEqual(merged);
  });

  it('respects a reset made on another device', () => {
    const reset = resetTours(web, [intro], 30);
    expect(mergeTourProgress(web, reset).tours.intro.seen).toEqual({});
    expect(mergeTourProgress(reset, web).tours.intro.seen).toEqual({});
  });

  it('never revives an invitation that was rejected', () => {
    const later = answerInvitation(emptyTourProgress(), 'later', tours, 50);
    const never = answerInvitation(emptyTourProgress(), 'never', tours, 10);
    expect(mergeTourProgress(later, never).invitation?.answer).toBe('never');
    expect(mergeTourProgress(never, later).invitation?.answer).toBe('never');
  });
});

describe('datos guardados', () => {
  it('discards damaged data without failing', () => {
    expect(parseTourProgress('nope')).toEqual(emptyTourProgress());
    expect(parseTourProgress({ invitation: { answer: 'x' }, known: 3, tours: { intro: 7 } })).toEqual(emptyTourProgress());
  });

  it('keeps tours that this version does not know', () => {
    const progress = complete(emptyTourProgress(), buildTour({ id: 'future' }));
    expect(parseTourProgress(JSON.parse(JSON.stringify(progress)))).toEqual(progress);
  });
});
