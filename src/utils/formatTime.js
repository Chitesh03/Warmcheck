export function formatLocationDateTime(isoString, timeZone) {
  if (!isoString) return null;
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return null;

  const options = {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    timeZoneName: 'short',
  };

  if (timeZone) {
    options.timeZone = timeZone;
  }

  try {
    return new Intl.DateTimeFormat('en-US', options).format(date);
  } catch {
    const { timeZone: _ignored, ...fallbackOptions } = options;
    return new Intl.DateTimeFormat('en-US', fallbackOptions).format(date);
  }
}

export function formatLocationClock(dateInput, timeZone) {
  const date = dateInput instanceof Date ? dateInput : new Date(dateInput);
  const safeDate = Number.isNaN(date.getTime()) ? new Date() : date;

  const buildParts = (tz) => {
    const timeOptions = {
      hour: 'numeric',
      minute: '2-digit',
      second: '2-digit',
      timeZoneName: 'short',
      ...(tz ? { timeZone: tz } : {}),
    };
    const dateOptions = {
      weekday: 'long',
      month: 'long',
      day: 'numeric',
      year: 'numeric',
      ...(tz ? { timeZone: tz } : {}),
    };

    const parts = new Intl.DateTimeFormat('en-US', timeOptions).formatToParts(safeDate);
    const tzNamePart = parts.find((p) => p.type === 'timeZoneName');
    const timeZoneAbbr = tzNamePart ? tzNamePart.value : '';
    const timeText = parts
      .filter((p) => p.type !== 'timeZoneName')
      .map((p) => p.value)
      .join('')
      .trim()
      .replace(/,\s*$/, '');

    const dateText = new Intl.DateTimeFormat('en-US', dateOptions).format(safeDate);
    return { timeText, timeZoneAbbr, dateText };
  };

  try {
    return buildParts(timeZone);
  } catch {
    return buildParts(undefined);
  }
}
