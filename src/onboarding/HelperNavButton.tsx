// "HELPER" in the navigation bar: opens the setup guide, or minimizes it when
// it is open. Styled by the host nav (className), so it matches both
// dashboard/Navbar.tsx and the dashboard page's own TopNav.

import React, { useEffect, useState } from 'react';
import { FaCompass } from 'react-icons/fa';
import { HELPER_STATE_EVENT, requestHelper } from './onboardingStore';

const HelperNavButton: React.FC<{ className: string; style?: React.CSSProperties; onAfterClick?: () => void }> = ({ className, style, onAfterClick }) => {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const onState = (e: Event) => setOpen(!!(e as CustomEvent).detail?.open);
    window.addEventListener(HELPER_STATE_EVENT, onState);
    return () => window.removeEventListener(HELPER_STATE_EVENT, onState);
  }, []);
  return (
    <button
      type="button"
      className={`${className}${open ? ' active' : ''}`}
      style={style}
      data-onboarding="helper-button"
      aria-pressed={open}
      title={open ? 'Minimize the setup guide' : 'Open the setup guide'}
      onClick={() => { requestHelper('toggle'); onAfterClick?.(); }}
    >
      <FaCompass size={13} /> HELPER
    </button>
  );
};

export default HelperNavButton;
