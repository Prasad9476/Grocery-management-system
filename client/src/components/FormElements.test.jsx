import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { Button, FormInput, FormSelect, FormTextarea, Badge } from './FormElements';

describe('Button', () => {
  it('renders children', () => {
    render(<Button>Click me</Button>);
    expect(screen.getByText('Click me')).toBeInTheDocument();
  });

  it('calls onClick', () => {
    const onClick = vi.fn();
    render(<Button onClick={onClick}>Click</Button>);
    fireEvent.click(screen.getByText('Click'));
    expect(onClick).toHaveBeenCalled();
  });

  it('is disabled when loading', () => {
    render(<Button loading>Save</Button>);
    expect(screen.getByRole('button')).toBeDisabled();
  });
});

describe('FormInput', () => {
  it('renders with label', () => {
    render(<FormInput label="Email" />);
    expect(screen.getByLabelText('Email')).toBeInTheDocument();
  });

  it('shows error message', () => {
    render(<FormInput label="Email" error="Required field" />);
    expect(screen.getByText('Required field')).toBeInTheDocument();
  });

  it('calls onChange', () => {
    const onChange = vi.fn();
    render(<FormInput label="Name" onChange={onChange} />);
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'test' } });
    expect(onChange).toHaveBeenCalled();
  });
});

describe('FormSelect', () => {
  it('renders with label and children', () => {
    render(
      <FormSelect label="Category">
        <option value="1">Fruits</option>
      </FormSelect>
    );
    expect(screen.getByLabelText('Category')).toBeInTheDocument();
    expect(screen.getByText('Fruits')).toBeInTheDocument();
  });
});

describe('FormTextarea', () => {
  it('renders with label', () => {
    render(<FormTextarea label="Notes" />);
    expect(screen.getByLabelText('Notes')).toBeInTheDocument();
  });
});

describe('Badge', () => {
  it('renders children', () => {
    render(<Badge>Active</Badge>);
    expect(screen.getByText('Active')).toBeInTheDocument();
  });

  it('applies variant class', () => {
    const { container } = render(<Badge variant="danger">Error</Badge>);
    expect(container.firstChild.className).toContain('bg-rose-500');
  });
});
