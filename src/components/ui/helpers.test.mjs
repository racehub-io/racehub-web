import assert from 'node:assert/strict';
import test from 'node:test';
import {clampShift, cx, isInactive, joinIds, nextRovingIndex, panelShowsContent, progressPercent, selectedLabel, toneForCheck, toneForNotice, triggerReason} from './helpers.ts';

test('every receiver check state maps to one status glyph', () => {
  assert.deepEqual(['ok', 'neutral', 'warn', 'fail', 'rec', 'not-checked', 'unknown'].map(toneForCheck),
    ['proven', 'neutral', 'warn', 'failed', 'recording', 'not-checked', 'unknown']);
  assert.equal(toneForNotice('info'), undefined);
  assert.equal(toneForNotice('error'), 'failed');
  assert.equal(toneForNotice('progress'), 'saving');
});

test('roving focus wraps and jumps to the ends', () => {
  assert.equal(nextRovingIndex('ArrowRight', 2, 3), 0);
  assert.equal(nextRovingIndex('ArrowDown', 0, 3), 1);
  assert.equal(nextRovingIndex('ArrowLeft', 0, 3), 2);
  assert.equal(nextRovingIndex('ArrowUp', 1, 3), 0);
  assert.equal(nextRovingIndex('Home', 2, 3), 0);
  assert.equal(nextRovingIndex('End', 0, 3), 2);
  assert.equal(nextRovingIndex('Enter', 1, 3), undefined);
  assert.equal(nextRovingIndex('ArrowDown', 0, 0), undefined);
});

test('progress stays unknown without a finite value and keeps zero', () => {
  assert.equal(progressPercent(undefined, 3), undefined);
  assert.equal(progressPercent(Number.NaN, 3), undefined);
  assert.equal(progressPercent(0, 3), 0);
  assert.equal(progressPercent(1, 4), 25);
  assert.equal(progressPercent(5, 4), 100);
  assert.equal(progressPercent(0.5, undefined), 50);
});

test('an action with a reason, a busy state or aria-disabled is inactive', () => {
  assert.equal(isInactive({}), false);
  assert.equal(isInactive({busy: true}), true);
  assert.equal(isInactive({disabledReason: 'Choose a game first.'}), true);
  assert.equal(isInactive({ariaDisabled: 'true'}), true);
  assert.equal(isInactive({ariaDisabled: false}), false);
});

test('a trigger with an outside reason points at it and shows no second reason', () => {
  assert.deepEqual(triggerReason(undefined, undefined), {disabledReason: undefined});
  assert.deepEqual(triggerReason('Open a session first.', undefined), {disabledReason: 'Open a session first.'});
  assert.deepEqual(triggerReason('Open a session first.', 'toolbar-reason'), {'aria-disabled': true, 'aria-describedby': 'toolbar-reason'});
  assert.deepEqual(triggerReason(undefined, 'toolbar-hint'), {'aria-describedby': 'toolbar-hint'});
  assert.equal(isInactive({ariaDisabled: triggerReason('Open a session first.', 'toolbar-reason')['aria-disabled']}), true);
});

test('ids and class names drop empty parts', () => {
  assert.equal(joinIds(undefined, false, ''), undefined);
  assert.equal(joinIds('hint', undefined, 'error'), 'hint error');
  assert.equal(cx('a', false, null, 'b'), 'a b');
});

test('panels keep old content only while reading or updating', () => {
  assert.deepEqual(['ready', 'loading', 'updating', 'empty', 'unavailable', 'error'].map(panelShowsContent),
    [true, true, true, false, false, false]);
});

test('a read-only select shows the option label, else the raw value', () => {
  const options = [{value: '', label: 'Detect from file'}, {value: 'f1', label: 'F1'}];
  assert.equal(selectedLabel(options, 'f1'), 'F1');
  assert.equal(selectedLabel(options, ''), 'Detect from file');
  assert.equal(selectedLabel(options, 'iracing'), 'iracing');
});

test('clampShift keeps a popup inside the viewport margins', () => {
  assert.equal(clampShift(552, 912, 768, 16), -160);
  assert.equal(clampShift(10, 300, 390, 16), 6);
  assert.equal(clampShift(16, 374, 390, 16), 0);
  assert.equal(clampShift(100, 480, 390, 16), -84);
});
