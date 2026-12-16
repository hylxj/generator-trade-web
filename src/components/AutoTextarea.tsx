import React, { useCallback, useLayoutEffect, useRef } from 'react';

export interface AutoTextareaProps
  extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  /** Minimum visible rows when empty or short (defaults to 1). */
  minRows?: number;
  /** Maximum auto-grow height in px before scrolling (defaults to 420; 0 = unlimited). */
  maxHeight?: number;
}

/**
 * Auto-expanding textarea that grows/shrinks with its content,
 * handles initial values, modal opens, and container width resizes cleanly.
 */
export const AutoTextarea = React.forwardRef<HTMLTextAreaElement, AutoTextareaProps>(
  ({ minRows = 1, maxHeight = 420, className = '', onChange, onInput, style, value, defaultValue, rows, ...rest }, forwardedRef) => {
    const innerRef = useRef<HTMLTextAreaElement | null>(null);

    const setRefs = useCallback(
      (node: HTMLTextAreaElement | null) => {
        innerRef.current = node;
        if (typeof forwardedRef === 'function') {
          forwardedRef(node);
        } else if (forwardedRef) {
          forwardedRef.current = node;
        }
      },
      [forwardedRef]
    );

    const adjust = useCallback(() => {
      const el = innerRef.current;
      if (!el) return;
      // Preserve nearest scrollable container scrollTop to prevent jump while typing in tall modals
      let scrollParent: HTMLElement | null = el.parentElement;
      while (scrollParent) {
        const ov = getComputedStyle(scrollParent).overflowY;
        if (ov === 'auto' || ov === 'scroll') break;
        scrollParent = scrollParent.parentElement;
      }
      const prevScrollTop = scrollParent ? scrollParent.scrollTop : 0;

      el.style.height = 'auto';
      const rawHeight = el.scrollHeight;
      if (rawHeight > 0) {
        const borderExtra = Math.max(0, el.offsetHeight - el.clientHeight);
        const target = rawHeight + borderExtra;
        if (maxHeight > 0 && target > maxHeight) {
          el.style.height = `${maxHeight}px`;
          el.style.overflowY = 'auto';
        } else {
          el.style.height = `${target}px`;
          el.style.overflowY = 'hidden';
        }
      }

      if (scrollParent) {
        scrollParent.scrollTop = prevScrollTop;
      }
    }, [maxHeight]);

    useLayoutEffect(() => {
      adjust();
    }, [value, defaultValue, minRows, rows, adjust]);

    useLayoutEffect(() => {
      const el = innerRef.current;
      if (!el || typeof ResizeObserver === 'undefined') return;
      let lastWidth = el.clientWidth;
      const ro = new ResizeObserver(() => {
        if (!innerRef.current) return;
        const w = innerRef.current.clientWidth;
        if (w > 0 && w !== lastWidth) {
          lastWidth = w;
          adjust();
        }
      });
      ro.observe(el);
      return () => ro.disconnect();
    }, [adjust]);

    return (
      <textarea
        ref={setRefs}
        rows={rows ?? minRows}
        value={value}
        defaultValue={defaultValue}
        onChange={(e) => {
          onChange?.(e);
          adjust();
        }}
        onInput={(e) => {
          onInput?.(e);
          adjust();
        }}
        style={{
          ...style,
        }}
        className={`block resize-y leading-relaxed ${className}`}
        {...rest}
      />
    );
  }
);

AutoTextarea.displayName = 'AutoTextarea';
