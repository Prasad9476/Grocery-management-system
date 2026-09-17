import { describe, it, expect, vi } from 'vitest';

vi.mock('jspdf', () => {
  class MockJsPDF {
    constructor() {
      this.internal = { pageSize: { getHeight: () => 842 } };
    }
    setFontSize() {}
    setFont() {}
    text() {}
    setTextColor() {}
    save() {}
    getNumberOfPages() { return 1; }
    setPage() {}
  }
  return { jsPDF: MockJsPDF };
});

vi.mock('jspdf-autotable', () => ({ default: vi.fn() }));

import { exportCSV, exportPDF } from './export';

describe('exportCSV', () => {
  it('does not throw', () => {
    const mockClick = vi.fn();
    vi.spyOn(document, 'createElement').mockReturnValue({ href: '', download: '', click: mockClick, style: {} });
    vi.spyOn(document.body, 'appendChild').mockImplementation(() => {});
    vi.spyOn(document.body, 'removeChild').mockImplementation(() => {});
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:mock');
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});

    expect(() => exportCSV('test', ['Name', 'Price'], [['Milk', '50'], ['Bread', '30']])).not.toThrow();
  });
});

describe('exportPDF', () => {
  it('does not throw', () => {
    expect(() => exportPDF('test', 'Test Report', ['Col1', 'Col2'], [['a', 'b']], 'subtitle')).not.toThrow();
  });
});
