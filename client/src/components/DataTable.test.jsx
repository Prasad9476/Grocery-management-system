import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { DataTable } from './DataTable';

const columns = [
  { key: 'name', label: 'Name' },
  { key: 'price', label: 'Price' },
];

const data = [
  { id: 1, name: 'Milk', price: 50 },
  { id: 2, name: 'Bread', price: 30 },
];

describe('DataTable', () => {
  it('shows loading spinner', () => {
    render(<DataTable columns={columns} data={[]} loading={true} />);
    expect(screen.getByText('Loading...')).toBeInTheDocument();
  });

  it('shows empty state', () => {
    render(<DataTable columns={columns} data={[]} emptyHint="Nothing here" />);
    expect(screen.getByText('No data available')).toBeInTheDocument();
    expect(screen.getByText('Nothing here')).toBeInTheDocument();
  });

  it('renders data rows', () => {
    render(<DataTable columns={columns} data={data} />);
    expect(screen.getByText('Milk')).toBeInTheDocument();
    expect(screen.getByText('Bread')).toBeInTheDocument();
    expect(screen.getByText('50')).toBeInTheDocument();
    expect(screen.getByText('30')).toBeInTheDocument();
  });

  it('renders column headers', () => {
    render(<DataTable columns={columns} data={data} />);
    expect(screen.getByText('Name')).toBeInTheDocument();
    expect(screen.getByText('Price')).toBeInTheDocument();
  });

  it('calls onRowClick when row is clicked', () => {
    const onRowClick = vi.fn();
    render(<DataTable columns={columns} data={data} onRowClick={onRowClick} />);
    screen.getByText('Milk').click();
    expect(onRowClick).toHaveBeenCalledWith(data[0]);
  });
});
