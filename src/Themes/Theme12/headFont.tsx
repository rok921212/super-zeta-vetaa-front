// Theme12: every header (titles, headings, column headers) is drawn in heavy
// Barlow Condensed; content in bold Barlow Condensed. Wrapping a heading component in HeadFont
// switches the inherited font without touching its layout (display: contents).
import React from 'react';
import { FONT_HEAD } from './kit';

export const HeadFont: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div style={{ display: 'contents', fontFamily: FONT_HEAD, fontWeight: 800 }}>{children}</div>
);

/** Wrap a heading component so it renders in the header font. */
export function headed<P extends object>(Inner: React.ComponentType<P>): React.FC<P> {
  const Wrapped: React.FC<P> = (props) => (
    <HeadFont>
      <Inner {...props} />
    </HeadFont>
  );
  Wrapped.displayName = `Head(${Inner.displayName || Inner.name || 'Heading'})`;
  return Wrapped;
}
