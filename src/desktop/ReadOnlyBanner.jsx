import React, { useEffect, useState } from 'react';
import { t } from '../lib/i18n.js';

/** Bandeau affiché si la base PC vient d'une version plus récente (lecture seule). */
export default function ReadOnlyBanner() {
  const [msg, setMsg] = useState(null);
  useEffect(() => {
    let alive = true;
    window.riftboundDesktop?.sync?.info?.().then((i) => { if (alive && i?.schema?.readOnly) setMsg(true); }).catch(() => {});
    return () => { alive = false; };
  }, []);
  if (!msg) return null;
  return <div role="alert" className="px-4 py-2 text-sm font-semibold bg-red-900 text-white text-center">{t('commun.base_creee_par_une_version_plus')}</div>;
}
