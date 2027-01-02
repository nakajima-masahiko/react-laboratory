// Keep the departure decision with the district, not with a render frame.
// Re-seed for a scrub or rewind. Ordinary playback, including pauses, keeps
// the same decision until the next journey starts.
export function departure() {
  let lastTime = -1,
    lastMinute = -1,
    lastTrip = -1,
    value = 0;
  return (trip: number, time: number, minute: number, requested: number) => {
    if (trip !== lastTrip || time < lastTime || Math.abs(minute - lastMinute) > 40) {
      value = requested;
      lastTrip = trip;
    }
    lastTime = time;
    lastMinute = minute;
    return value;
  };
}

// Independent uphill and downhill departures. The clock controls admission
// only. Distance, wheel rotation and pedal phase all use the same odometer.
export function hillTimetable(length: number) {
  const slots = Array.from({ length: 8 }, (_, index) => {
    const dir = index < 4 ? -1 : 1;
    return {
      dir,
      speed: dir < 0 ? 5.2 : 3.1,
      offset: (length * ((index % 4) + 0.14)) / 4,
      seed: index * 2,
      admit: departure(),
    };
  });
  return (t: number, minute: number, active: boolean) => {
    const rides = [];
    for (const { dir, speed, offset, seed, admit } of slots) {
      const metres = t * speed + offset;
      const trip = Math.floor(metres / length);
      const distance = metres - trip * length;
      if (admit(trip, t, minute, Number(active && dir === (minute < 810 ? -1 : 1)))) {
        rides.push({ dir, speed, seed, trip, distance, along: dir < 0 ? length - distance : distance });
      }
    }
    return rides;
  };
}
