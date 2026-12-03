// Dates are stored in UTC and always displayed in Asia/Colombo time.
const TIME_ZONE = "Asia/Colombo";

const dateParts = new Intl.DateTimeFormat("en-US", {
  timeZone: TIME_ZONE,
  day: "2-digit",
  month: "short",
  year: "numeric",
});

const timeFormat = new Intl.DateTimeFormat("en-US", {
  timeZone: TIME_ZONE,
  hour: "2-digit",
  minute: "2-digit",
  hour12: true,
});

// "01 Dec 2026"
export function formatDate(value) {
  const parts = Object.fromEntries(
    dateParts.formatToParts(new Date(value)).map((p) => [p.type, p.value])
  );
  return `${parts.day} ${parts.month} ${parts.year}`;
}

// "09:30 AM"
export function formatTime(value) {
  return timeFormat.format(new Date(value));
}
