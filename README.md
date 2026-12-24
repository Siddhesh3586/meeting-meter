# MeetingMeter — Meeting Cost & Agenda Timer

**Live:** https://siddhesh3586.github.io/meeting-meter/

"Meeting chale, meter chale." MeetingMeter shows the live rupee cost of any
meeting as it runs — add attendees with their ₹/hour rate, start the timer,
and watch the meter tick up every second.

## Features

- **Live cost ticker** — burn rate (₹/min), elapsed cost, chai-cup equivalent,
  planned-time progress bar and overtime warning with extra cost
- **Agenda timer** — topics with planned minutes, tick them off as you go
- **Efficiency score** — agenda completion (60) + on-time (25) + decisions (15),
  shown as an animated ring with a plain-language verdict
- **Decisions & action items log** — with owners, included in the summary
- **Presets** — Daily standup, Sprint planning, Client call, All-hands
  (sample people/rates, fully editable) + quick-add role chips
- **History** — save finished meetings, cost chart of the last 7, JSON export
- **Copy summary** — one-tap Hinglish meeting summary for WhatsApp/Slack
- Try-it time chips (+1/+10/+30 min) to see the cost without waiting

## Tech

Vanilla HTML/CSS/JS, mobile-first, GSAP enhancement layer (no-op if the CDN
fails or reduced motion is set), localStorage persistence. Sample data is
labelled on the page; rates are estimates the user edits. No backend, no
login, nothing leaves the browser.

Built by Siddhesh Mahadik as part of the 100 live projects series.
