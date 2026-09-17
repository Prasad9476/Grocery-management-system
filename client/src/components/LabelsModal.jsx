import { useRef, useEffect } from 'react';
import JsBarcode from 'jsbarcode';
import { Modal } from './Modal';
import { formatCurrency } from '../utils/helpers';

// Barcode label printing. Renders one label per product (name, price, barcode)
// in a printable grid. window.print() with the .print-area CSS in index.css
// prints ONLY the label sheet.
export const LabelsModal = ({ open, products, storeName = 'Grocery Store', onClose }) => {
  const gridRef = useRef();

  useEffect(() => {
    if (!open || !gridRef.current) return;
    gridRef.current.querySelectorAll('canvas[data-barcode]').forEach(canvas => {
      const val = canvas.dataset.barcode;
      try {
        JsBarcode(canvas, val, {
          format: 'CODE128',
          width: 2,
          height: 56,
          fontSize: 14,
          margin: 2,
          displayValue: true,
          textMargin: 0
        });
      } catch {
        canvas.removeAttribute('data-barcode');
      }
    });
  }, [open, products]);

  const handlePrint = () => {
    const originalTitle = document.title;
    document.title = `${storeName} Labels`;
    window.print();
    document.title = originalTitle;
  };

  return (
    <Modal
      title={`Print Labels (${products.length})`}
      open={open}
      onClose={onClose}
      onSubmit={handlePrint}
      submitLabel="🖨️ Print Labels"
      size="lg"
    >
      <div className="print-area rounded-2xl bg-white p-4">
        <div ref={gridRef} className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          {(products || []).map(p => {
            const hasBarcode = !!p.barcode;
            return (
              <div key={p.id} className="print-label border border-slate-200 rounded-xl p-3 text-center" style={{ minWidth: 120 }}>
                <p className="text-slate-900 font-semibold text-sm leading-tight line-clamp-2">{p.name}</p>
                <p className="text-slate-700 text-xs font-medium mt-0.5">{p.unit || ''}</p>
                <canvas data-barcode={hasBarcode ? p.barcode : undefined}
                  className="mx-auto print-label-barcode" style={{ width: '100%', height: 48 }} />
                {!hasBarcode && (
                  <p className="text-slate-400 text-[10px] border border-dashed border-slate-300 rounded px-1 py-2 mx-2">no barcode</p>
                )}
                <p className="text-slate-900 text-lg font-bold mt-1">{formatCurrency(p.price)}</p>
              </div>
            );
          })}
        </div>
      </div>
      <p className="text-xs text-slate-500 mt-2">Ensure the page is set to landscape (optional) and margins to "none" for best results.</p>
    </Modal>
  );
};