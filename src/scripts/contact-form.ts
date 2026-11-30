/**
 * Multi-step enquiry form: per-step validation, accessible error summary,
 * draft autosave, spam traps (honeypot + minimum fill time + optional
 * Cloudflare Turnstile) and JSON submission to any form backend
 * (Formspree, Web3Forms, Basin, a serverless function...).
 */

const DRAFT_KEY = 'ms-enquiry-draft-v1';
const MIN_FILL_MS = 4000;
const TIMEOUT_MS = 15000;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

type FieldEl = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;

declare global {
  interface Window {
    turnstile?: {
      render: (el: HTMLElement, opts: Record<string, unknown>) => string;
      reset: (id?: string) => void;
      getResponse: (id?: string) => string | undefined;
    };
    onTurnstileLoad?: () => void;
  }
}

const storage = {
  get(): Record<string, unknown> | null {
    try {
      const raw = sessionStorage.getItem(DRAFT_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  },
  set(v: Record<string, unknown>) {
    try {
      sessionStorage.setItem(DRAFT_KEY, JSON.stringify(v));
    } catch {
      /* storage unavailable: not critical */
    }
  },
  clear() {
    try {
      sessionStorage.removeItem(DRAFT_KEY);
    } catch {
      /* ignore */
    }
  },
};

function normalisePhone(v: string) {
  return v.replace(/[\s()-]/g, '');
}

function isValidPhone(v: string) {
  const p = normalisePhone(v);
  // Australian mobiles/landlines/13 & 1300/1800 numbers, or international +CC.
  return /^(\+?61|0)[2-478]\d{8}$/.test(p) || /^1[38]00\d{6}$/.test(p) || /^13\d{4}$/.test(p) || /^\+\d{8,15}$/.test(p);
}

function isValidUrl(v: string) {
  try {
    const u = new URL(/^https?:\/\//i.test(v) ? v : `https://${v}`);
    return /\.[a-z]{2,}$/i.test(u.hostname);
  } catch {
    return false;
  }
}

function labelFor(el: Element, root: HTMLElement): string {
  const id = el.id;
  const lbl = id ? root.querySelector(`label[for="${id}"]`) : null;
  const text = (lbl?.childNodes[0]?.textContent || el.getAttribute('aria-label') || '').trim();
  return text.replace(/\s*\*$/, '');
}

export function initContactForm(root: HTMLElement) {
  const form = root.querySelector<HTMLFormElement>('[data-form]')!;
  const steps = [...root.querySelectorAll<HTMLFieldSetElement>('[data-step]')];
  const progress = [...root.querySelectorAll<HTMLLIElement>('[data-progress-step]')];
  const btnNext = root.querySelector<HTMLButtonElement>('[data-next]')!;
  const btnBack = root.querySelector<HTMLButtonElement>('[data-back]')!;
  const btnSubmit = root.querySelector<HTMLButtonElement>('[data-submit]')!;
  const submitLabel = root.querySelector<HTMLElement>('[data-submit-label]')!;
  const stepNote = root.querySelector<HTMLElement>('[data-step-note]')!;
  const summary = root.querySelector<HTMLElement>('[data-error-summary]')!;
  const summaryList = root.querySelector<HTMLUListElement>('[data-error-list]')!;
  const success = root.querySelector<HTMLElement>('[data-success]')!;
  const failure = root.querySelector<HTMLElement>('[data-failure]')!;
  const failureReason = root.querySelector<HTMLElement>('[data-failure-reason]')!;
  const mailto = root.querySelector<HTMLAnchorElement>('[data-mailto]')!;
  const message = root.querySelector<HTMLTextAreaElement>('#cf-message')!;
  const count = root.querySelector<HTMLElement>('#cf-message-count')!;
  const phoneTime = root.querySelector<HTMLElement>('[data-when-phone]')!;
  const tsEl = root.querySelector<HTMLElement>('[data-turnstile]');

  const endpoint = root.dataset.endpoint || '';
  const accessKey = root.dataset.accessKey || '';
  const demo = root.dataset.demo === 'true';
  const startedAt = Date.now();
  let current = 0;
  let maxReached = 0;
  let sending = false;
  let turnstileId: string | undefined;

  /* ---------- Validation ---------- */

  function errorEl(name: string) {
    const field = form.elements.namedItem(name) as Element | null;
    const id = field && 'id' in field && (field as HTMLElement).id ? `${(field as HTMLElement).id}-err` : `cf-${name}-err`;
    return root.querySelector<HTMLElement>(`#${id}`);
  }

  function setError(el: FieldEl | HTMLElement, msg: string) {
    const name = el.getAttribute('name') || el.getAttribute('data-group') || '';
    const err = errorEl(name);
    if (el instanceof HTMLElement && el.hasAttribute('data-group')) {
      el.toggleAttribute('data-invalid', !!msg);
      if (err) el.setAttribute('aria-describedby', err.id);
    } else {
      el.setAttribute('aria-invalid', msg ? 'true' : 'false');
      if (err) {
        const ids = new Set((el.getAttribute('aria-describedby') || '').split(' ').filter(Boolean));
        ids.add(err.id);
        el.setAttribute('aria-describedby', [...ids].join(' '));
      }
      el.classList.toggle('valid', !msg && !!(el as FieldEl).value);
    }
    if (err) err.textContent = msg;
  }

  function validateField(el: FieldEl): string {
    const v = el.value.trim();
    const label = labelFor(el, root) || 'This field';
    if (el instanceof HTMLInputElement && el.type === 'checkbox') {
      return el.required && !el.checked ? 'Please tick this box so we can reply to you.' : '';
    }
    if (el.required && !v) {
      return el instanceof HTMLSelectElement ? `Please choose an option for “${label}”.` : `Please enter your ${label.toLowerCase()}.`;
    }
    if (!v) return '';
    if (el.getAttribute('type') === 'email' && !EMAIL_RE.test(v)) return 'Enter an email address like name@company.com.au.';
    if (el.dataset.validate === 'phone' && !isValidPhone(v)) return 'Enter a valid phone number, e.g. 0412 345 678 or +61 3 9000 0000.';
    if (el.dataset.validate === 'url' && !isValidUrl(v)) return 'Enter a valid web address, e.g. yourbrand.com.au.';
    const min = Number(el.getAttribute('minlength') || 0);
    if (min && v.length < min) return `Please add a little more detail (at least ${min} characters).`;
    return '';
  }

  function validateGroup(group: HTMLElement): string {
    const name = group.dataset.group!;
    const checked = form.querySelectorAll(`[name="${name}"]:checked`).length;
    if (group.hasAttribute('data-required') && !checked) {
      return name === 'stage' ? 'Please tell us where you are on Amazon today.' : 'Pick at least one area we can help with.';
    }
    return '';
  }

  function validateStep(i: number) {
    const step = steps[i];
    const problems: { el: HTMLElement; msg: string; label: string }[] = [];
    step.querySelectorAll<FieldEl>('input:not([type=radio]):not([type=checkbox][name=services]):not([type=checkbox][name=marketplaces]), select, textarea').forEach((el) => {
      if (!el.name || el.closest('[hidden]')) return;
      const msg = validateField(el);
      setError(el, msg);
      if (msg) problems.push({ el, msg, label: labelFor(el, root) || 'Consent' });
    });
    step.querySelectorAll<HTMLElement>('[data-group]').forEach((g) => {
      const msg = validateGroup(g);
      setError(g, msg);
      if (msg) problems.push({ el: g, msg, label: g.querySelector('.label')?.childNodes[0]?.textContent?.trim() || '' });
    });
    return problems;
  }

  function showSummary(problems: { el: HTMLElement; msg: string }[]) {
    summaryList.replaceChildren();
    if (!problems.length) {
      summary.hidden = true;
      return;
    }
    for (const p of problems) {
      const li = document.createElement('li');
      const a = document.createElement('a');
      a.href = '#';
      a.textContent = p.msg;
      a.addEventListener('click', (e) => {
        e.preventDefault();
        const target = p.el.matches('input,select,textarea') ? p.el : p.el.querySelector<HTMLElement>('input');
        target?.focus();
      });
      li.append(a);
      summaryList.append(li);
    }
    summary.hidden = false;
    summary.focus();
  }

  // Validate on blur once touched; clear errors as soon as they're fixed.
  form.addEventListener('focusout', (e) => {
    const el = e.target as FieldEl;
    if (!el.name || el.type === 'radio' || el.name === 'company_url') return;
    if (el.type === 'checkbox' && el.name !== 'consent') return;
    if (el.value || el.getAttribute('aria-invalid') === 'true') setError(el, validateField(el));
  });
  form.addEventListener('input', (e) => {
    const el = e.target as FieldEl;
    if (el.getAttribute('aria-invalid') === 'true') {
      const msg = validateField(el);
      if (!msg) setError(el, '');
    }
    saveDraft();
  });
  form.addEventListener('change', (e) => {
    const el = e.target as HTMLInputElement;
    const group = el.closest<HTMLElement>('[data-group]');
    if (group && group.hasAttribute('data-invalid') && !validateGroup(group)) setError(group, '');
    if (el.name === 'consent' && el.checked) setError(el, '');
    if (el.name === 'contactPref') togglePhoneTime();
    saveDraft();
  });

  /* ---------- Character counter & conditional fields ---------- */

  const max = Number(message.maxLength) || 2000;
  const updateCount = () => {
    const n = message.value.length;
    count.textContent = `${n} / ${max}`;
    count.classList.toggle('warn', n > max * 0.9);
  };
  message.addEventListener('input', updateCount);

  function togglePhoneTime() {
    const pref = (form.querySelector<HTMLInputElement>('[name=contactPref]:checked') || { value: 'Email' }).value;
    phoneTime.hidden = pref === 'Email';
  }

  /* ---------- Step navigation ---------- */

  function go(i: number, focus = true) {
    current = i;
    maxReached = Math.max(maxReached, i);
    steps.forEach((s, n) => (s.hidden = n !== i));
    progress.forEach((li, n) => {
      li.classList.toggle('done', n < i || (n < maxReached && n !== i));
      if (n === i) li.setAttribute('aria-current', 'step');
      else li.removeAttribute('aria-current');
      const b = li.querySelector('button')!;
      b.disabled = n > maxReached || n === i;
    });
    const last = i === steps.length - 1;
    btnBack.hidden = i === 0;
    btnNext.hidden = last;
    btnSubmit.hidden = !last;
    stepNote.textContent = `Step ${i + 1} of ${steps.length}`;
    summary.hidden = true;
    if (last) mountTurnstile();
    if (focus) {
      const first = steps[i].querySelector<HTMLElement>('input:not([type=hidden]), select, textarea');
      root.scrollIntoView({ behavior: 'smooth', block: 'start' });
      first?.focus({ preventScroll: true });
    }
  }

  btnNext.addEventListener('click', () => {
    const problems = validateStep(current);
    if (problems.length) return showSummary(problems);
    go(current + 1);
  });
  btnBack.addEventListener('click', () => go(current - 1));
  root.querySelectorAll<HTMLButtonElement>('[data-goto]').forEach((b) =>
    b.addEventListener('click', () => {
      const target = Number(b.dataset.goto);
      if (target < current) return go(target);
      // Moving forward via the progress bar must still pass validation.
      for (let s = current; s < target; s++) {
        const problems = validateStep(s);
        if (problems.length) {
          go(s, false);
          return showSummary(problems);
        }
      }
      go(target);
    }),
  );
  // Enter in a text input advances instead of submitting early.
  form.addEventListener('keydown', (e) => {
    const t = e.target as HTMLElement;
    if (e.key === 'Enter' && t.tagName === 'INPUT' && current < steps.length - 1) {
      e.preventDefault();
      btnNext.click();
    }
  });

  /* ---------- Draft autosave ---------- */

  function collect() {
    const fd = new FormData(form);
    const data: Record<string, string | string[] | boolean> = {};
    for (const [k, v] of fd.entries()) {
      if (typeof v !== 'string') continue;
      if (k === 'services' || k === 'marketplaces') ((data[k] as string[]) ||= []).push(v);
      else data[k] = v.trim();
    }
    data.consent = fd.has('consent');
    data.newsletter = fd.has('newsletter');
    return data;
  }

  let saveTimer: number | undefined;
  function saveDraft() {
    clearTimeout(saveTimer);
    saveTimer = window.setTimeout(() => {
      const { consent, company_url, ...rest } = collect();
      void consent;
      void company_url;
      storage.set(rest);
    }, 300);
  }

  function restore(data: Record<string, unknown>) {
    for (const [k, v] of Object.entries(data)) {
      const els = form.querySelectorAll<HTMLInputElement>(`[name="${k}"]`);
      els.forEach((el) => {
        if (el.type === 'checkbox' || el.type === 'radio') {
          el.checked = Array.isArray(v) ? v.includes(el.value) : el.type === 'checkbox' ? v === true : el.value === v;
        } else if (typeof v === 'string') el.value = v;
      });
    }
  }

  const draft = storage.get();
  if (draft) restore(draft);
  // Deep links like /contact/?service=fba-setup pre-select a service.
  const pre = new URLSearchParams(location.search).get('service');
  if (pre) {
    const box = form.querySelector<HTMLInputElement>(`[name=services][value="${CSS.escape(pre)}"]`);
    if (box) box.checked = true;
  }
  updateCount();
  togglePhoneTime();

  /* ---------- Turnstile (optional) ---------- */

  function mountTurnstile() {
    if (!tsEl || turnstileId !== undefined) return;
    const render = () => {
      if (!window.turnstile || turnstileId !== undefined) return;
      turnstileId = window.turnstile.render(tsEl, { sitekey: tsEl.dataset.sitekey, theme: 'light', appearance: 'interaction-only' });
    };
    if (window.turnstile) return render();
    window.onTurnstileLoad = render;
    if (!document.querySelector('script[data-turnstile-api]')) {
      const s = document.createElement('script');
      s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?onload=onTurnstileLoad&render=explicit';
      s.async = true;
      s.defer = true;
      s.dataset.turnstileApi = '';
      document.head.append(s);
    }
  }

  /* ---------- Submission ---------- */

  function setSending(on: boolean) {
    sending = on;
    btnSubmit.disabled = on;
    btnBack.disabled = on;
    submitLabel.textContent = on ? 'Sending…' : 'Send enquiry';
    form.setAttribute('aria-busy', String(on));
  }

  function showResult(ok: boolean, reason?: string) {
    form.hidden = true;
    root.querySelector<HTMLElement>('.cf-progress')!.hidden = true;
    const panel = ok ? success : failure;
    if (!ok && reason) failureReason.textContent = reason;
    panel.hidden = false;
    panel.focus();
    root.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function buildMailto(data: Record<string, unknown>) {
    const lines = Object.entries(data)
      .filter(([k, v]) => !k.startsWith('_') && k !== 'access_key' && v !== '' && v !== false)
      .map(([k, v]) => `${k}: ${Array.isArray(v) ? v.join(', ') : v}`);
    const subject = `Website enquiry from ${data.firstName ?? ''} ${data.lastName ?? ''} (${data.company ?? ''})`;
    mailto.href = `mailto:${root.dataset.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(lines.join('\n'))}`;
  }

  root.querySelector('[data-retry]')!.addEventListener('click', () => {
    failure.hidden = true;
    form.hidden = false;
    root.querySelector<HTMLElement>('.cf-progress')!.hidden = false;
    btnSubmit.focus();
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (sending) return;

    for (let s = 0; s < steps.length; s++) {
      const problems = validateStep(s);
      if (problems.length) {
        if (s !== current) go(s, false);
        return showSummary(problems);
      }
    }

    const data = collect();
    const successName = root.querySelector('[data-success-name]');
    if (successName) successName.textContent = String(data.firstName || '');

    // Bots: fill the honeypot or submit inhumanly fast. Pretend it worked.
    if (data.company_url || Date.now() - startedAt < MIN_FILL_MS) {
      storage.clear();
      return showResult(true);
    }
    delete data.company_url;

    let token: string | undefined;
    if (tsEl) {
      token = window.turnstile?.getResponse(turnstileId);
      if (!token) {
        return showSummary([{ el: tsEl, msg: 'Please complete the quick security check above.' }]);
      }
    }

    const payload: Record<string, unknown> = {
      ...data,
      services: (data.services as string[] | undefined)?.join(', ') ?? '',
      marketplaces: (data.marketplaces as string[] | undefined)?.join(', ') ?? '',
      name: `${data.firstName} ${data.lastName}`,
      page: location.href,
      submittedAt: new Date().toISOString(),
      _subject: `New FBA enquiry: ${data.company} (${data.firstName} ${data.lastName})`,
      _replyto: data.email,
      subject: `New FBA enquiry: ${data.company}`,
      from_name: 'machete.systems website',
      replyto: data.email,
    };
    if (accessKey) payload.access_key = accessKey;
    if (token) payload['cf-turnstile-response'] = token;
    buildMailto(payload);

    if (demo) {
      setSending(true);
      await new Promise((r) => setTimeout(r, 900));
      setSending(false);
      console.info('[contact-form] demo mode, not sent:', payload);
      storage.clear();
      return showResult(true);
    }

    if (!endpoint) {
      return showResult(false, `Our online form isn’t connected right now. Please email your enquiry to ${root.dataset.email} or call us, and we’ll get straight back to you.`);
    }

    setSending(true);
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(payload),
        signal: ctrl.signal,
      });
      let body: { success?: boolean; ok?: boolean; message?: string; errors?: { message: string }[] } = {};
      try {
        body = await res.json();
      } catch {
        /* non-JSON response */
      }
      if (!res.ok || body.success === false) {
        throw new Error(body.errors?.[0]?.message || body.message || `HTTP ${res.status}`);
      }
      storage.clear();
      form.reset();
      updateCount();
      showResult(true);
      window.dispatchEvent(new CustomEvent('enquiry:sent', { detail: { services: payload.services } }));
    } catch (err) {
      const aborted = (err as Error).name === 'AbortError';
      showResult(
        false,
        aborted
          ? 'The connection timed out. Your answers are still here, so you can try again or email them to us.'
          : 'Something went wrong sending your enquiry. Your answers are still here, so you can try again or email them to us.',
      );
      if (tsEl && window.turnstile) window.turnstile.reset(turnstileId);
      console.error('[contact-form]', err);
    } finally {
      clearTimeout(timer);
      setSending(false);
    }
  });

  go(0, false);
}
