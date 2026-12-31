import { test } from 'node:test';
import { sweep } from './cards.ts';

// Split in two files so both halves run at the same time.
test('100 mixed cards, half b', () => sweep('sweep-b', 100));
