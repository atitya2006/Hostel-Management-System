/* ============================================================================
   SISTec Hostel Portal
   api.js — Talks to the server; shared by the website and the dashboards
   ============================================================================ */

(function (window) {
  'use strict';

  async function request(url, options) {
    if (location.protocol === 'file:') {
      throw new Error('Please open the portal through its web address (run python run.py in the backend folder), not as a file.');
    }
    let res;
    try {
      res = await fetch(url, options);
    } catch (e) {
      throw new Error('Could not reach the server. Please check your connection and try again.');
    }
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) {
      const err = new Error(data.message || 'Something went wrong. Please try again.');
      err.status = res.status;
      err.field = data.field;
      throw err;
    }
    return data;
  }

  window.HMSApi = {
    get: url => request(url),
    post(url, body) {
      const isForm = body instanceof FormData;
      const headers = { 'X-Requested-With': 'HMS' };
      if (!isForm) headers['Content-Type'] = 'application/json';
      return request(url, { method: 'POST', headers, body: isForm ? body : JSON.stringify(body || {}) });
    }
  };
})(window);
