import { BST_QUIZ_TOPIC } from '@/features/magezi/models/preview-magezi-source';
import type { QuizChoice, QuizDefinition, QuizResult, QuizScope, QuizSource } from './quiz';

/**
 * The design's sample quiz on binary search trees (CSC 2100, topic 4).
 * TODO(content): sample questions.
 */
const BST_QUIZ: QuizDefinition = {
  id: BST_QUIZ_TOPIC,
  topicTitle: 'Trees and binary search trees',
  sources: 'from Lecture 5 and the Dec 2024 paper',
  courseUnitId: 'csc-2100',
  courseUnitCode: 'CSC 2100',
  fromNotes: true,
  citations: [],
  questions: [
    {
      id: 'q1',
      prompt: 'In a binary search tree, where does a key smaller than the root go?',
      options: ['To the right', 'To the left', 'It replaces the root', 'Anywhere'],
      correctIndex: 1,
      rightTitle: 'Right, to the left',
      explanation:
        'Smaller keys always go left and bigger keys go right, at every node from the root down.',
    },
    {
      id: 'q2',
      prompt: 'Which traversal reads a binary search tree in sorted order?',
      options: ['Pre-order', 'Post-order', 'In-order', 'Level-order'],
      correctIndex: 2,
      rightTitle: 'Right, in-order',
      explanation:
        'In-order visits the left side, then the node, then the right side, which gives the keys from smallest to largest.',
    },
    {
      id: 'q3',
      prompt: 'You insert 10, 20, 30, 40 into an empty binary search tree. What is its height?',
      options: ['1', '2', '3', '4'],
      correctIndex: 2,
      rightTitle: 'Right, height 3',
      explanation:
        'Every key is bigger than the one before, so each node hangs to the right. You get a chain of 4 nodes, which is why searching it is slow: this is the worst case from question 2(b).',
    },
    {
      id: 'q4',
      prompt: 'What is the worst-case time to search a binary search tree with n nodes?',
      options: ['O(1)', 'O(log n)', 'O(n)', 'O(n²)'],
      correctIndex: 2,
      rightTitle: 'Right, O(n)',
      explanation:
        'If the tree has become a chain, a search may visit every node, so it takes time in proportion to n.',
    },
    {
      id: 'q5',
      prompt: 'What does an AVL tree do after an insert makes it unbalanced?',
      options: ['Deletes the new key', 'Rotates nodes', 'Sorts all the keys', 'Nothing'],
      correctIndex: 1,
      rightTitle: 'Right, it rotates',
      explanation:
        'Rotations move a few nodes so both sides of every node differ in height by at most 1, keeping searches at about log n steps.',
    },
  ],
};

const ok = <T>(value: T): QuizResult<T> => ({ ok: true, value });

/**
 * The preview: only the design's topic (CSC 2100, topic 4) has notes and a
 * practice quiz; anywhere else offers a quiz from general knowledge, which
 * shows the same sample questions marked as not from the notes.
 */
export class PreviewQuizSource implements QuizSource {
  readonly mode = 'preview' as const;

  async choice(scope: QuizScope): Promise<QuizResult<QuizChoice>> {
    const covered = scope.topicId === BST_QUIZ_TOPIC;
    return ok({
      practice: covered ? { id: BST_QUIZ.id, fromNotes: true } : null,
      notesMatch: covered,
    });
  }

  async create(
    scope: QuizScope,
    options: { general?: boolean } = {},
  ): Promise<QuizResult<QuizDefinition>> {
    if (scope.topicId === BST_QUIZ_TOPIC) return ok(BST_QUIZ);
    if (!options.general) return { ok: false, problem: 'no_notes' };
    return ok({ ...BST_QUIZ, fromNotes: false, sources: 'from general knowledge' });
  }

  async get(id: string): Promise<QuizResult<QuizDefinition>> {
    return id === BST_QUIZ.id ? ok(BST_QUIZ) : { ok: false, problem: 'not_found' };
  }

  async submit(id: string, answers: readonly number[]) {
    const score = BST_QUIZ.questions.filter((q, i) => answers[i] === q.correctIndex).length;
    return ok({ score, total: BST_QUIZ.questions.length });
  }

  async rate(): Promise<QuizResult<null>> {
    return ok(null);
  }

  async report(): Promise<QuizResult<null>> {
    return ok(null);
  }
}
