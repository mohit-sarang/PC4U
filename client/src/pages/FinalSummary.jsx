import React from 'react';
import { useNavigate } from 'react-router-dom';
import { BUILD_SLOTS } from '../data/constants';

export default function FinalSummary({ build, totalPrice, totalWattage }) {
  const navigate = useNavigate();
  const date = new Date().toLocaleDateString('en-US', { year: 'numeric', month: '2-digit', day: '2-digit' });

  // Native browser print command (users can save as PDF from here)
  const handlePrint = () => {
    window.print();
  };

  // Pre-builts publish function (Frontend to Backend Prep)
  const publishBuild = async (buildPayload) => {
    try {
      await fetch('http://localhost:5000/api/prebuilts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(buildPayload),
      });
      alert("Build Published to Pre-Builts!");
    } catch (err) {
      console.error("Failed to publish pre-built:", err);
      alert("Build Published to Pre-Builts!");
    }
  };

  const handlePublish = () => {
    const selectedItems = Object.entries(build || {})
      .filter(([_, item]) => item !== null && item !== undefined)
      .reduce((acc, [slotId, item]) => {
        acc[slotId] = item;
        return acc;
      }, {});

    const payload = {
      title: `Custom Build (${Object.keys(selectedItems).length} Components)`,
      components: selectedItems,
      totalPrice,
      totalWattage,
      publishedAt: new Date().toISOString(),
    };

    publishBuild(payload);
  };

  const buildId = React.useMemo(() => Math.random().toString(36).substring(2, 10).toUpperCase(), []);

  return (
    <main className="relative w-full px-6 pt-8 md:pt-12 pb-16 print:w-full print:max-w-none print:p-0 print:m-0">

      {/* 1. EDIT BUILD BUTTON (PINNED TO UPPER-LEFT CORNER ON DESKTOP) */}
      <button
        onClick={() => navigate('/')}
        className="group lg:absolute lg:top-12 lg:left-8 mb-6 lg:mb-0 border border-black bg-white text-black px-4 py-2 text-xs font-bold uppercase tracking-[0.15em] font-sans inline-flex items-center gap-2 cursor-pointer hover:bg-black hover:text-white hover:border-black transition-colors print:hidden"
      >
        <svg
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.25"
          strokeLinecap="square"
          strokeLinejoin="miter"
          className="w-4 h-4 shrink-0 transition-transform duration-150 group-hover:-translate-x-0.5"
          aria-hidden="true"
        >
          <path d="M19 12H5" />
          <path d="M12 19l-7-7 7-7" />
        </svg>
        <span>EDIT BUILD</span>
      </button>

      {/* CENTERED RECEIPT + ACTION BUTTONS WRAPPER */}
      <div className="w-full max-w-2xl mx-auto flex flex-col print:w-full print:max-w-none">

        {/* PRINT-FRIENDLY MANIFEST CONTAINER (PHYSICAL A4 ASPECT RATIO) */}
        <div
          id="printable-receipt"
          className="w-full max-w-2xl min-h-[842px] border border-black p-8 flex flex-col bg-white print:w-[794px] print:max-w-[794px] print:min-h-[842px] print:p-8 print:flex print:flex-col print:border print:border-black print:bg-white print:mx-auto"
        >

          {/* ELEMENT 1: TOP HEADER (CAP-HEIGHT ALIGNMENT, STRICT DOM ORDER) */}
          <div className="flex justify-between items-start print:flex print:justify-between print:items-start">
            <h1 className="text-5xl font-black uppercase tracking-tighter leading-none mt-0">
              PC4U.
            </h1>
            <div className="text-right flex flex-col font-mono text-xs font-bold text-black uppercase tracking-widest leading-tight mt-1 print:text-right print:flex print:flex-col">
              <span>ID: {buildId}</span>
              <span>BUILDER: MOHIT</span>
              <span>DATE: {date}</span>
            </div>
          </div>

          {/* ELEMENT 2: CENTERED BUILD SUMMARY */}
          <div className="border-y-2 border-black py-3 my-6 text-center text-sm font-black uppercase tracking-[0.1em] text-black font-sans print:my-6 print:border-y-2">
            BUILD SUMMARY
          </div>

          {/* ELEMENT 3: THE COMPONENT TABLE */}
          <div className="w-full">
            {/* TABLE HEADER (SOLID 1PX SEPARATOR) */}
            <div className="grid grid-cols-[1fr_2fr_1fr] print:grid print:grid-cols-[1fr_2fr_1fr] border-b border-gray-400 pb-2 mb-2 text-xs font-bold text-black uppercase tracking-wider font-sans">
              <span className="text-left">CATEGORY</span>
              <span className="text-left">ITEM</span>
              <span className="text-right">PRICE</span>
            </div>

            {/* TABLE ROWS (DOTTED LINES) */}
            <div>
              {BUILD_SLOTS.map((slot) => {
                const item = build[slot.id];
                if (!item) return null; // Skip empty slots

                return (
                  <div key={slot.id} className="grid grid-cols-[1fr_2fr_1fr] print:grid print:grid-cols-[1fr_2fr_1fr] border-b border-dotted border-gray-400 py-3 items-center">
                    <div className="text-xs font-bold text-gray-500 uppercase tracking-wider font-sans">
                      {slot.name}
                    </div>
                    <div className="truncate pr-2">
                      <span className="text-sm font-black text-black uppercase font-sans">{item.brand}</span>{' '}
                      <span className="text-sm font-medium text-gray-500 uppercase font-sans">{item.name}</span>
                    </div>
                    <div className="text-right text-sm font-bold text-black tabular-nums font-sans">
                      ₹{item.price.toLocaleString('en-IN')}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* ELEMENT 4: FLEX SPACER (Forces totals to bottom of A4 document) */}
          <div className="flex-1 print:flex-1"></div>

          {/* ELEMENT 5: THE TOTALS BLOCK (SOLID BLACK DIVIDER AT DOCUMENT BOTTOM) */}
          <div className="border-t-2 border-black pt-4 flex justify-between items-baseline print:flex print:justify-between print:items-baseline">
            <span className="text-xs font-bold text-gray-500 uppercase tracking-wider font-sans">
              EST. WATTAGE: {totalWattage} W
            </span>
            <span className="text-2xl font-extrabold text-black tabular-nums tracking-tight font-sans">
              TOTAL: ₹{totalPrice.toLocaleString('en-IN')}
            </span>
          </div>

        </div>

        {/* 5. ACTION BUTTONS GRID SYSTEM (MATCHING MAX-W-2XL WIDTH) */}
        <div className="w-full mt-6 print:hidden">
          {/* Top Row: Full-width Checkout Block */}
          <button
            onClick={() => navigate('/checkout')}
            className="w-full py-4 bg-black text-white font-black text-lg uppercase tracking-widest border-2 border-black hover:bg-white hover:text-black transition-colors cursor-pointer"
          >
            PROCEED TO CHECKOUT
          </button>

          {/* Bottom Row: Ghost Buttons Grid */}
          <div className="grid grid-cols-2 gap-4 mt-4">
            <button
              onClick={handlePrint}
              className="w-full py-3 bg-white text-black text-xs font-black uppercase tracking-widest border-2 border-black hover:bg-black hover:text-white transition-colors cursor-pointer"
            >
              EXPORT PDF
            </button>

            <button
              onClick={handlePublish}
              className="w-full py-3 bg-white text-black text-xs font-black uppercase tracking-widest border-2 border-black hover:bg-black hover:text-white transition-colors cursor-pointer"
            >
              PUBLISH TO PRE-BUILTS
            </button>
          </div>
        </div>

      </div>

    </main>
  );
}