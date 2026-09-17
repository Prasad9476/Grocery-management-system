import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { Modal, ConfirmModal } from './Modal';

describe('Modal', () => {
  it('renders nothing when closed', () => {
    render(<Modal open={false} onClose={() => {}} onSubmit={() => {}} title="Test" />);
    expect(screen.queryByText('Test')).not.toBeInTheDocument();
  });

  it('renders title when open', () => {
    render(<Modal open={true} onClose={() => {}} onSubmit={() => {}} title="My Modal" />);
    expect(screen.getByText('My Modal')).toBeInTheDocument();
  });

  it('calls onClose when cancel is clicked', () => {
    const onClose = vi.fn();
    render(<Modal open={true} onClose={onClose} onSubmit={() => {}} title="Test" />);
    fireEvent.click(screen.getByText('Cancel'));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('calls onSubmit when submit is clicked', () => {
    const onSubmit = vi.fn();
    render(<Modal open={true} onClose={() => {}} onSubmit={onSubmit} title="Test" submitLabel="Go" />);
    fireEvent.click(screen.getByText('Go'));
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it('calls onClose on backdrop click', () => {
    const onClose = vi.fn();
    const { container } = render(<Modal open={true} onClose={onClose} onSubmit={() => {}} title="Test" />);
    const backdrop = container.querySelector('[role="presentation"]');
    fireEvent.click(backdrop);
    expect(onClose).toHaveBeenCalled();
  });
});

describe('ConfirmModal', () => {
  it('renders message when open', () => {
    render(<ConfirmModal open={true} onClose={() => {}} onConfirm={() => {}} title="Confirm Delete" message="Delete this item permanently?" />);
    expect(screen.getByText('Confirm Delete')).toBeInTheDocument();
    expect(screen.getByText('Delete this item permanently?')).toBeInTheDocument();
  });

  it('calls onConfirm when delete button clicked', () => {
    const onConfirm = vi.fn();
    render(<ConfirmModal open={true} onClose={() => {}} onConfirm={onConfirm} message="Delete?" />);
    fireEvent.click(screen.getByText('Delete'));
    expect(onConfirm).toHaveBeenCalled();
  });

  it('renders nothing when closed', () => {
    render(<ConfirmModal open={false} onClose={() => {}} onConfirm={() => {}} message="Test" />);
    expect(screen.queryByText('Test')).not.toBeInTheDocument();
  });
});
