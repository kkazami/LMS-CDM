'use client';

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertCircle } from 'lucide-react';

type Field = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;

function fieldName(field: Field): string {
  const label = field.labels?.[0];
  let text = field.getAttribute('aria-label') || '';
  if (!text && label) {
    const copy = label.cloneNode(true) as HTMLElement;
    copy.querySelectorAll('input, select, textarea, button').forEach(node => node.remove());
    text = copy.textContent || '';
  }
  return text.replace(/[*:]/g, '').replace(/\((required|optional)\)/i, '').trim();
}

export function fieldMessage(field: Field): string {
  const validity = field.validity;
  const name = fieldName(field);
  const short = name && name.length <= 40 ? name : '';
  if (validity.customError) return field.validationMessage;
  if (validity.badInput) return field.type === 'number' ? 'Enter a number.' : 'Enter a valid value.';
  if (validity.valueMissing) {
    if (field.type === 'checkbox') return 'Please tick this box to continue.';
    if (field.type === 'radio' || field.tagName === 'SELECT') return 'Please choose an option.';
    if (field.type === 'file') return 'Please choose a file.';
    return short ? `${short} is required.` : 'Please fill in this field.';
  }
  if (validity.typeMismatch) return field.type === 'email' ? 'Enter a valid email address, like name@example.com.' : 'Enter a full web address, starting with https://';
  if (field instanceof HTMLSelectElement) return 'Please choose an option.';
  if (validity.tooShort) return `Use at least ${(field as HTMLInputElement).minLength} characters.`;
  if (validity.tooLong) return `Use no more than ${(field as HTMLInputElement).maxLength} characters.`;
  if (validity.rangeUnderflow) return `Enter ${(field as HTMLInputElement).min} or more.`;
  if (validity.rangeOverflow) return `Enter ${(field as HTMLInputElement).max} or less.`;
  if (validity.stepMismatch) return 'Enter a value that matches the allowed steps.';
  if (validity.patternMismatch) return field.title || 'Please match the requested format.';
  return 'Check this field.';
}

/**
 * Replaces the browser's validation bubbles on every form with an LMS-styled hint
 * under each invalid field. Native constraints still decide whether a form submits.
 */
export default function FormErrorHost() {
  const [fields, setFields] = useState<Field[]>([]);
  const [, setTick] = useState(0);

  useEffect(() => {
    let focusing = false;
    const onInvalid = (event: Event) => {
      const field = event.target as Field;
      event.preventDefault();
      field.setAttribute('aria-invalid', 'true');
      field.setAttribute('data-invalid', 'true');
      setFields(list => list.includes(field) ? list : [...list, field]);
      if (!focusing) {
        focusing = true;
        field.focus({ preventScroll: true });
        field.scrollIntoView({ block: 'center', behavior: 'instant' });
        setTimeout(() => { focusing = false; }, 0);
      }
    };
    document.addEventListener('invalid', onInvalid, true);
    return () => document.removeEventListener('invalid', onInvalid, true);
  }, []);

  useEffect(() => {
    if (!fields.length) return;
    let frame = 0;
    const refresh = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        setFields(list => {
          const next = list.filter(field => {
            const keep = field.isConnected && !field.validity.valid;
            if (!keep) { field.removeAttribute('aria-invalid'); field.removeAttribute('data-invalid'); }
            return keep;
          });
          return next.length === list.length ? list : next;
        });
        setTick(tick => tick + 1);
      });
    };
    const events = ['input', 'change', 'reset', 'scroll', 'click', 'keyup'] as const;
    events.forEach(name => document.addEventListener(name, refresh, true));
    window.addEventListener('resize', refresh);
    // Dialogs can open or close without any of those events (timers, navigation).
    const observer = new MutationObserver(refresh);
    observer.observe(document.body, { childList: true });
    const timer = setInterval(refresh, 500);
    return () => {
      cancelAnimationFrame(frame);
      clearInterval(timer);
      observer.disconnect();
      events.forEach(name => document.removeEventListener(name, refresh, true));
      window.removeEventListener('resize', refresh);
    };
  }, [fields]);

  if (!fields.length || typeof document === 'undefined') return null;

  return createPortal(
    <>
      {fields.map((field, index) => {
        let anchor: HTMLElement | null = field;
        let box = anchor.getBoundingClientRect();
        // Visually hidden inputs (custom checkboxes, file pickers) anchor to their visible wrapper.
        while (anchor && box.width < 8) { anchor = anchor.parentElement; if (anchor) box = anchor.getBoundingClientRect(); }
        if (!anchor || box.bottom < 0 || box.top > window.innerHeight) return null;
        // Stay hidden while another layer (a dialog, a menu) covers the field.
        const top = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
        if (top && !anchor.contains(top) && !top.closest('label')?.contains(field)) return null;
        const width = Math.min(Math.max(box.width, 220), window.innerWidth - 16);
        return (
          <p
            key={index}
            role="alert"
            className="pointer-events-none fixed z-[10001] m-0 flex w-max items-start gap-1.5 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs font-medium leading-4 text-red-800 shadow-lg dark:border-red-400/30 dark:bg-[#2A1418] dark:text-red-200"
            style={{ top: box.bottom + 4, left: Math.max(8, Math.min(box.left, window.innerWidth - width - 8)), maxWidth: width }}
          >
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            {fieldMessage(field)}
          </p>
        );
      })}
    </>,
    document.body,
  );
}
