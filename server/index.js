// CallMeBack Server - MTN Ghana Version
const express = require('express');
const cors = require('cors');
const app = express();
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// In-memory database for now - later we use real DB
let missedCalls = [];
let onlineUsers = {}; // phone -> lastSeen

// HOMEPAGE - This fixes the "Cannot GET /" error
app.get('/', (req, res) => {
  res.send(`
  <html><head><meta name="viewport" content="width=device-width, initial-scale=1">
  <style>body{font-family:sans-serif;padding:20px;background:#f5f5f5} .card{background:white;padding:20px;border-radius:12px;max-width:500px;margin:auto} button{background:#FFCC00;border:none;padding:12px 20px;border-radius:8px;font-weight:bold;width:100%;margin-top:10px} input{width:100%;padding:12px;margin-top:8px;border:1px solid #ddd;border-radius:8px;box-sizing:border-box} .call{background:#fffbe6;padding:12px;border-radius:8px;margin-top:10px}</style>
  </head><body><div class="card">
  <h1>📞 CallMeBack</h1><p>Server is running on your PC ✅</p>
  <h3>Test: Add Missed Call</h3>
  <input id="name" placeholder="Caller Name e.g. Kwame" />
  <input id="phone" placeholder="Phone e.g. +233244123456" />
  <button onclick="addCall()">Add Test Missed Call</button>
  <button onclick="loadCalls()" style="background:#eee">Refresh Missed Calls</button>
  <div id="list"></div>
  <script>
  async function addCall(){
    const callerName = document.getElementById('name').value || 'Kwame';
    const phoneNumber = document.getElementById('phone').value || '+233244123456';
    await fetch('/api/missed-calls',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({callerName, phoneNumber, from: phoneNumber})});
    loadCalls();
  }
  async function loadCalls(){
    const r = await fetch('/api/missed-calls'); const calls = await r.json();
    document.getElementById('list').innerHTML = '<h3>Missed Calls ('+calls.length+')</h3>' + calls.map(c=>'<div class="call"><b>'+(c.callerName||'Unknown')+'</b><br>'+c.from+'<br><small>'+(c.timeGhana||c.time)+'</small></div>').join('') || '<p>No missed calls yet</p>';
  }
  loadCalls();
  </script></div></body></html>
  `);
});

// 1. When MTN forwards a call to us, Twilio will call this
app.post('/webhook/voice', (req, res) => {
  const caller = req.body.From || req.body.Caller || 'Unknown';
  const called = req.body.To || req.body.Called || 'Unknown';
  console.log(`📞 MISSED CALL: ${caller} tried to call ${called}`);
  const newCall = {
    id: Date.now(),
    from: caller,
    to: called,
    time: new Date().toISOString(),
    timeGhana: new Date().toLocaleString('en-GH', { timeZone: 'Africa/Accra' }),
    notified: false
  };
  missedCalls.push(newCall);
  res.type('text/xml');
  res.send(`<Response><Say voice="alice">The person you are calling is currently unavailable. They will be notified of your call. Thank you for using CallMeBack.</Say><Hangup/></Response>`);
});

// 2. App calls this when user comes back ONLINE
app.post('/api/online', (req, res) => {
  const { phone } = req.body;
  onlineUsers[phone] = new Date();
  console.log(`✅ ${phone} is back ONLINE`);
  const myMissed = missedCalls.filter(c => c.to === phone && !c.notified);
  myMissed.forEach(c => c.notified = true);
  res.json({ success: true, missedCalls: myMissed });
});

// 3. For testing - see all missed calls
app.get('/api/missed-calls', (req, res) => {
  res.json(missedCalls);
});

// 3b. FIX - For website button - Add Test Missed Call uses this
app.post('/api/missed-calls', (req, res) => {
  const { callerName, phoneNumber, from, to } = req.body;
  const newCall = {
    id: Date.now(),
    from: from || phoneNumber || '+233240000000',
    callerName: callerName || from || 'Unknown',
    phoneNumber: phoneNumber || from || '',
    to: to || '+233200000000',
    time: new Date().toISOString(),
    timeGhana: new Date().toLocaleString('en-GH', { timeZone: 'Africa/Accra' }),
    notified: false
  };
  missedCalls.push(newCall);
  console.log(`📞 TEST MISSED CALL: ${newCall.callerName} (${newCall.from})`);
  res.json({ success: true, call: newCall });
});

// 4. For testing - simulate a missed call without MTN
app.post('/api/simulate', (req, res) => {
  const { from, to } = req.body;
  const newCall = {
    id: Date.now(),
    from: from || '+233240000000',
    to: to || '+233200000000',
    time: new Date().toISOString(),
    timeGhana: new Date().toLocaleString('en-GH', { timeZone: 'Africa/Accra' }),
    notified: false
  };
  missedCalls.push(newCall);
  res.json({ success: true, call: newCall });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`🚀 CallMeBack Server running on http://localhost:${PORT}`);
  console.log(`Test it: http://localhost:3000/api/missed-calls`);
});