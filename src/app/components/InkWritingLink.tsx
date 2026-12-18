import { lazy, Suspense, useState } from 'react';

const InkLinkPreview = lazy(() => import('../writing/InkLinkPreview'));

export default function InkWritingLink() {
  const [hasPreview, setHasPreview] = useState(false);
  const showPreview = () => {
    if (matchMedia('(hover: hover) and (pointer: fine)').matches) setHasPreview(true);
  };
  return <li><a className="index-row ink-writing-link" href="/writing/ink"
    onPointerEnter={(event) => { if (event.pointerType === 'mouse') showPreview(); }} onFocus={showPreview}>
    <span className="ink-writing-preview" aria-hidden="true">
      {hasPreview && <Suspense fallback={null}><InkLinkPreview /></Suspense>}
    </span>
    <span><strong>Making SVG feel like ink</strong></span><span>Sep 2026</span>
  </a></li>;
}
