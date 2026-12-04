// Elevator handling capacity: value-pin (calc-specialtytrades.js).
//
// computeElevatorHandlingCapacity: the classical up-peak round-trip-time (RTT) traffic analysis.
//   RTT = 2 rise / (speed/60) + (probable stops + 1) x stop time + 2 x passengers x transfer time;
//   interval = RTT / cars; 5-min handling capacity = 300 x passengers / RTT. Expected values authored
//   from the published RTT relation, not read from the code. Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeElevatorHandlingCapacity as compute } from "../../calc-specialtytrades.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("120 ft rise, 350 fpm, 12 pax, 7 stops, 3 cars, 500 people", () => {
  const r = compute({ rise_ft: 120, car_speed_fpm: 350, passengers_per_trip: 12, probable_stops: 7, stop_time_s: 10, transfer_time_s: 1.2, cars: 3, population: 500, target_interval_s: 30 });
  const travel = 2 * 120 / (350 / 60);
  const stopping = (7 + 1) * 10;
  const transfer = 2 * 12 * 1.2;
  const rtt = travel + stopping + transfer;
  assert.ok(near(r.travel_s, travel), "2 rise / (speed/60) ~ 41.1 s");
  assert.ok(near(r.stopping_s, stopping), "(stops+1) x stop time = 80 s");
  assert.ok(near(r.transfer_s, transfer), "2 pax x transfer = 28.8 s");
  assert.ok(near(r.rtt_s, rtt), "~ 149.9 s");
  assert.ok(near(r.interval_s, rtt / 3), "RTT / cars ~ 50 s");
  assert.ok(near(r.hc_per_car, 300 * 12 / rtt), "300 pax / RTT ~ 24 /car");
  assert.ok(near(r.hc_total, 300 * 12 / rtt * 3));
  assert.ok(near(r.hc_percent, 300 * 12 / rtt * 3 / 500 * 100), "~ 14.4% of population");
  assert.equal(r.cars_for_target, 5, "ceil(RTT / 30 s) = 5 cars to meet a 30 s interval");
  assert.equal(r.dominant, "stopping", "the stopping term is the largest on an office run");
});

test("blank rise is rejected", () => {
  assert.ok(compute({ car_speed_fpm: 350, passengers_per_trip: 12, probable_stops: 7, stop_time_s: 10, transfer_time_s: 1.2, cars: 3, population: 500 }).error);
});
