// Booking page. Talks to the API described in docs/booking-rules.md section 7.
import { formatHour, formatRupees } from './format.js';

const $ = (id) => document.getElementById(id);
const els = {
  pitch: $('pitch'), date: $('date'), refresh: $('refresh'), status: $('status'), grid: $('grid'),
  dialog: $('hold-dialog'), form: $('hold-form'), summary: $('hold-summary'), name: $('name'), phone: $('phone'),
  holdError: $('hold-error'), held: $('held'), heldSummary: $('held-summary'), countdown: $('countdown'),
  confirm: $('confirm-btn'), release: $('release-btn'), heldError: $('held-error'),
  booked: $('booked'), bookedSummary: $('booked-summary'), bookingRef: $('booking-ref'), done: $('done-btn'),
  cancel: $('hold-cancel'),
};

let current = null; // { slot, holdId, timer }

async function api(method, path, body) {
  const res = await fetch(path, {
    method,
    headers: body ? { 'content-type': 'application/json' } : {},
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  const data = text ? JSON.parse(text) : null;
  if (!res.ok) {
    const err = new Error(data?.error?.message || `Request failed (${res.status})`);
    err.code = data?.error?.code;
    throw err;
  }
  return data;
}

function todayInIndia() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
}

async function loadVenues() {
  const { venues } = await api('GET', '/api/venues');
  for (const v of venues) {
    const group = document.createElement('optgroup');
    group.label = v.name;
    for (const p of v.pitches) {
      const opt = document.createElement('option');
      opt.value = p.id;
      opt.textContent = `${p.label} (${p.id})`;
      group.append(opt);
    }
    els.pitch.append(group);
  }
}

async function loadGrid() {
  els.status.textContent = 'Loading slots...';
  els.grid.replaceChildren();
  try {
    const data = await api('GET', `/api/slots?pitch=${encodeURIComponent(els.pitch.value)}&date=${encodeURIComponent(els.date.value)}`);
    if (data.slots.length === 0) {
      els.status.textContent = 'This pitch is closed on that day.';
      return;
    }
    els.status.textContent = `${data.slots.filter((s) => s.status === 'free').length} free slots.`;
    for (const slot of data.slots) {
      const li = document.createElement('li');
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = slot.status;
      btn.disabled = slot.status !== 'free';
      btn.innerHTML = '<span class="time"></span><span class="price"></span><span class="state"></span>';
      btn.querySelector('.time').textContent = `${formatHour(slot.start)} - ${formatHour(slot.end)}`;
      btn.querySelector('.price').textContent = formatRupees(slot.pricePaise);
      btn.querySelector('.state').textContent = slot.status;
      btn.addEventListener('click', () => openHold(slot));
      li.append(btn);
      els.grid.append(li);
    }
  } catch (err) {
    els.status.textContent = err.message;
  }
}

function showPanel(which) {
  els.form.hidden = which !== 'form';
  els.held.hidden = which !== 'held';
  els.booked.hidden = which !== 'booked';
}

function describe(slot) {
  return `${els.pitch.selectedOptions[0].textContent}, ${els.date.value}, ${formatHour(slot.start)} - ${formatHour(slot.end)}, ${formatRupees(slot.pricePaise)}`;
}

function openHold(slot) {
  current = { slot };
  els.summary.textContent = describe(slot);
  els.holdError.textContent = '';
  showPanel('form');
  els.dialog.showModal();
}

function startCountdown() {
  // The server decides when a hold expires. This countdown is only a guide for the customer.
  const end = performance.now() + 10 * 60 * 1000;
  clearInterval(current.timer);
  current.timer = setInterval(() => {
    const left = Math.max(0, Math.round((end - performance.now()) / 1000));
    els.countdown.textContent = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
    if (left === 0) clearInterval(current.timer);
  }, 250);
}

els.form.addEventListener('submit', async (event) => {
  event.preventDefault();
  els.holdError.textContent = '';
  try {
    const hold = await api('POST', '/api/holds', { slotId: current.slot.slotId, name: els.name.value, phone: els.phone.value });
    current.holdId = hold.holdId;
    els.heldSummary.textContent = `${describe(current.slot)}. Amount: ${formatRupees(hold.amountPaise)}.`;
    els.heldError.textContent = '';
    showPanel('held');
    startCountdown();
  } catch (err) {
    els.holdError.textContent = err.message;
  }
});

els.confirm.addEventListener('click', async () => {
  els.confirm.disabled = true;
  try {
    const booking = await api('POST', `/api/holds/${current.holdId}/confirm`);
    clearInterval(current.timer);
    els.bookedSummary.textContent = `${describe(current.slot)}. Paid at the venue: ${formatRupees(booking.amountPaise)}.`;
    els.bookingRef.textContent = booking.bookingRef;
    showPanel('booked');
  } catch (err) {
    els.heldError.textContent = err.message;
  } finally {
    els.confirm.disabled = false;
  }
});

els.release.addEventListener('click', async () => {
  try {
    await api('DELETE', `/api/holds/${current.holdId}`);
  } catch (err) {
    els.heldError.textContent = err.message;
    return;
  }
  clearInterval(current.timer);
  els.dialog.close();
  loadGrid();
});

els.cancel.addEventListener('click', () => els.dialog.close());
els.done.addEventListener('click', () => { els.dialog.close(); loadGrid(); });
els.dialog.addEventListener('close', () => { if (current) clearInterval(current.timer); });
els.refresh.addEventListener('click', loadGrid);
els.pitch.addEventListener('change', loadGrid);
els.date.addEventListener('change', loadGrid);

els.date.value = new URLSearchParams(location.search).get('date') || todayInIndia();
await loadVenues();
const wantedPitch = new URLSearchParams(location.search).get('pitch');
if (wantedPitch) els.pitch.value = wantedPitch;
loadGrid();
