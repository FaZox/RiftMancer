import React from 'react';
import { createRoot } from 'react-dom/client';
import ErrorBoundary from '../../../src/components/common/ErrorBoundary.jsx';
import PlayStyleChoice from '../../../src/components/jeux/PlayStyleChoice.jsx';
import '../../../src/index.css';
function BrokenPage() { throw new Error('UX induced render failure at backup fixture'); }
createRoot(document.getElementById('root')).render(<><ErrorBoundary where="ux-backup-step"><BrokenPage/></ErrorBoundary><PlayStyleChoice mobile/></>);
