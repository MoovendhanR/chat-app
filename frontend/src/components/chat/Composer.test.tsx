import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { Composer } from './Composer';

describe('<Composer>', () => {
  it('inserts an emoji at the current cursor position', () => {
    const onChange = vi.fn();
    render(
      <Composer conversationId="chat-1" value="Hi " onChange={onChange} onSend={vi.fn()} sending={false} />,
    );
    const textarea = screen.getByRole('textbox', { name: 'Message' }) as HTMLTextAreaElement;
    textarea.setSelectionRange(3, 3);
    fireEvent.click(screen.getByRole('button', { name: 'Choose emoji' }));
    fireEvent.click(screen.getByRole('button', { name: 'Insert 😀' }));
    expect(onChange).toHaveBeenCalledWith('Hi 😀');
  });

  it('sends a selected sticker as a standalone message', () => {
    const onSend = vi.fn();
    render(
      <Composer conversationId="chat-1" value="" onChange={vi.fn()} onSend={onSend} sending={false} />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Choose sticker' }));
    fireEvent.click(screen.getByRole('button', { name: 'Send Party sticker' }));
    expect(onSend).toHaveBeenCalledWith('[[sticker:party]]', []);
  });
});
