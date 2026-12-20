import type { Walkway } from "../types";

// ---------------------------------------------------------------
// HOW TO ADD WALKWAYS
// Each walkway is ONE path on campus, written as points in order: [lat, lng].
//
// 1. Walk the path (or use satellite view in Google Maps).
// 2. Long-press along it and copy the coordinates. Add a point at the
//    start, the end, every bend, and every junction.
// 3. Where two paths meet, use the SAME coordinate in both walkways
//    (or within ~8 m). The app joins them by itself.
// 4. Give each path a name so directions can say "turn left onto Library Road".
//
// The walkways below are SAMPLES that match the sample places. Replace them.
// ---------------------------------------------------------------

export const WALKWAYS: Walkway[] = [
  {
    name: "Main Road",
    points: [
      [6.5233, 3.3781], // near Main Gate
      [6.5236, 3.3787],
      [6.5240, 3.3792], // junction with Admin Lane
      [6.5244, 3.3797], // junction with Science Walk
      [6.5247, 3.3799], // junction with East Road, by the library
    ],
  },
  {
    name: "Science Walk",
    points: [
      [6.5244, 3.3797],
      [6.5247, 3.3791],
      [6.5250, 3.3788], // by Lecture Theatre 2
    ],
  },
  {
    name: "Admin Lane",
    points: [
      [6.5240, 3.3792],
      [6.5240, 3.3799],
      [6.5239, 3.3805], // junction with Clinic Path
    ],
  },
  {
    name: "East Road",
    points: [
      [6.5247, 3.3799],
      [6.5251, 3.3803],
      [6.5256, 3.3807], // by the cafeteria
    ],
  },
  {
    name: "Clinic Path",
    points: [
      [6.5239, 3.3805],
      [6.5237, 3.3810],
      [6.5236, 3.3815], // by the health centre
    ],
  },
];