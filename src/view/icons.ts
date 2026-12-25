/** Small line glyphs, drawn in the colour of the text around them. */
const g = (body: string, w = 1.7) => `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round">${body}</svg>`;

export const ICON = {
  flip: g(`<path d="M8 6h8M8 18h8M9 6c0 3.400 2.200 4.400 3 6-.800 1.600-3 2.600-3 6M15 6c0 3.400-2.200 4.400-3 6 .800 1.600 3 2.600 3 6"/><path d="M3.500 14.500A9 9 0 0 1 6 4.200M20.500 9.500A9 9 0 0 1 18 19.800M3 4.300l3.100-.300.300 3.100M21 19.700l-3.100.300-.300-3.100"/>`),
  eye: g(`<path d="M2.500 12C5 7.500 8.300 5.300 12 5.300s7 2.200 9.500 6.700c-2.500 4.500-5.800 6.700-9.500 6.700S5 16.500 2.500 12z"/><circle cx="12" cy="12" r="3" fill="currentColor"/>`),
  gear: g(`<circle cx="12" cy="12" r="3.200"/><path d="M12 2.500v3M12 18.500v3M2.500 12h3M18.500 12h3M5.300 5.300l2.100 2.100M16.600 16.600l2.100 2.100M18.700 5.300l-2.100 2.100M7.400 16.600l-2.100 2.100"/>`),
  book: g(`<path d="M12 6c-3-2-6-2.500-9-2v14c3-.500 6 0 9 2 3-2 6-2.500 9-2V4c-3-.500-6 0-9 2zM12 6v14"/>`),
  close: g(`<path d="M5 5l14 14M19 5L5 19"/>`, 2),
  crack: g(`<path d="M12.500 2 9.500 9l4 3-3.500 4 2 6M9.500 9 4 7M13.500 12l6-2.500M10 16l-5 2.500"/>`, 1.9),
  sun: g(`<circle cx="12" cy="12" r="4.200" fill="currentColor"/><path d="M12 2.500v3M12 18.500v3M2.500 12h3M18.500 12h3M5.300 5.300l2.100 2.100M16.600 16.600l2.100 2.100M18.700 5.300l-2.100 2.100M7.400 16.600l-2.100 2.100"/>`),
  moon: g(`<path fill="currentColor" d="M19.500 14.500A8.500 8.500 0 0 1 9.500 4.500a8.500 8.500 0 1 0 10 10z"/>`),
  prev: g(`<path d="M15 5l-7 7 7 7"/>`, 2.2),
  next: g(`<path d="M9 5l7 7-7 7"/>`, 2.2),
};
