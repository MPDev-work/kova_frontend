import { useEffect } from 'react';

let activeLockCount = 0;
let savedHtmlOverflow = '';
let savedHtmlScrollbarGutter = '';
let savedBodyPaddingRight = '';

function supportsStableScrollbarGutter(): boolean {
  return (
    typeof CSS !== 'undefined' &&
    typeof CSS.supports === 'function' &&
    CSS.supports('scrollbar-gutter', 'stable')
  );
}

function canScrollAncestor(
  target: EventTarget | null,
  deltaX: number,
  deltaY: number,
): boolean {
  let node: Element | null =
    target instanceof Element
      ? target
      : target instanceof Node
        ? target.parentElement
        : null;
  const html = document.documentElement;
  const body = document.body;

  while (node && node !== body && node !== html) {
    const style = window.getComputedStyle(node);

    if (
      Math.abs(deltaY) > 0 &&
      (style.overflowY === 'auto' || style.overflowY === 'scroll') &&
      node.scrollHeight > node.clientHeight + 1
    ) {
      const atTop = node.scrollTop <= 0;
      const atBottom =
        node.scrollTop + node.clientHeight >= node.scrollHeight - 1;
      if ((deltaY < 0 && !atTop) || (deltaY > 0 && !atBottom)) {
        return true;
      }
    }

    if (
      Math.abs(deltaX) > 0 &&
      (style.overflowX === 'auto' || style.overflowX === 'scroll') &&
      node.scrollWidth > node.clientWidth + 1
    ) {
      const atLeft = node.scrollLeft <= 0;
      const atRight =
        node.scrollLeft + node.clientWidth >= node.scrollWidth - 1;
      if ((deltaX < 0 && !atLeft) || (deltaX > 0 && !atRight)) {
        return true;
      }
    }

    node = node.parentElement;
  }

  return false;
}

function handleLockedWheel(event: WheelEvent): void {
  if (event.ctrlKey || event.defaultPrevented) return;
  if (!canScrollAncestor(event.target, event.deltaX, event.deltaY)) {
    event.preventDefault();
  }
}

export function useBodyScrollLock(active: boolean): void {
  useEffect(() => {
    if (
      !active ||
      typeof window === 'undefined' ||
      typeof document === 'undefined'
    ) {
      return;
    }

    const html = document.documentElement;
    const body = document.body;

    if (activeLockCount === 0) {
      savedHtmlOverflow = html.style.overflow;
      savedHtmlScrollbarGutter = html.style.getPropertyValue('scrollbar-gutter');
      savedBodyPaddingRight = body.style.paddingRight;

      const scrollbarWidth = window.innerWidth - html.clientWidth;
      const useGutter = scrollbarWidth > 0 && supportsStableScrollbarGutter();
      const needsPaddingFallback = scrollbarWidth > 0 && !useGutter;

      if (useGutter) {
        html.style.setProperty('scrollbar-gutter', 'stable');
      }

      html.style.overflow = 'hidden';

      if (needsPaddingFallback) {
        const computedPaddingRight =
          Number.parseFloat(window.getComputedStyle(body).paddingRight) || 0;
        body.style.paddingRight = `${computedPaddingRight + scrollbarWidth}px`;
      }

      window.addEventListener('wheel', handleLockedWheel, { passive: false });
    }

    activeLockCount += 1;

    return () => {
      activeLockCount = Math.max(0, activeLockCount - 1);
      if (activeLockCount === 0) {
        window.removeEventListener('wheel', handleLockedWheel);
        html.style.overflow = savedHtmlOverflow;
        if (savedHtmlScrollbarGutter) {
          html.style.setProperty('scrollbar-gutter', savedHtmlScrollbarGutter);
        } else {
          html.style.removeProperty('scrollbar-gutter');
        }
        body.style.paddingRight = savedBodyPaddingRight;
      }
    };
  }, [active]);
}
