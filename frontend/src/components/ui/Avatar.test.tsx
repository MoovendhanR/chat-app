import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { Avatar } from './Avatar';
import { getInitials } from '@/lib/format';

describe('getInitials', () => {
  it.each([
    ['Ana Silva', 'AS'],
    ['ana maría lópez', 'AL'],
    ['Madonna', 'MA'],
    ['  ', '?'],
    ['Émile Zola', 'ÉZ'],
  ])('%s → %s', (name, expected) => {
    expect(getInitials(name)).toBe(expected);
  });
});

describe('<Avatar>', () => {
  it('shows initials and an accessible name when there is no image', () => {
    render(<Avatar name="Ravi Kumar" />);
    expect(screen.getByText('RK')).toBeInTheDocument();
    expect(screen.getByText('Ravi Kumar')).toHaveClass('sr-only');
  });

  it('falls back to initials when the image fails to load', () => {
    const { container } = render(<Avatar name="Ravi Kumar" src="/uploads/missing.png" />);
    const img = container.querySelector('img');
    expect(img).not.toBeNull();
    fireEvent.error(img!);
    expect(container.querySelector('img')).toBeNull();
    expect(screen.getByText('RK')).toBeInTheDocument();
  });

  it('renders an online dot only when online', () => {
    const { rerender } = render(<Avatar name="Ana" online />);
    expect(screen.getByRole('img', { name: 'Online' })).toBeInTheDocument();
    rerender(<Avatar name="Ana" online={false} />);
    expect(screen.queryByRole('img', { name: 'Online' })).toBeNull();
  });
});
