/* ============================================================================
   SISTec Hostel Portal
   ui.js — Notifications and form handling for the public pages
   ============================================================================ */

(function (window) {
  'use strict';

  function toast(message, type) {
    let box = document.querySelector('.toast-box');
    if (!box) {
      box = document.createElement('div');
      box.className = 'toast-box';
      box.setAttribute('role', 'status');
      document.body.appendChild(box);
    }
    const el = document.createElement('div');
    el.className = `site-toast ${type || 'success'}`;
    el.innerHTML = `<i class="bi ${type === 'error' ? 'bi-exclamation-circle-fill' : 'bi-check-circle-fill'}"></i><span></span>`;
    el.querySelector('span').textContent = message;
    box.appendChild(el);
    setTimeout(() => el.remove(), 5000);
  }

  const CHECKS = {
    phone: v => !v || /^(\+?91)?[6-9]\d{9}$/.test(v.replace(/[\s-]/g, '')) ? '' : 'Enter a valid 10-digit mobile number.',
    enrollment: v => /^[A-Za-z0-9/-]{5,30}$/.test(v.replace(/\s/g, '')) ? '' : 'Enter a valid enrollment number.',
    password: v => v.length >= 8 && /[A-Za-z]/.test(v) && /\d/.test(v) ? '' : 'Use at least 8 characters, with a letter and a number.',
    code: v => /^\d{6}$/.test(v.trim()) ? '' : 'Enter the 6-digit code from the email.',
    confirm: (v, form) => v === form.elements.password.value ? '' : 'Passwords do not match.'
  };

  function labelOf(input) {
    const label = input.form.querySelector(`label[for="${input.id}"]`);
    return label ? label.textContent.trim() : 'This field';
  }

  function problemWith(input) {
    const value = input.type === 'file' ? input.files.length : input.value.trim();
    if (input.required && !value) return input.type === 'file' || input.tagName === 'SELECT' ? `Please choose: ${labelOf(input).toLowerCase()}.` : `${labelOf(input)} is required.`;
    if (input.type === 'email' && value && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) return 'Enter a valid email address.';
    if (input.minLength > 0 && value.length < input.minLength) return `Please write at least ${input.minLength} characters.`;
    if (input.type === 'file' && value && input.files[0].size > 3 * 1024 * 1024) return 'File is too large (maximum 3 MB).';
    return input.dataset.check ? CHECKS[input.dataset.check](input.value, input.form) : '';
  }

  function showProblem(input, message) {
    const field = input.closest('.field');
    if (!field) return;
    let note = field.querySelector('.field-error');
    if (!note) {
      note = document.createElement('p');
      note.className = 'field-error';
      note.id = input.id + 'Error';
      field.appendChild(note);
    }
    note.textContent = message;
    field.classList.toggle('has-error', !!message);
    input.setAttribute('aria-invalid', message ? 'true' : 'false');
    if (message) input.setAttribute('aria-errormessage', note.id);
  }

  // Validates, shows the loading state, sends, and puts server errors on the right field
  function handleForm(form, send) {
    const inputs = [...form.elements].filter(el => el.name && el.type !== 'radio' && el.type !== 'checkbox');
    const button = form.querySelector('[type=submit]');
    const alertBox = form.querySelector('.form-alert');
    const fail = message => { alertBox.textContent = message; alertBox.hidden = !message; };

    inputs.forEach(input => {
      input.addEventListener('blur', () => { if (input.value) showProblem(input, problemWith(input)); });
      input.addEventListener(input.type === 'file' || input.tagName === 'SELECT' ? 'change' : 'input', () => {
        if (input.closest('.has-error') || input.type === 'file') showProblem(input, problemWith(input));
      });
    });

    form.addEventListener('submit', async e => {
      e.preventDefault();
      if (button.disabled) return;
      fail('');
      let first = null;
      inputs.forEach(input => {
        const problem = problemWith(input);
        showProblem(input, problem);
        if (problem && !first) first = input;
      });
      if (first) { first.focus(); return; }

      const label = button.innerHTML;
      button.disabled = true;
      button.innerHTML = '<span class="spinner-border spinner-border-sm" aria-hidden="true"></span> Please wait…';
      try {
        await send(new FormData(form));
      } catch (err) {
        const input = err.field && form.elements[err.field];
        if (input && input.closest) { showProblem(input, err.message); input.focus(); } else fail(err.message);
      } finally {
        button.disabled = false;
        button.innerHTML = label;
      }
    });
  }

  window.SiteUI = { toast, handleForm };
})(window);
