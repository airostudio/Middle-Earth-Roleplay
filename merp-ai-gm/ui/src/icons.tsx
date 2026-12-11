/** Monochrome line icons: 24×24 grid, 1.5px stroke, currentColor. Decorative unless labelled by their button. */
type IconName = 'die' | 'chevron-left' | 'chevron-right' | 'person' | 'map' | 'quill' | 'list' | 'sliders' | 'eye' | 'crown' | 'book' | 'download' | 'upload' | 'ledger';

const PATHS: Record<IconName, React.JSX.Element> = {
  die: <><rect x="4" y="4" width="16" height="16" rx="2" /><circle cx="9" cy="9" r=".8" /><circle cx="15" cy="15" r=".8" /><circle cx="15" cy="9" r=".8" /><circle cx="9" cy="15" r=".8" /></>,
  'chevron-left': <path d="M15 5l-7 7 7 7" />,
  'chevron-right': <path d="M9 5l7 7-7 7" />,
  person: <><circle cx="12" cy="8" r="3.5" /><path d="M5 20c1-4 4-6 7-6s6 2 7 6" /></>,
  map: <><path d="M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2z" /><path d="M9 4v14M15 6v14" /></>,
  quill: <><path d="M20 4C12 5 7 10 5 19" /><path d="M20 4c-1 6-5 10-11 11" /><path d="M4 20l2-2" /></>,
  list: <path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01" />,
  sliders: <path d="M4 7h10M18 7h2M4 17h4M12 17h8M16 5v4M10 15v4" />,
  eye: <><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></>,
  crown: <path d="M4 18h16M5 18l-1-10 5 4 3-6 3 6 5-4-1 10" />,
  book: <><path d="M4 5c3-1 6-1 8 1v14c-2-2-5-2-8-1z" /><path d="M20 5c-3-1-6-1-8 1v14c2-2 5-2 8-1z" /></>,
  download: <><path d="M12 4v11" /><path d="M7 10l5 5 5-5" /><path d="M5 20h14" /></>,
  upload: <><path d="M12 15V4" /><path d="M7 9l5-5 5 5" /><path d="M5 20h14" /></>,
  ledger: <><rect x="5" y="3" width="14" height="18" rx="1" /><path d="M9 8h6M9 12h6M9 16h4" /></>,
};

export function Icon(props: { readonly name: IconName }): React.JSX.Element {
  return (
    <svg className="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {PATHS[props.name]}
    </svg>
  );
}
