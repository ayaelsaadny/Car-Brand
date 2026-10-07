# Chat knowledge file (faq.json)

This file is the "memory" of the website assistant. To teach it something new, add an entry here.
No code change and no restart are needed: the file is re-read automatically when it changes.

## Entry format

```json
{
  "category": "airport",
  "questionEn": "Where will the driver meet me at the airport?",
  "questionFr": "Où le chauffeur me rencontrera-t-il à l'aéroport ?",
  "answerEn": "...",
  "answerFr": "..."
}
```

- `questionEn` and `answerEn` are required. `questionFr` and `answerFr` are strongly recommended
  (the assistant can translate if they are missing, but written French is more accurate).
- Write the answer as a plain fact, exactly as the driver would say it. The assistant understands
  other wordings, spelling mistakes and other languages by itself: do NOT add one entry per wording.
- Never put prices here (the driver sets them per request).
- Keep the JSON valid (commas between entries). If the file is broken, the previous version stays active
  and an error is logged.

## What is still missing (ask the driver, then add entries)

Airport pickup spot and free waiting time, flight delays, working hours, cancellation policy,
no-show policy, child seats / pets / wheelchair, Wi-Fi and chargers, licence and insurance,
languages spoken, late-night and early-morning rides, tours (places, duration), same-day bookings,
how fast the driver replies, what to do if the driver is late, lost items.

Working hours and contact details are NOT here: they come from the website settings
(keys `ContactPhone`, `ContactEmail`, `ContactWhatsApp`, `BusinessHours`, `CompanyName`).
