/**
 * SkyPulse – script.js
 * Handles: theme toggle, condition-based bg, geolocation,
 *          loading spinners, city chip navigation, form animations.
 */

// ── DOM refs ────────────────────────────────────────────────────────────────
const body = document.getElementById('app-body');
const themeToggle = document.getElementById('themeToggle');
const themeIcon = themeToggle?.querySelector('.theme-icon');

// ── Theme (dark / light) ────────────────────────────────────────────────────
(function initTheme() {
  const saved = localStorage.getItem('skyPulseTheme') || 'dark';
  applyTheme(saved);
})();

function applyTheme(mode) {
  if (mode === 'light') {
    body.classList.add('light-mode');
    if (themeIcon) themeIcon.textContent = '🌙';
  } else {
    body.classList.remove('light-mode');
    if (themeIcon) themeIcon.textContent = '☀️';
  }
  localStorage.setItem('skyPulseTheme', mode);
}

if (themeToggle) {
  themeToggle.addEventListener('click', () => {
    const isLight = body.classList.contains('light-mode');
    applyTheme(isLight ? 'dark' : 'light');
  });
}

// ── Weather condition → background gradient & animations ────────────────────
(function applyConditionBg() {
  const condition = (body.dataset.condition || '').toLowerCase();

  const gradients = {
    clear: 'linear-gradient(135deg,#f09819,#ff5858,#f05619)',
    sunny: 'linear-gradient(135deg,#f9d423,#ff4e50)',
    clouds: 'linear-gradient(135deg,#4b6cb7,#182848)',
    rain: 'linear-gradient(135deg,#1a1a2e,#16213e,#0f3460)',
    drizzle: 'linear-gradient(135deg,#2c3e50,#3498db)',
    thunderstorm: 'linear-gradient(135deg,#0f0c29,#302b63,#24243e)',
    snow: 'linear-gradient(135deg,#83a4d4,#b6fbff)',
    mist: 'linear-gradient(135deg,#606c88,#3f4c6b)',
    haze: 'linear-gradient(135deg,#a18cd1,#fbc2eb)',
    fog: 'linear-gradient(135deg,#606c88,#3f4c6b)',
    default: 'linear-gradient(135deg,#0f0c29,#302b63,#24243e)',
  };

  // Remove existing condition classes
  body.classList.forEach(cls => {
    if (cls.startsWith('is-')) body.classList.remove(cls);
  });

  const key = Object.keys(gradients).find(k => condition.startsWith(k)) || 'default';

  // Add new specific condition class for animations
  if (key !== 'default') {
    body.classList.add(`is-${key}`);
  }

  // Apply gradient with a smooth transition
  requestAnimationFrame(() => {
    body.style.background = gradients[key];
    body.style.backgroundSize = '100% 100%'; // cleaner for fixed bg
    body.style.backgroundAttachment = 'fixed';
  });
})();

// ── Loading overlay helpers ──────────────────────────────────────────────────
function showLoader(id) {
  const el = document.getElementById(id);
  if (el) el.classList.remove('hidden');
}
function hideLoader(id) {
  const el = document.getElementById(id);
  if (el) el.classList.add('hidden');
}

// ── Search form – show loading on submit ─────────────────────────────────────
['searchForm', 'miniSearchForm'].forEach(formId => {
  const form = document.getElementById(formId);
  if (!form) return;
  form.addEventListener('submit', (e) => {
    const input = form.querySelector('input[name="city"]');
    if (!input || !input.value.trim()) { e.preventDefault(); return; }
    // show spinner inside search button if present
    const btnText = form.querySelector('.btn-text');
    const btnSpinner = form.querySelector('#btnSpinner');
    if (btnText) btnText.classList.add('hidden');
    if (btnSpinner) btnSpinner.classList.remove('hidden');
    // show full overlay for result page
    showLoader('loadingOverlay');
  });
});

// ── City chip click ──────────────────────────────────────────────────────────
document.querySelectorAll('.city-chip').forEach(chip => {
  chip.addEventListener('click', () => {
    const city = chip.dataset.city;
    if (!city) return;
    showLoader('geoOverlay');
    // Submit via hidden form
    const form = document.createElement('form');
    form.method = 'POST';
    form.action = '/weather';
    const input = document.createElement('input');
    input.name = 'city'; input.value = city;
    form.appendChild(input);
    document.body.appendChild(form);
    form.submit();
  });
});

// ── Geolocation ──────────────────────────────────────────────────────────────
const geoBtn = document.getElementById('geoBtn');
if (geoBtn) {
  geoBtn.addEventListener('click', () => {
    if (!navigator.geolocation) {
      alert('Geolocation is not supported by your browser.');
      return;
    }
    showLoader('geoOverlay');
    navigator.geolocation.getCurrentPosition(
      async ({ coords }) => {
        try {
          const resp = await fetch(
            `/weather/coords?lat=${coords.latitude}&lon=${coords.longitude}`
          );
          const data = await resp.json();
          if (data.error) { alert(data.error); hideLoader('geoOverlay'); return; }

          // Redirect to weather page with city name
          const form = document.createElement('form');
          form.method = 'POST'; form.action = '/weather';
          const input = document.createElement('input');
          input.name = 'city'; input.value = data.weather.city;
          form.appendChild(input);
          document.body.appendChild(form);
          form.submit();
        } catch {
          hideLoader('geoOverlay');
          alert('Failed to fetch location weather. Please try again.');
        }
      },
      (err) => {
        hideLoader('geoOverlay');
        alert('Unable to retrieve your location: ' + err.message);
      },
      { timeout: 10000 }
    );
  });
}

// ── Auto-update clock on result page ────────────────────────────────────────
(function startClock() {
  const dtEl = document.querySelector('.card-datetime');
  if (!dtEl) return;

  function pad(n) { return String(n).padStart(2, '0'); }

  function tick() {
    const now = new Date();
    const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
    const h = now.getHours();
    const ampm = h >= 12 ? 'PM' : 'AM';
    const h12 = h % 12 || 12;
    dtEl.textContent =
      `${days[now.getDay()]}, ${months[now.getMonth()]} ${now.getDate()}, ${now.getFullYear()}  |  ${h12}:${pad(now.getMinutes())}:${pad(now.getSeconds())} ${ampm}`;
  }

  tick();
  setInterval(tick, 1000);
})();

// ── Semantic Search (Autocomplete) Logic ─────────────────────────────────────
(function initAutocomplete() {
  const setupAutocomplete = (inputId, listId) => {
    const input = document.getElementById(inputId);
    const list = document.getElementById(listId);
    if (!input || !list) return;

    let debounceTimer;

    input.addEventListener('input', () => {
      clearTimeout(debounceTimer);
      const query = input.value.trim();

      if (query.length < 2) {
        list.classList.add('hidden');
        return;
      }

      debounceTimer = setTimeout(async () => {
        try {
          const resp = await fetch(`/api/suggestions?q=${encodeURIComponent(query)}`);
          const suggestions = await resp.json();

          if (suggestions.length === 0) {
            list.classList.add('hidden');
            return;
          }

          renderSuggestions(suggestions, list, input);
        } catch (err) {
          console.error('Autocomplete error:', err);
        }
      }, 300);
    });

    // Hide dropdown when clicking outside
    document.addEventListener('click', (e) => {
      if (!input.contains(e.target) && !list.contains(e.target)) {
        list.classList.add('hidden');
      }
    });
  };

  const renderSuggestions = (items, list, input) => {
    list.innerHTML = '';
    items.forEach(item => {
      const li = document.createElement('li');
      li.setAttribute('role', 'option');
      li.innerHTML = `
        <span class="sug-icon">📍</span>
        <div class="sug-label">
          <strong>${item.city}</strong>
          <small>${item.label.split(',').slice(1).join(',').trim()}</small>
        </div>
      `;
      li.addEventListener('click', () => {
        input.value = item.label;
        list.classList.add('hidden');
        // Auto-submit the form
        input.closest('form').submit();
      });
      list.appendChild(li);
    });
    list.classList.remove('hidden');
  };

  setupAutocomplete('cityInput', 'suggestionsHome');
  setupAutocomplete('miniCityInput', 'suggestionsResult');
})();

