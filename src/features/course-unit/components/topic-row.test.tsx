import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { TopicRow } from './course-unit-screen';

describe('TopicRow', () => {
  it('offers Quiz me on a topic with no notes yet, next to Upload', () => {
    render(
      <ol>
        <TopicRow
          title="Graphs"
          position={7}
          topicId="t7"
          courseUnitId="unit-1"
          courseUnitCode="CSC 2100"
          materials={undefined}
        />
      </ol>,
    );
    expect(screen.getByText('No notes yet. Be the first to share yours.')).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: 'Quiz me on this topic', hidden: true }),
    ).toHaveAttribute('href', '/quiz?unit=unit-1&code=CSC+2100&topic=t7');
  });
});
