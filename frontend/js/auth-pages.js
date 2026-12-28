/* ============================================================================
   SISTec Hostel Portal
   auth-pages.js — Login, registration and password pages
   ============================================================================ */

(function (window) {
  'use strict';

  const $ = id => document.getElementById(id);
  const params = new URLSearchParams(location.search);

  // Dark is the designed look; a visitor's own choice is remembered
  const themeSwitch = $('themeSwitch');
  const root = document.documentElement;
  const showTheme = () => themeSwitch.setAttribute('aria-checked', !root.classList.contains('auth-light'));
  themeSwitch.addEventListener('click', () => {
    localStorage.setItem('sistec_login_theme', root.classList.toggle('auth-light') ? 'light' : 'dark');
    showTheme();
  });
  showTheme();

  document.querySelectorAll('.password-toggle').forEach(btn => btn.addEventListener('click', () => {
    const input = $(btn.getAttribute('aria-controls'));
    const show = input.type === 'password';
    input.type = show ? 'text' : 'password';
    btn.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
    btn.firstElementChild.className = show ? 'bi bi-eye-slash' : 'bi bi-eye';
  }));

  function finish(form, panel) {
    form.hidden = true;
    panel.hidden = false;
    document.querySelector('.auth-sub').hidden = true;
    panel.focus();
    window.scrollTo(0, 0);
  }

  // Shows the emailed-code step; onDone gets the server's answer once the code is right
  function askCode(form, email, onDone) {
    const codeForm = $('codeForm');
    const heading = document.querySelector('.auth-box h1');
    form.hidden = true;
    codeForm.hidden = false;
    document.querySelector('.auth-sub').hidden = true;
    heading.innerHTML = '<i class="bi bi-envelope-check-fill"></i> Verify your email';
    $('codeEmail').textContent = email;
    window.scrollTo(0, 0);
    $('code').focus();
    SiteUI.handleForm(codeForm, async data => {
      await onDone(await HMSApi.post('/api/verify', { code: data.get('code') }));
    });
    $('codeResend').addEventListener('click', async e => {
      const button = e.currentTarget;
      button.disabled = true;
      try {
        await HMSApi.post('/api/verify/resend');
        SiteUI.toast('A new code is on its way.');
      } catch (err) {
        SiteUI.toast(err.message, 'error');
      } finally {
        button.disabled = false;
      }
    });
    $('codeBack').addEventListener('click', () => location.reload());
  }

  function login() {
    const form = $('loginForm');
    const wanted = params.get('role');
    if (['student', 'warden', 'staff', 'admin'].includes(wanted)) form.elements.role.value = wanted;
    const enter = async res => {
      // Return to the page they asked for, but only ever to one of our own pages
      const next = params.get('next') || '';
      location.replace(/^\/pages\/[a-z]+\.html(\?[\w=&-]*)?$/.test(next) ? next : res.redirect);
      await new Promise(() => {}); // keep the loading state until the page changes
    };
    SiteUI.handleForm(form, async data => {
      const res = await HMSApi.post('/api/login', {
        identifier: data.get('identifier'), password: data.get('password'), role: data.get('role'), remember: data.has('remember')
      });
      if (!res.verify) return enter(res);
      askCode(form, res.verify, enter);
    });
  }

  // Only students register themselves; the office creates every other account
  const OFFICE_ROLES = {
    admin: 'Admin accounts cannot be registered here. An existing admin creates them, and the person gets an email to set a password.',
    warden: 'Warden accounts are created by the admin. Ask the admin to add you; you will get an email to set your password.',
    staff: 'Hostel Staff accounts are created by the admin. Ask the admin to add you; you will get an email to set your password.'
  };

  function chooseRole(form) {
    const picker = $('registerRole');
    const show = () => {
      const role = picker.querySelector('input:checked').value;
      const isStudent = role === 'student';
      form.hidden = !isStudent;
      document.querySelector('.auth-sub').hidden = !isStudent;
      document.querySelector('.auth-box h1').textContent = isStudent ? 'Student registration' : 'Registration';
      $('roleNote').hidden = isStudent;
      $('roleNote').querySelector('p').textContent = OFFICE_ROLES[role] || '';
      $('roleNote').querySelector('a').href = `login.html?role=${role}`;
    };
    picker.addEventListener('change', show);
    show();
  }

  function register() {
    const form = $('registerForm');
    chooseRole(form);
    const fill = (select, options, hint) => {
      select.innerHTML = '';
      if (options.length !== 1) select.add(new Option(options.length ? 'Select' : hint, ''));
      options.forEach(o => select.add(new Option(o, o)));
    };
    $('rYear').addEventListener('change', e => {
      const year = e.target.selectedIndex;
      fill($('rSem'), year ? [`Sem ${year * 2 - 1}`, `Sem ${year * 2}`] : [], 'Select year first');
    });
    $('rGender').addEventListener('change', e => fill($('rHostel'), {
      Male: ['Boys Hostel'], Female: ['Girls Hostel'], Other: ['Boys Hostel', 'Girls Hostel']
    }[e.target.value] || [], 'Select gender first'));

    SiteUI.handleForm(form, async data => {
      const res = await HMSApi.post('/api/register', data);
      $('regRef').textContent = res.reference;
      $('registerRole').hidden = true;
      finish(form, $('registerDone'));
    });
  }

  function forgot() {
    SiteUI.handleForm($('forgotForm'), async data => {
      await HMSApi.post('/api/forgot-password', { identifier: data.get('identifier') });
      finish($('forgotForm'), $('forgotDone'));
    });
  }

  async function reset() {
    const token = location.hash.slice(1);
    try {
      const res = await HMSApi.post('/api/reset-password/check', { token });
      document.querySelector('.auth-sub').textContent = `Choose a new password for ${res.name}.`;
      $('resetForm').hidden = false;
    } catch (err) {
      $('resetReason').textContent = err.message;
      finish($('resetForm'), $('resetInvalid'));
      return;
    }
    SiteUI.handleForm($('resetForm'), async data => {
      await HMSApi.post('/api/reset-password', { token, password: data.get('password') });
      history.replaceState(null, '', location.pathname);
      finish($('resetForm'), $('resetDone'));
    });
  }

  // Opened by the admin from the email about a new student
  async function verifyRegistration() {
    const token = location.hash.slice(1);
    const form = $('verifyForm');
    const invalid = err => {
      $('verifyReason').textContent = err.message;
      finish(form, $('verifyInvalid'));
    };
    try {
      const res = await HMSApi.post('/api/verification/check', { token });
      const rows = [['Student', res.name], ['Enrollment number', res.enrollment], ['Course', res.course], ['Branch', res.branch], ['Registered on', res.registered], ['Status', res.status]];
      rows.forEach(([label, value]) => {
        const dt = document.createElement('dt');
        const dd = document.createElement('dd');
        dt.textContent = label;
        dd.textContent = value;
        $('verifyDetails').append(dt, dd);
      });
      document.querySelector('.auth-sub').textContent = 'Check the details, then verify this registration.';
      form.hidden = false;
    } catch (err) {
      invalid(err);
      return;
    }
    SiteUI.handleForm(form, async () => {
      try {
        const res = await HMSApi.post('/api/verification/confirm', { token });
        $('verifyText').textContent = `${res.name} is now verified.`;
      } catch (err) {
        if (err.status !== 410 && err.status !== 409) throw err;
        invalid(err);
        return;
      }
      history.replaceState(null, '', location.pathname);
      finish(form, $('verifyDone'));
    });
  }

  window.AuthPages = { login, register, forgot, reset, verifyRegistration };
})(window);
